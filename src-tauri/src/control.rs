//! Control channel that lets `tireqx mcp --bridge <port>` drive the running app.
//!
//! The app started with `--control <port>` listens on 127.0.0.1 only. Each connection carries one
//! JSON request line `{"token", "tool", "arguments"}` and gets one line back:
//! `{"ok": true, "result": "..."}` or `{"ok": false, "error": "..."}`.
//! The app writes a new random token to an owner-only file per start, so only programs of the same
//! user can sign in; web pages reaching the port cannot.

use crate::crypto::restrict_permissions;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use ring::digest::{digest, SHA256};
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::Duration;

const MAX_REQUEST_BYTES: u64 = 4 * 1024 * 1024;
const MAX_CONNECTIONS: usize = 16;
const SERVER_TIMEOUT: Duration = Duration::from_secs(5);
const CLIENT_TIMEOUT: Duration = Duration::from_secs(15);

/// How long the app waits for its window to finish sending a request.
pub const SEND_TIMEOUT: Duration = Duration::from_secs(120);

/// Runs one tool by name with its JSON arguments.
pub type ToolHandler = dyn Fn(&str, Value) -> Result<String, String> + Send + Sync;

/// One call from the bridge to the app.
#[derive(Serialize, Deserialize)]
struct Request {
    token: String,
    tool: String,
    #[serde(default)]
    arguments: Value,
}

/// The app's answer to a `Request`.
#[derive(Serialize, Deserialize)]
struct Response {
    ok: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    result: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

/// Parses a port number, rejecting `0` because the bridge must know the port in advance.
pub fn parse_port(raw: Option<String>, option: &str) -> Result<u16, String> {
    raw.as_deref()
        .and_then(|value| value.parse::<u16>().ok())
        .filter(|port| *port != 0)
        .ok_or_else(|| format!("{option} needs a port number between 1 and 65535"))
}

/// Finds `--control <port>` in the app's arguments, ignoring options meant for the system or webview.
pub fn control_port(args: impl IntoIterator<Item = String>) -> Result<Option<u16>, String> {
    let mut args = args.into_iter();
    while let Some(arg) = args.next() {
        if arg == "--control" {
            return parse_port(args.next(), "--control").map(Some);
        }
    }
    Ok(None)
}

/// Returns the token file for `port`. It is per port so a token is never sent to another listener.
fn token_path(data_dir: &Path, port: u16) -> PathBuf {
    data_dir.join(format!(".tireqx-control-{port}.token"))
}

/// Writes a new random token to an owner-only file and returns it.
fn create_token(data_dir: &Path, port: u16) -> Result<String, String> {
    let mut bytes = [0u8; 32];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| "Failed to generate control token".to_string())?;
    let token = URL_SAFE_NO_PAD.encode(bytes);

    let path = token_path(data_dir, port);
    let write = |content: &str| {
        std::fs::write(&path, content).map_err(|e| format!("Failed to write control token: {e}"))
    };
    // Restrict the file before it holds the secret.
    write("")?;
    restrict_permissions(&path, false);
    write(&token)?;
    Ok(token)
}

/// Compares tokens through their hashes, so timing reveals nothing useful about the expected one.
fn token_matches(given: &str, expected: &str) -> bool {
    digest(&SHA256, given.as_bytes()).as_ref() == digest(&SHA256, expected.as_bytes()).as_ref()
}

/// Active loopback control listener handle that cleanly stops the thread and removes its token file.
pub struct ControlServer {
    port: u16,
    token_file: PathBuf,
    shutdown: Arc<AtomicBool>,
    join_handle: Option<JoinHandle<()>>,
}

impl ControlServer {
    /// Returns the localhost port this control server is listening on.
    pub fn port(&self) -> u16 {
        self.port
    }

    /// Stops accepting new connections, releases the listening port, and deletes the per-port token file.
    pub fn stop(&mut self) {
        if !self.shutdown.swap(true, Ordering::SeqCst) {
            // Wake up the blocking `TcpListener::accept()` call cleanly.
            let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, self.port));
            let _ = TcpStream::connect_timeout(&addr, Duration::from_millis(150));
        }
        if let Some(handle) = self.join_handle.take() {
            let _ = handle.join();
        }
        let _ = std::fs::remove_file(&self.token_file);
    }
}

impl Drop for ControlServer {
    /// Ensures the listener stops and removes its token file when dropped.
    fn drop(&mut self) {
        self.stop();
    }
}

