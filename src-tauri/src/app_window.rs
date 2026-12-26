//! Connects tools forwarded by the MCP bridge to the running app window.

use crate::control;
use crate::mcp::{AppEvent, AppWindow, SendOutcome, TireqxMcp};
use serde::Serialize;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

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

/// Starts the control channel for `tireqx mcp --bridge`.
pub fn start_control(app: AppHandle, data_dir: PathBuf, port: u16) -> Result<(), String> {
    let server = TireqxMcp::new(data_dir.clone(), true);
    let window = TauriWindow { app, next_call: AtomicU64::new(1) };
    let handler =
        move |tool: &str, arguments: serde_json::Value| server.run_in_app(tool, arguments, &window);
    control::start(&data_dir, port, Arc::new(handler))
}
