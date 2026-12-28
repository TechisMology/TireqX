use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::{env, fs};
use tireqx_lib::app_window::{
    load_mcp_bridge_config, mcp_config_file_name, save_mcp_bridge_config, McpBridgeConfig,
    DEFAULT_MCP_BRIDGE_PORT,
};
use tireqx_lib::control::{control_port, start, start_server, Bridge};
use tireqx_lib::crypto::SecretCipher;
use tireqx_lib::db::{init_db, next_id};
use tireqx_lib::mcp::{AppEvent, AppWindow, SendOutcome, TireqxMcp};

/// Creates an empty app data directory with a database and key.
fn temp_data(topic: &str) -> PathBuf {
    let dir = env::temp_dir().join(format!("tireqx-control-{topic}-{}", next_id("t")));
    drop(init_db(&dir).unwrap());
    SecretCipher::load_or_create(&dir).unwrap();
    dir
}

/// Returns a port that was free a moment ago.
fn free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port()
}

/// Window double that records events and answers every send with a login response.
struct FakeWindow(Arc<Mutex<Vec<AppEvent>>>);

impl AppWindow for FakeWindow {
    /// Records the event.
    fn notify(&self, event: AppEvent) {
        self.0.lock().unwrap().push(event);
    }

    /// Returns a fixed outcome as the window would deliver it.
    fn send(&self, _request_id: &str) -> Result<SendOutcome, String> {
        Ok(serde_json::from_value(json!({
            "error": null,
            "environment": "Local",
            "response": {
                "status": 401, "statusText": "Unauthorized", "durationMs": 12, "sizeBytes": 40,
                "headers": [{ "key": "Set-Cookie", "value": "s3cret" }, { "key": "Server", "value": "x" }],
                "body": "{\"message\":\"Expired\",\"data\":{\"access_token\":\"s3cret\"}}",
                "finalUrl": "https://api.test/login?key=s3cret"
            },
            "testResults": [{ "name": "is 200", "passed": false, "error": "got 401", "durationMs": 1 }],
            "testError": null
        }))
        .unwrap())
    }
}

/// Starts an app-side control channel for `dir` and returns its port and recorded window events.
fn start_app(dir: &Path) -> (u16, Arc<Mutex<Vec<AppEvent>>>) {
    let events = Arc::new(Mutex::new(Vec::new()));
    let (server, window) = (TireqxMcp::new(dir.to_path_buf(), true), FakeWindow(events.clone()));
    let port = free_port();
    let handler = move |tool: &str, args: Value| server.run_in_app(tool, args, &window);
    start(dir, port, Arc::new(handler)).unwrap();
    (port, events)
}

/// Sends one raw line to the control port and returns the answer line.
fn send_raw(port: u16, line: &str) -> String {
    let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
    writeln!(stream, "{line}").unwrap();
    let mut answer = String::new();
    let _ = BufReader::new(stream).read_line(&mut answer);
    answer
}

/// Ensures only a valid `--control <port>` enables the channel and unrelated options are ignored.
#[test]
fn control_port_is_opt_in() {
    let parse = |list: &[&str]| control_port(list.iter().map(|s| s.to_string()));
    assert_eq!(parse(&[]), Ok(None));
    assert_eq!(parse(&["-psn_0_1", "--control", "9878"]), Ok(Some(9878)));
    for bad in [&["--control"][..], &["--control", "0"], &["--control", "70000"]] {
        assert!(parse(bad).is_err(), "{bad:?}");
    }
}

