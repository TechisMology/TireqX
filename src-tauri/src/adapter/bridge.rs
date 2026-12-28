//! Bridge adapter that forwards external commands over the authenticated loopback control channel.

use crate::control::Bridge;
use serde_json::Value;
use std::path::PathBuf;

/// Client-side adapter that relays commands to the running desktop app over TCP loopback.
#[derive(Debug, Clone)]
pub struct BridgeAdapter {
    bridge: Bridge,
}

impl BridgeAdapter {
    /// Creates a bridge adapter targeting the running desktop app on `127.0.0.1:<port>`.
    pub fn new(data_dir: PathBuf, port: u16) -> Self {
        Self { bridge: Bridge::new(data_dir, port) }
    }

    /// Forwards a command to the desktop app, using the extended timeout when `slow` is `true`.
    pub fn invoke(&self, command: &str, arguments: Value, slow: bool) -> Result<String, String> {
        if slow {
            self.bridge.call_slow(command, arguments)
        } else {
            self.bridge.call(command, arguments)
        }
    }
}
