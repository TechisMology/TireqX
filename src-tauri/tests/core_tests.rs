use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::{env, fs};
use tireqx_lib::adapter::{AppAdapter, AppEvent, AppWindow, SendOutcome, TireqxAdapter};
use tireqx_lib::core::{self, EnsureCollectionOutcome, IfExists};
use tireqx_lib::crypto::SecretCipher;
use tireqx_lib::db::{init_db, next_id, open_db_read_write, SQLITE_BUSY_TIMEOUT_MS};
use tireqx_lib::mcp::TireqxMcp;
use tireqx_lib::models::{CollectionWithRequests, EnvironmentItem, EnvironmentVar, RequestItem};

/// Returns a unique temporary directory path for one core/connector test.
fn temp_dir(topic: &str) -> PathBuf {
    env::temp_dir().join(format!("tireqx-core-{topic}-{}", next_id("t")))
}

/// Ensures both `init_db` and `open_db_read_write` configure SQLite `busy_timeout`.
#[test]
fn sqlite_connections_enable_busy_timeout() {
    let dir = temp_dir("busy-timeout");
    let conn = init_db(&dir).unwrap();
    let timeout: u64 = conn.query_row("PRAGMA busy_timeout;", [], |r| r.get(0)).unwrap();
    assert_eq!(timeout, SQLITE_BUSY_TIMEOUT_MS);
    drop(conn);

    let rw_conn = open_db_read_write(&dir).unwrap();
    let rw_timeout: u64 = rw_conn.query_row("PRAGMA busy_timeout;", [], |r| r.get(0)).unwrap();
    assert_eq!(rw_timeout, SQLITE_BUSY_TIMEOUT_MS);
    drop(rw_conn);

    let _ = fs::remove_dir_all(&dir);
}

/// Ensures `core::create_environment_unique` validates input, uses the caller's ID prefix, and rejects duplicates.
#[test]
fn core_create_environment_unique_enforces_prefix_and_uniqueness() {
    let dir = temp_dir("env-unique");
    let conn = init_db(&dir).unwrap();
    let cipher = SecretCipher::load_or_create(&dir).unwrap();

    assert!(core::create_environment_unique(&conn, &cipher, "   ", vec![], "env-mcp").is_err());

    let created = core::create_environment_unique(
        &conn,
        &cipher,
        " Staging ",
        vec![EnvironmentVar {
            id: "v1".into(),
            enabled: true,
            key: "base_url".into(),
            value: "https://staging.test".into(),
            secret: false,
        }],
        "env-mcp999",
    )
    .unwrap();
    assert_eq!(created.name, "Staging");
    assert!(created.id.starts_with("env-mcp999-"), "unexpected id: {}", created.id);
    assert!(!created.is_active);

    let dup = core::create_environment_unique(&conn, &cipher, "staging", vec![], "env-mcp999");
    assert!(dup.unwrap_err().contains("already exists"));

    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}

/// Window test double that records events and verifies the shared DB lock is NOT held during `send()`.
struct LockCheckingWindow {
    events: Arc<Mutex<Vec<AppEvent>>>,
    shared_db: Arc<Mutex<rusqlite::Connection>>,
    lock_was_free_during_send: Arc<Mutex<bool>>,
}

impl AppWindow for LockCheckingWindow {
    /// Records emitted app events.
    fn notify(&self, event: AppEvent) {
        self.events.lock().unwrap().push(event);
    }

    /// Confirms the shared SQLite mutex is unlocked while waiting on HTTP/UI execution.
    fn send(&self, _request_id: &str) -> Result<SendOutcome, String> {
        let is_free = self.shared_db.try_lock().is_ok();
        *self.lock_was_free_during_send.lock().unwrap() = is_free;
        Ok(serde_json::from_value(json!({
            "error": null,
            "environment": "Local",
            "response": {
                "status": 200,
                "statusText": "OK",
                "durationMs": 5,
                "sizeBytes": 30,
                "headers": [],
                "body": "token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig_val_123",
                "finalUrl": "https://api.test/ping"
            },
            "testResults": [],
            "testError": null
        }))
        .unwrap())
    }
}