/// Ensures bridged tools run in the app and tell the window what to update.
#[test]
fn bridge_runs_tools_and_notifies_the_window() {
    let dir = temp_data("bridge");
    let (port, events) = start_app(&dir);
    let bridge = Bridge::new(dir.clone(), port);
    let call = |tool: &str, args: Value| -> Value {
        serde_json::from_str(&bridge.call(tool, args).unwrap()).unwrap()
    };

    assert_eq!(call("list_collections", Value::Null), json!([]));
    assert!(events.lock().unwrap().is_empty());

    let collection = call("ensure_collection", json!({ "name": "Toko" }));
    let request = call(
        "save_request",
        json!({ "collectionId": collection["id"], "name": "Login", "method": "POST", "url": "{{base}}/login" }),
    );
    let id = request["id"].as_str().unwrap().to_string();
    bridge.call("open_request", json!({ "id": id })).unwrap();
    assert_eq!(
        *events.lock().unwrap(),
        [AppEvent::DataChanged, AppEvent::DataChanged, AppEvent::OpenRequest(id)]
    );

    let raw = bridge.call_slow("send_request", json!({ "id": request["id"] })).unwrap();
    assert!(!raw.contains("s3cret"), "{raw}");
    let sent: Value = serde_json::from_str(&raw).unwrap();
    assert_eq!((&sent["response"]["status"], &sent["environment"]), (&json!(401), &json!("Local")));
    assert_eq!(sent["response"]["body"], r#"{"data":{"access_token":"[REDACTED]"},"message":"Expired"}"#);
    assert_eq!(sent["tests"], json!([{ "name": "is 200", "passed": false, "error": "got 401" }]));
    assert!(bridge.call_slow("send_request", json!({ "id": "nope" })).is_err());

    assert!(bridge.call("open_request", json!({ "id": "nope" })).unwrap_err().contains("not found"));
    assert!(bridge.call("get_request", json!({})).unwrap_err().contains("Invalid arguments"));
    assert!(bridge.call("drop_tables", json!({})).unwrap_err().contains("Unknown tool"));
    assert_eq!(events.lock().unwrap().len(), 3);
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures requests without the current token never run, including HTTP sent by a web page.
#[test]
fn control_channel_rejects_unauthenticated_requests() {
    let dir = temp_data("auth");
    let (port, events) = start_app(&dir);
    let forged = json!({ "token": "wrong", "tool": "ensure_collection", "arguments": { "name": "X" } });
    for line in [forged.to_string().as_str(), "{}", "POST / HTTP/1.1", ""] {
        assert!(send_raw(port, line).contains("rejected"), "{line}");
    }
    assert!(events.lock().unwrap().is_empty());

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let token = dir.join(format!(".tireqx-control-{port}.token"));
        assert_eq!(fs::metadata(token).unwrap().permissions().mode() & 0o777, 0o600);
    }
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures a closed app gives a helpful error and a taken port is reported.
#[test]
fn missing_app_and_taken_port_are_errors() {
    let dir = temp_data("offline");
    let error = Bridge::new(dir.clone(), free_port()).call("list_collections", Value::Null);
    assert!(error.unwrap_err().contains("--control"));

    let (port, _) = start_app(&dir);
    assert!(start(&dir, port, Arc::new(|_: &str, _: Value| Ok(String::new()))).is_err());
    assert!(Bridge::new(dir.clone(), port).call("list_collections", Value::Null).is_ok());
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures `ControlServer::stop()` releases the listening port immediately and cleans up its token file.
#[test]
fn control_server_stop_releases_port_and_removes_token_file() {
    let dir = temp_data("stop");
    let port = free_port();
    let handler: Arc<tireqx_lib::control::ToolHandler> =
        Arc::new(|_: &str, _: Value| Ok("\"ok\"".to_string()));

    let mut server = start_server(&dir, port, handler.clone()).unwrap();
    let token_file = dir.join(format!(".tireqx-control-{port}.token"));
    assert!(token_file.exists());
    assert_eq!(Bridge::new(dir.clone(), port).call("ping", Value::Null).unwrap(), "\"ok\"");

    server.stop();
    assert!(!token_file.exists(), "token file should be deleted on stop");

    // Port must be immediately re-bindable after stop().
    let mut restarted = start_server(&dir, port, handler).unwrap();
    assert_eq!(Bridge::new(dir.clone(), port).call("ping", Value::Null).unwrap(), "\"ok\"");
    restarted.stop();

    let _ = fs::remove_dir_all(&dir);
}

/// Ensures MCP bridge Settings config persists safely with owner-only permissions and rejects port 0.
#[test]
fn mcp_bridge_config_persists_with_owner_only_permissions() {
    let dir = temp_data("mcp-cfg");
    assert_eq!(load_mcp_bridge_config(&dir), McpBridgeConfig::default());
    assert_eq!(DEFAULT_MCP_BRIDGE_PORT, 9878);

    let bad = McpBridgeConfig { enabled: true, port: 0, allow_write: true };
    assert!(save_mcp_bridge_config(&dir, &bad).is_err());

    let custom = McpBridgeConfig { enabled: true, port: 9912, allow_write: false };
    save_mcp_bridge_config(&dir, &custom).unwrap();
    assert_eq!(load_mcp_bridge_config(&dir), custom);

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let path = dir.join(mcp_config_file_name());
        assert_eq!(fs::metadata(path).unwrap().permissions().mode() & 0o777, 0o600);
    }

    let _ = fs::remove_dir_all(&dir);
}
