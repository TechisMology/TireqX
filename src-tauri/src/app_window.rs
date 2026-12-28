//! Connects tools forwarded by the control bridge to the running app window and its shared core state,
//! and manages the live start/stop lifecycle of the loopback MCP bridge from Desktop Settings.

use crate::adapter::{AppAdapter, AppEvent, AppWindow, SendOutcome};
use crate::control::{self, ControlServer};
use crate::core::crypto::{restrict_permissions, SecretCipher};
use crate::mcp::TireqxMcp;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

/// Default loopback TCP port used by the built-in MCP live bridge.
pub const DEFAULT_MCP_BRIDGE_PORT: u16 = 9878;

/// Persisted user configuration for the desktop app's loopback MCP live bridge.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpBridgeConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_bridge_port")]
    pub port: u16,
    #[serde(default = "default_true")]
    pub allow_write: bool,
}

impl Default for McpBridgeConfig {
    /// Returns the default opt-in configuration (disabled by default on port 9878).
    fn default() -> Self {
        Self {
            enabled: false,
            port: DEFAULT_MCP_BRIDGE_PORT,
            allow_write: true,
        }
    }
}

/// Returns the default bridge port (`9878`).
fn default_bridge_port() -> u16 {
    DEFAULT_MCP_BRIDGE_PORT
}

/// Returns `true` for serde defaults.
fn default_true() -> bool {
    true
}

/// Runtime status snapshot returned to the Settings UI.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpBridgeStatus {
    pub enabled: bool,
    pub running: bool,
    pub port: u16,
    pub allow_write: bool,
    pub cli_override: bool,
    pub executable_path: String,
    pub last_error: Option<String>,
}

/// Returns the filename used to persist MCP bridge settings (separated for dev vs release builds).
pub fn mcp_config_file_name() -> &'static str {
    if cfg!(debug_assertions) {
        "mcp-bridge-dev.json"
    } else {
        "mcp-bridge.json"
    }
}

/// Loads persisted MCP bridge settings from `data_dir`, falling back to defaults if absent or invalid.
pub fn load_mcp_bridge_config(data_dir: &Path) -> McpBridgeConfig {
    let path = data_dir.join(mcp_config_file_name());
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<McpBridgeConfig>(&raw).ok())
        .map(|mut cfg| {
            if cfg.port == 0 {
                cfg.port = DEFAULT_MCP_BRIDGE_PORT;
            }
            cfg
        })
        .unwrap_or_default()
}

/// Saves MCP bridge settings to `data_dir` with owner-only permissions (`0600` on Unix).
pub fn save_mcp_bridge_config(data_dir: &Path, config: &McpBridgeConfig) -> Result<(), String> {
    if config.port == 0 {
        return Err("Port must be between 1 and 65535".to_string());
    }
    fs::create_dir_all(data_dir)
        .map_err(|e| format!("Failed to create app data dir for MCP config: {e}"))?;
    let path = data_dir.join(mcp_config_file_name());
    let payload = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize MCP bridge config: {e}"))?;
    fs::write(&path, payload).map_err(|e| format!("Failed to write MCP bridge config: {e}"))?;
    restrict_permissions(&path, false);
    Ok(())
}

/// Resolves the current binary path for generating copy-ready MCP client configurations.
fn current_executable_path() -> String {
    std::env::current_exe()
        .ok()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|| "tireqx".to_string())
}

/// Sends started by the bridge that the window has not finished yet, by call id.
#[derive(Default)]
pub struct PendingSends(Mutex<HashMap<u64, Sender<SendOutcome>>>);

/// Asks the window to send a saved request and answer with `complete_bridge_send`.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SendEvent {
    call_id: u64,
    request_id: String,
}

/// The Tauri window as seen by bridged tools.
struct TauriWindow {
    app: AppHandle,
    next_call: AtomicU64,
}

impl AppWindow for TauriWindow {
    /// Forwards an event to the window; a failure only affects what is shown.
    fn notify(&self, event: AppEvent) {
        let emitted = match event {
            AppEvent::DataChanged => self.app.emit("external-change", ()),
            AppEvent::OpenRequest(id) => self.app.emit("open-request", id),
        };
        if let Err(e) = emitted {
            eprintln!("[TireqX control] Failed to notify the window: {e}");
        }
    }

    /// Has the window send the request and waits for its outcome.
    fn send(&self, request_id: &str) -> Result<SendOutcome, String> {
        let pending = self.app.state::<PendingSends>();
        let call_id = self.next_call.fetch_add(1, Ordering::Relaxed);
        let (sender, receiver) = channel();
        let lock = || pending.0.lock().map_err(|e| format!("Send lock error: {e}"));
        lock()?.insert(call_id, sender);

        let event = SendEvent { call_id, request_id: request_id.to_string() };
        let outcome = self
            .app
            .emit("send-request", event)
            .map_err(|e| format!("Failed to reach the TireqX window: {e}"))
            .and_then(|_| {
                receiver.recv_timeout(control::SEND_TIMEOUT).map_err(|_| {
                    "The request did not finish in time. It may still be running; check the TireqX window."
                        .to_string()
                })
            });
        lock()?.remove(&call_id);
        outcome
    }
}