/// Ensures `AppAdapter` shares the app DB handle, releases locks before `send`, and skips redundant `DataChanged` events.
#[test]
fn app_adapter_notifies_only_on_actual_mutations_and_releases_db_lock() {
    let dir = temp_dir("app-adapter");
    let conn = Arc::new(Mutex::new(init_db(&dir).unwrap()));
    let cipher = Arc::new(SecretCipher::load_or_create(&dir).unwrap());
    let events = Arc::new(Mutex::new(Vec::new()));
    let lock_free = Arc::new(Mutex::new(false));

    let window = Arc::new(LockCheckingWindow {
        events: events.clone(),
        shared_db: conn.clone(),
        lock_was_free_during_send: lock_free.clone(),
    });
    let adapter = Arc::new(AppAdapter::new(conn.clone(), cipher, window, true));
    let mcp = TireqxMcp::with_adapter(adapter, true, true);

    // 1. Creating a brand-new collection mutates DB -> emits DataChanged.
    let col: Value = serde_json::from_str(
        &mcp.dispatch_tool("ensure_collection", json!({ "name": "Orders" })).unwrap(),
    )
    .unwrap();
    assert_eq!(col["status"], "created");
    assert_eq!(*events.lock().unwrap(), [AppEvent::DataChanged]);

    // 2. ConfirmationRequired and Existing must NOT emit DataChanged.
    let ask: Value = serde_json::from_str(
        &mcp.dispatch_tool("ensure_collection", json!({ "name": "orders" })).unwrap(),
    )
    .unwrap();
    assert_eq!(ask["status"], "confirmation_required");
    let existing: Value = serde_json::from_str(
        &mcp.dispatch_tool(
            "ensure_collection",
            json!({ "name": "orders", "ifExists": "useExisting" }),
        )
        .unwrap(),
    )
    .unwrap();
    assert_eq!(existing["status"], "existing");
    assert_eq!(events.lock().unwrap().len(), 1);

    // 3. Saving a request emits DataChanged, and send_request releases the DB lock while awaiting UI.
    let req: Value = serde_json::from_str(
        &mcp.dispatch_tool(
            "save_request",
            json!({
                "collectionId": col["id"],
                "name": "Ping",
                "method": "GET",
                "url": "{{base}}/ping"
            }),
        )
        .unwrap(),
    )
    .unwrap();
    assert_eq!(events.lock().unwrap().len(), 2);

    let sent_raw = mcp.dispatch_tool("send_request", json!({ "id": req["id"] })).unwrap();
    assert!(*lock_free.lock().unwrap(), "DB mutex was still held during window.send()");
    assert!(!sent_raw.contains("eyJhbGci"), "JWT leaked in non-JSON body: {sent_raw}");
    assert!(sent_raw.contains("[REDACTED]"));

    drop(mcp);
    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}

/// Pure in-memory mock adapter proving the MCP layer works independently of SQLite.
struct MockAdapter;

impl TireqxAdapter for MockAdapter {
    /// Returns one synthetic collection.
    fn list_collections(&self) -> Result<Vec<CollectionWithRequests>, String> {
        Ok(vec![CollectionWithRequests {
            id: "mock-col".into(),
            name: "Mock API".into(),
            sort_order: 0,
            created_at: 1,
            folders: vec![],
            requests: vec![],
        }])
    }

    /// Always returns not found in the minimal mock.
    fn get_request(&self, id: &str) -> Result<RequestItem, String> {
        Err(format!("Mock missing {id}"))
    }

    /// Returns no environments.
    fn list_environments(&self) -> Result<Vec<EnvironmentItem>, String> {
        Ok(vec![])
    }

    /// Rejects writes in the read-only mock.
    fn create_environment(
        &self,
        _name: String,
        _variables: Vec<EnvironmentVar>,
    ) -> Result<EnvironmentItem, String> {
        Err("read-only mock".into())
    }

    /// Rejects writes in the read-only mock.
    fn ensure_collection(
        &self,
        _name: String,
        _if_exists: Option<IfExists>,
    ) -> Result<EnsureCollectionOutcome, String> {
        Err("read-only mock".into())
    }

    /// Rejects writes in the read-only mock.
    fn save_request(&self, _request: RequestItem) -> Result<RequestItem, String> {
        Err("read-only mock".into())
    }

    /// Rejects window calls in the minimal mock.
    fn open_request(&self, _id: &str) -> Result<(), String> {
        Err("no window".into())
    }

    /// Rejects send calls in the minimal mock.
    fn send_request(&self, _id: &str) -> Result<(RequestItem, SendOutcome), String> {
        Err("no window".into())
    }
}

/// Ensures `TireqxMcp::with_adapter` delegates cleanly to any `TireqxAdapter` without touching disk.
#[test]
fn mcp_layer_works_with_mock_adapter_without_database() {
    let mcp = TireqxMcp::with_adapter(Arc::new(MockAdapter), false, false);
    let listed: Value = serde_json::from_str(&mcp.list_collections().unwrap()).unwrap();
    assert_eq!(listed, json!([{ "id": "mock-col", "name": "Mock API", "requests": [] }]));
}