/// Listens on 127.0.0.1:`port` in the background and returns a [`ControlServer`] handle for graceful shutdown.
pub fn start_server(
    data_dir: &Path,
    port: u16,
    handler: Arc<ToolHandler>,
) -> Result<ControlServer, String> {
    let listener = TcpListener::bind(SocketAddr::from((Ipv4Addr::LOCALHOST, port)))
        .map_err(|e| format!("Failed to listen on control port {port}: {e}"))?;
    let token: Arc<str> = create_token(data_dir, port)?.into();
    let token_file = token_path(data_dir, port);
    let active = Arc::new(AtomicUsize::new(0));
    let shutdown = Arc::new(AtomicBool::new(false));
    let shutdown_loop = shutdown.clone();

    let join_handle = std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            if shutdown_loop.load(Ordering::SeqCst) {
                break;
            }
            if active.fetch_add(1, Ordering::SeqCst) >= MAX_CONNECTIONS {
                active.fetch_sub(1, Ordering::SeqCst);
                continue;
            }
            let (token, handler, active, shutdown_worker) = (
                token.clone(),
                handler.clone(),
                active.clone(),
                shutdown_loop.clone(),
            );
            std::thread::spawn(move || {
                if let Err(e) = answer(stream, &token, handler.as_ref()) {
                    if !shutdown_worker.load(Ordering::SeqCst) {
                        eprintln!("[TireqX control] {e}");
                    }
                }
                active.fetch_sub(1, Ordering::SeqCst);
            });
        }
    });

    Ok(ControlServer {
        port,
        token_file,
        shutdown,
        join_handle: Some(join_handle),
    })
}

/// Listens on 127.0.0.1:`port` in the background for the lifetime of the process.
pub fn start(data_dir: &Path, port: u16, handler: Arc<ToolHandler>) -> Result<(), String> {
    let server = start_server(data_dir, port, handler)?;
    std::mem::forget(server);
    Ok(())
}

/// Reads one request, runs it when the token is valid, and writes the response.
fn answer(mut stream: TcpStream, token: &str, handler: &ToolHandler) -> Result<(), String> {
    let io = |e: std::io::Error| format!("Connection failed: {e}");
    stream.set_read_timeout(Some(SERVER_TIMEOUT)).map_err(io)?;
    stream.set_write_timeout(Some(SERVER_TIMEOUT)).map_err(io)?;

    let mut line = String::new();
    BufReader::new(stream.try_clone().map_err(io)?.take(MAX_REQUEST_BYTES))
        .read_line(&mut line)
        .map_err(io)?;

    let outcome = match serde_json::from_str::<Request>(&line) {
        Ok(request) if token_matches(&request.token, token) => {
            // A panicking tool must still answer and release its connection slot.
            std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                handler(&request.tool, request.arguments)
            }))
            .unwrap_or_else(|_| Err("The tool failed unexpectedly".to_string()))
        }
        _ => Err("Request rejected: invalid token or format".to_string()),
    };
    let response = match outcome {
        Ok(result) => Response { ok: true, result: Some(result), error: None },
        Err(error) => Response { ok: false, result: None, error: Some(error) },
    };
    writeln!(stream, "{}", json!(response)).map_err(io)
}

/// Client side of the control channel, connecting anew per call so the app may restart in between.
#[derive(Debug, Clone)]
pub struct Bridge {
    data_dir: PathBuf,
    port: u16,
}

impl Bridge {
    /// Creates a bridge to the app that uses `data_dir` and was started with `--control <port>`.
    pub fn new(data_dir: PathBuf, port: u16) -> Self {
        Self { data_dir, port }
    }

    /// Runs a quick tool inside the app.
    pub fn call(&self, tool: &str, arguments: Value) -> Result<String, String> {
        self.call_within(tool, arguments, CLIENT_TIMEOUT)
    }

    /// Runs a tool that waits for an HTTP response inside the app.
    pub fn call_slow(&self, tool: &str, arguments: Value) -> Result<String, String> {
        self.call_within(tool, arguments, SEND_TIMEOUT + CLIENT_TIMEOUT)
    }

    /// Runs a tool inside the app. A call is never repeated, as the app may already have run it.
    fn call_within(
        &self,
        tool: &str,
        arguments: Value,
        timeout: Duration,
    ) -> Result<String, String> {
        let port = self.port;
        let offline = format!(
            "TireqX is not running with a control port. Start it with `tireqx --control {port}`, then try again."
        );
        let token =
            std::fs::read_to_string(token_path(&self.data_dir, port)).map_err(|_| offline.clone())?;
        let address = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
        let mut stream = TcpStream::connect_timeout(&address, SERVER_TIMEOUT).map_err(|_| offline)?;

        let request = Request { token: token.trim().to_string(), tool: tool.to_string(), arguments };
        let mut line = String::new();
        stream
            .set_read_timeout(Some(timeout))
            .and_then(|_| stream.set_write_timeout(Some(CLIENT_TIMEOUT)))
            .and_then(|_| writeln!(stream, "{}", json!(request)))
            .and_then(|_| BufReader::new(stream).read_line(&mut line))
            .map_err(|e| lost_connection(tool, &e.to_string()))?;

        let response: Response =
            serde_json::from_str(&line).map_err(|_| lost_connection(tool, "no valid answer"))?;
        match response {
            Response { ok: true, result: Some(result), .. } => Ok(result),
            Response { error, .. } => Err(error.unwrap_or_else(|| "Unknown app error".to_string())),
        }
    }
}

/// Explains a connection lost after sending, when it is unknown whether the tool ran.
fn lost_connection(tool: &str, reason: &str) -> String {
    format!("Lost the connection to TireqX ({reason}). '{tool}' may or may not have run; check the TireqX window or list_collections before trying again.")
}
