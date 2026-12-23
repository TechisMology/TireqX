use crate::crypto::{restrict_permissions, SecretCipher};
use crate::models::KeyValueRow;
use rusqlite::{params, Connection};
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

pub struct DbState(pub Mutex<Connection>);

static ID_COUNTER: AtomicU64 = AtomicU64::new(1);

/// Returns the current UNIX timestamp in milliseconds.
pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Generates a unique prefixed identifier using timestamp and monotonic counter.
pub fn next_id(prefix: &str) -> String {
    let seq = ID_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("{prefix}-{}-{seq}", now_ms())
}

/// Initializes the SQLite database in `app_data_dir`, locks file permissions, runs migrations, and seeds defaults.
pub fn init_db(app_data_dir: &Path) -> Result<Connection, String> {
    fs::create_dir_all(app_data_dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    restrict_permissions(app_data_dir, true);

    let db_path = app_data_dir.join("tireqx.db");
    let conn = Connection::open(&db_path)
        .map_err(|e| format!("Failed to open SQLite database at {:?}: {e}", db_path))?;
    restrict_permissions(&db_path, false);

    conn.execute_batch(
        "
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS collections (
            id          TEXT PRIMARY KEY,
            name        TEXT NOT NULL,
            sort_order  INTEGER NOT NULL DEFAULT 0,
            created_at  INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS requests (
            id               TEXT PRIMARY KEY,
            collection_id    TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
            name             TEXT NOT NULL,
            method           TEXT NOT NULL,
            url              TEXT NOT NULL,
            params_json      TEXT NOT NULL DEFAULT '[]',
            headers_json     TEXT NOT NULL DEFAULT '[]',
            body_type        TEXT NOT NULL DEFAULT 'none',
            body_content     TEXT NOT NULL DEFAULT '',
            body_config_json   TEXT NOT NULL DEFAULT '{}',
            auth_json          TEXT NOT NULL DEFAULT '{}',
            pre_request_script TEXT NOT NULL DEFAULT '',
            test_script        TEXT NOT NULL DEFAULT '',
            settings_json      TEXT NOT NULL DEFAULT '{}',
            sort_order         INTEGER NOT NULL DEFAULT 0,
            updated_at       INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS environments (
            id             TEXT PRIMARY KEY,
            name           TEXT NOT NULL,
            variables_json TEXT NOT NULL DEFAULT '[]',
            is_active      INTEGER NOT NULL DEFAULT 0,
            updated_at     INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS history (
            id            TEXT PRIMARY KEY,
            method        TEXT NOT NULL,
            url           TEXT NOT NULL,
            status        INTEGER,
            status_text   TEXT,
            duration_ms   INTEGER,
            size_bytes    INTEGER,
            request_json  TEXT NOT NULL,
            response_json TEXT,
            created_at    INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_requests_collection ON requests(collection_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_history_created_at ON history(created_at DESC);
        ",
    )
    .map_err(|e| format!("Failed to initialize SQLite schema: {e}"))?;

    migrate_schema(&conn)?;
    seed_initial_data(&conn)?;

    // Restrict WAL/SHM sidecar files created after WAL mode activation
    for suffix in ["-wal", "-shm"] {
        let sidecar = app_data_dir.join(format!("tireqx.db{suffix}"));
        if sidecar.exists() {
            restrict_permissions(&sidecar, false);
        }
    }

    Ok(conn)
}

/// Upgrades any legacy plaintext `auth_json` and `variables_json` rows in-place to AES-256-GCM ciphertext.
pub fn encrypt_legacy_plaintext_secrets(
    conn: &Connection,
    cipher: &SecretCipher,
) -> Result<(), String> {
    let mut req_stmt = conn
        .prepare("SELECT id, auth_json FROM requests")
        .map_err(|e| format!("Failed to scan requests for encryption migration: {e}"))?;
    let req_rows: Vec<(String, String)> = req_stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
        .map_err(|e| format!("Failed to read requests for encryption migration: {e}"))?
        .filter_map(Result::ok)
        .collect();
    drop(req_stmt);

    for (id, auth_json) in req_rows {
        if !SecretCipher::is_encrypted(&auth_json) {
            let encrypted = cipher.encrypt(&auth_json)?;
            conn.execute(
                "UPDATE requests SET auth_json = ?1 WHERE id = ?2",
                params![encrypted, id],
            )
            .map_err(|e| format!("Failed to encrypt legacy auth_json for request {id}: {e}"))?;
        }
    }

    let mut env_stmt = conn
        .prepare("SELECT id, variables_json FROM environments")
        .map_err(|e| format!("Failed to scan environments for encryption migration: {e}"))?;
    let env_rows: Vec<(String, String)> = env_stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
        .map_err(|e| format!("Failed to read environments for encryption migration: {e}"))?
        .filter_map(Result::ok)
        .collect();
    drop(env_stmt);

    for (id, vars_json) in env_rows {
        if !SecretCipher::is_encrypted(&vars_json) {
            let encrypted = cipher.encrypt(&vars_json)?;
            conn.execute(
                "UPDATE environments SET variables_json = ?1 WHERE id = ?2",
                params![encrypted, id],
            )
            .map_err(|e| format!("Failed to encrypt legacy variables_json for env {id}: {e}"))?;
        }
    }

    Ok(())
}

/// Applies incremental column migrations on existing SQLite tables.
fn migrate_schema(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare("PRAGMA table_info(requests)")
        .map_err(|e| format!("Failed to inspect requests table: {e}"))?;

    let columns: Vec<String> = stmt
        .query_map([], |row| row.get(1))
        .map_err(|e| format!("Failed to read table_info: {e}"))?
        .filter_map(Result::ok)
        .collect();

    if !columns.iter().any(|c| c == "body_config_json") {
        conn.execute(
            "ALTER TABLE requests ADD COLUMN body_config_json TEXT NOT NULL DEFAULT '{}'",
            [],
        )
        .map_err(|e| format!("Failed to migrate requests.body_config_json: {e}"))?;
    }

    if !columns.iter().any(|c| c == "auth_json") {
        conn.execute(
            "ALTER TABLE requests ADD COLUMN auth_json TEXT NOT NULL DEFAULT '{}'",
            [],
        )
        .map_err(|e| format!("Failed to migrate requests.auth_json: {e}"))?;
    }

    if !columns.iter().any(|c| c == "pre_request_script") {
        conn.execute(
            "ALTER TABLE requests ADD COLUMN pre_request_script TEXT NOT NULL DEFAULT ''",
            [],
        )
        .map_err(|e| format!("Failed to migrate requests.pre_request_script: {e}"))?;
    }

    if !columns.iter().any(|c| c == "test_script") {
        conn.execute(
            "ALTER TABLE requests ADD COLUMN test_script TEXT NOT NULL DEFAULT ''",
            [],
        )
        .map_err(|e| format!("Failed to migrate requests.test_script: {e}"))?;
    }

    if !columns.iter().any(|c| c == "settings_json") {
        conn.execute(
            "ALTER TABLE requests ADD COLUMN settings_json TEXT NOT NULL DEFAULT '{}'",
            [],
        )
        .map_err(|e| format!("Failed to migrate requests.settings_json: {e}"))?;
    }

    Ok(())
}

/// Populates initial collections and sample requests when the database is empty.
fn seed_initial_data(conn: &Connection) -> Result<(), String> {
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM collections", [], |row| row.get(0))
        .map_err(|e| format!("Failed to count collections: {e}"))?;

    if count > 0 {
        return Ok(());
    }

    let ts = now_ms();

    let collections = [
        ("user-service", "User Service", 0),
        ("auth-service", "Auth Service", 1),
        ("product-service", "Product Service", 2),
        ("others", "Others", 3),
    ];

    for (id, name, sort_order) in collections {
        conn.execute(
            "INSERT INTO collections (id, name, sort_order, created_at) VALUES (?1, ?2, ?3, ?4)",
            params![id, name, sort_order, ts],
        )
        .map_err(|e| format!("Failed to seed collection {id}: {e}"))?;
    }

    let sample_params = serde_json::to_string(&vec![
        KeyValueRow {
            id: "1".into(),
            enabled: true,
            key: "page".into(),
            value: "1".into(),
            description: "Page number".into(),
        },
        KeyValueRow {
            id: "2".into(),
            enabled: true,
            key: "limit".into(),
            value: "10".into(),
            description: "Items per page".into(),
        },
    ])
    .unwrap_or_else(|_| "[]".to_string());

    let sample_requests = [
        (
            "get-users",
            "user-service",
            "Get Users",
            "GET",
            "https://jsonplaceholder.typicode.com/users",
            sample_params.as_str(),
            "none",
            "",
            0,
        ),
        (
            "create-user",
            "user-service",
            "Create User",
            "POST",
            "https://jsonplaceholder.typicode.com/users",
            "[]",
            "json",
            "{\n  \"name\": \"John Doe\",\n  \"email\": \"john@example.com\"\n}",
            1,
        ),
        (
            "update-user",
            "user-service",
            "Update User",
            "PUT",
            "https://jsonplaceholder.typicode.com/users/1",
            "[]",
            "json",
            "{\n  \"name\": \"John Updated\"\n}",
            2,
        ),
        (
            "delete-user",
            "user-service",
            "Delete User",
            "DELETE",
            "https://jsonplaceholder.typicode.com/users/1",
            "[]",
            "none",
            "",
            3,
        ),
    ];

    for (id, col_id, name, method, url, params_json, body_type, body_content, sort_order) in
        sample_requests
    {
        conn.execute(
            "INSERT INTO requests (id, collection_id, name, method, url, params_json, headers_json, body_type, body_content, body_config_json, auth_json, pre_request_script, test_script, settings_json, sort_order, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, '[]', ?7, ?8, '{}', '{}', '', '', '{}', ?9, ?10)",
            params![id, col_id, name, method, url, params_json, body_type, body_content, sort_order, ts],
        )
        .map_err(|e| format!("Failed to seed request {id}: {e}"))?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    #[test]
    fn sqlite_init_and_seed_works() {
        let dir = env::temp_dir().join(format!("tireqx-db-test-{}", now_ms()));
        let conn = init_db(&dir).expect("init_db should succeed");

        let col_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM collections", [], |r| r.get(0))
            .unwrap();
        let req_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM requests", [], |r| r.get(0))
            .unwrap();

        assert_eq!(col_count, 4);
        assert_eq!(req_count, 4);

        drop(conn);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn sqlite_migrates_missing_auth_and_body_columns() {
        let dir = env::temp_dir().join(format!("tireqx-db-mig-{}", now_ms()));
        fs::create_dir_all(&dir).unwrap();
        let db_path = dir.join("tireqx.db");

        let legacy = Connection::open(&db_path).unwrap();
        legacy
            .execute_batch(
                "
                CREATE TABLE collections (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    created_at INTEGER NOT NULL
                );
                CREATE TABLE requests (
                    id TEXT PRIMARY KEY,
                    collection_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    method TEXT NOT NULL,
                    url TEXT NOT NULL,
                    params_json TEXT NOT NULL DEFAULT '[]',
                    headers_json TEXT NOT NULL DEFAULT '[]',
                    body_type TEXT NOT NULL DEFAULT 'none',
                    body_content TEXT NOT NULL DEFAULT '',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    updated_at INTEGER NOT NULL
                );
                ",
            )
            .unwrap();
        drop(legacy);

        let conn = init_db(&dir).expect("init_db should migrate legacy schema");
        let mut stmt = conn.prepare("PRAGMA table_info(requests)").unwrap();
        let cols: Vec<String> = stmt
            .query_map([], |row| row.get(1))
            .unwrap()
            .filter_map(Result::ok)
            .collect();

        assert!(cols.iter().any(|c| c == "body_config_json"));
        assert!(cols.iter().any(|c| c == "auth_json"));
        assert!(cols.iter().any(|c| c == "pre_request_script"));
        assert!(cols.iter().any(|c| c == "test_script"));
        assert!(cols.iter().any(|c| c == "settings_json"));

        drop(stmt);
        drop(conn);
        let _ = fs::remove_dir_all(&dir);
    }
}