/// Mutable runtime state for the desktop app's loopback MCP control server.
struct McpControlInner {
    data_dir: PathBuf,
    db: Arc<Mutex<Connection>>,
    cipher: Arc<SecretCipher>,
    config: McpBridgeConfig,
    cli_override: bool,
    server: Option<ControlServer>,
    last_error: Option<String>,
}

/// Managed Tauri state allowing the Settings UI to inspect, start, stop, or reconfigure the MCP bridge.
pub struct McpControlState(Mutex<McpControlInner>);

impl McpControlState {
    /// Initializes managed control state, starting the bridge automatically if `--control` or saved config enables it.
    pub fn initialize(
        app: AppHandle,
        data_dir: PathBuf,
        db: Arc<Mutex<Connection>>,
        cipher: Arc<SecretCipher>,
        cli_port: Option<u16>,
    ) -> Self {
        let saved_cfg = load_mcp_bridge_config(&data_dir);
        let (config, cli_override) = match cli_port {
            Some(port) => (
                McpBridgeConfig { enabled: true, port, allow_write: true },
                true,
            ),
            None => (saved_cfg, false),
        };

        let mut server = None;
        let mut last_error = None;
        if config.enabled {
            match start_control_handle(
                app,
                data_dir.clone(),
                config.port,
                db.clone(),
                cipher.clone(),
                config.allow_write,
            ) {
                Ok(handle) => {
                    eprintln!("[TireqX] Control channel ready on 127.0.0.1:{}", config.port);
                    server = Some(handle);
                }
                Err(e) => {
                    eprintln!("[TireqX] {e}");
                    last_error = Some(e);
                }
            }
        }

        Self(Mutex::new(McpControlInner {
            data_dir,
            db,
            cipher,
            config,
            cli_override,
            server,
            last_error,
        }))
    }

    /// Builds a serializable [`McpBridgeStatus`] snapshot from the current locked state.
    fn snapshot(inner: &McpControlInner) -> McpBridgeStatus {
        McpBridgeStatus {
            enabled: inner.config.enabled,
            running: inner.server.is_some(),
            port: inner.server.as_ref().map(|s| s.port()).unwrap_or(inner.config.port),
            allow_write: inner.config.allow_write,
            cli_override: inner.cli_override,
            executable_path: current_executable_path(),
            last_error: inner.last_error.clone(),
        }
    }
}

/// Receives the outcome of a send started by the bridge.
#[tauri::command]
pub fn complete_bridge_send(
    pending: State<'_, PendingSends>,
    call_id: u64,
    outcome: SendOutcome,
) -> Result<(), String> {
    let sender = pending
        .0
        .lock()
        .map_err(|e| format!("Send lock error: {e}"))?
        .remove(&call_id);
    if let Some(sender) = sender {
        // The bridge may have stopped waiting; the window already shows the result.
        let _ = sender.send(outcome);
    }
    Ok(())
}

/// Returns the current runtime status and saved configuration of the MCP live bridge.
#[tauri::command]
pub fn get_mcp_bridge_status(state: State<'_, McpControlState>) -> Result<McpBridgeStatus, String> {
    let inner = state.0.lock().map_err(|e| format!("MCP state lock error: {e}"))?;
    Ok(McpControlState::snapshot(&inner))
}

/// Saves updated MCP bridge settings and live-starts, stops, or restarts the loopback listener accordingly.
#[tauri::command]
pub fn update_mcp_bridge_config(
    app: AppHandle,
    state: State<'_, McpControlState>,
    config: McpBridgeConfig,
) -> Result<McpBridgeStatus, String> {
    if config.port == 0 {
        return Err("Port must be between 1 and 65535".to_string());
    }
    let mut inner = state.0.lock().map_err(|e| format!("MCP state lock error: {e}"))?;

    // Stop any running server first so the port can be cleanly released or rebound.
    if let Some(mut existing) = inner.server.take() {
        existing.stop();
    }

    save_mcp_bridge_config(&inner.data_dir, &config)?;
    inner.config = config.clone();
    inner.cli_override = false;
    inner.last_error = None;

    if config.enabled {
        match start_control_handle(
            app,
            inner.data_dir.clone(),
            config.port,
            inner.db.clone(),
            inner.cipher.clone(),
            config.allow_write,
        ) {
            Ok(handle) => {
                inner.server = Some(handle);
            }
            Err(e) => {
                inner.last_error = Some(e);
            }
        }
    }

    Ok(McpControlState::snapshot(&inner))
}

/// Starts a stoppable loopback control server wired to the app's single shared DB and cipher.
pub fn start_control_handle(
    app: AppHandle,
    data_dir: PathBuf,
    port: u16,
    db: Arc<Mutex<Connection>>,
    cipher: Arc<SecretCipher>,
    allow_write: bool,
) -> Result<ControlServer, String> {
    let window = Arc::new(TauriWindow { app, next_call: AtomicU64::new(1) });
    let adapter = Arc::new(AppAdapter::new(db, cipher, window, allow_write));
    let server = TireqxMcp::with_adapter(adapter, allow_write, true);
    let handler = move |tool: &str, arguments: serde_json::Value| server.dispatch_tool(tool, arguments);
    control::start_server(&data_dir, port, Arc::new(handler))
}
