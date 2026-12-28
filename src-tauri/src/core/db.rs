use super::crypto::{restrict_permissions, SecretCipher};
use rusqlite::{params, Connection, OpenFlags, Transaction, TransactionBehavior};
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

/// Shared SQLite connection handle managed by the Tauri app and reused by the local core/bridge.
pub struct DbState(pub Arc<Mutex<Connection>>);

/// Default SQLite busy timeout in milliseconds so concurrent readers/writers wait instead of failing immediately.
pub const SQLITE_BUSY_TIMEOUT_MS: u64 = 5_000;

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

/// Returns the active SQLite database filename (`tireqx-dev.db` in debug/dev builds, `tireqx.db` in release builds).
pub fn db_file_name() -> &'static str {
    if cfg!(debug_assertions) {
        "tireqx-dev.db"
    } else {
        "tireqx.db"
    }
}

/// Initializes the SQLite database in `app_data_dir`, locks file permissions, and runs schema migrations.
pub fn init_db(app_data_dir: &Path) -> Result<Connection, String> {
    fs::create_dir_all(app_data_dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    restrict_permissions(app_data_dir, true);

    let db_name = db_file_name();
    let db_path = app_data_dir.join(db_name);
    let conn = Connection::open(&db_path)
        .map_err(|e| format!("Failed to open SQLite database at {:?}: {e}", db_path))?;
    restrict_permissions(&db_path, false);

    conn.execute_batch(
        "
        PRAGMA busy_timeout = 5000;
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS collections (
            id          TEXT PRIMARY KEY,
            name        TEXT NOT NULL,
            sort_order  INTEGER NOT NULL DEFAULT 0,
            created_at  INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS folders (
            id            TEXT PRIMARY KEY,
            collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
            parent_id     TEXT REFERENCES folders(id) ON DELETE CASCADE,
            name          TEXT NOT NULL,
            sort_order    INTEGER NOT NULL DEFAULT 0,
            created_at    INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS requests (
            id               TEXT PRIMARY KEY,
            collection_id    TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
            folder_id        TEXT REFERENCES folders(id) ON DELETE CASCADE,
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

        CREATE TABLE IF NOT EXISTS global_variables (
            id             TEXT PRIMARY KEY,
            variables_json TEXT NOT NULL DEFAULT '[]',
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

        CREATE TABLE IF NOT EXISTS cookies (
            id          TEXT PRIMARY KEY,
            domain      TEXT NOT NULL,
            path        TEXT NOT NULL DEFAULT '/',
            name        TEXT NOT NULL,
            value_enc   TEXT NOT NULL DEFAULT '',
            expires_at  INTEGER,
            secure      INTEGER NOT NULL DEFAULT 0,
            http_only   INTEGER NOT NULL DEFAULT 0,
            same_site   TEXT NOT NULL DEFAULT '',
            host_only   INTEGER NOT NULL DEFAULT 1,
            updated_at  INTEGER NOT NULL,
            UNIQUE(domain, path, name)
        );

        CREATE INDEX IF NOT EXISTS idx_folders_collection ON folders(collection_id, parent_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_requests_collection ON requests(collection_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_history_created_at ON history(created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_cookies_domain ON cookies(domain);
        ",
    )
    .map_err(|e| format!("Failed to initialize SQLite schema: {e}"))?;

    migrate_schema(&conn)?;

    // Restrict WAL/SHM sidecar files created after WAL mode activation
    for suffix in ["-wal", "-shm"] {
        let sidecar = app_data_dir.join(format!("{db_name}{suffix}"));
        if sidecar.exists() {
            restrict_permissions(&sidecar, false);
        }
    }

    Ok(conn)
}

/// Opens the existing SQLite database read-only, without creating files or running migrations.
pub fn open_db_read_only(app_data_dir: &Path) -> Result<Connection, String> {
    open_existing_db(app_data_dir, OpenFlags::SQLITE_OPEN_READ_ONLY)
}

/// Opens the existing SQLite database for writing, without creating files or running migrations.
pub fn open_db_read_write(app_data_dir: &Path) -> Result<Connection, String> {
    open_existing_db(app_data_dir, OpenFlags::SQLITE_OPEN_READ_WRITE)
}

/// Opens the database with `flags`, failing when the app has not created it yet.
fn open_existing_db(app_data_dir: &Path, flags: OpenFlags) -> Result<Connection, String> {
    let db_path = app_data_dir.join(db_file_name());
    if !db_path.exists() {
        return Err(format!(
            "TireqX database not found at {}. Open the TireqX app once, then try again.",
            db_path.display()
        ));
    }
    let conn = Connection::open_with_flags(&db_path, flags)
        .map_err(|e| format!("Failed to open SQLite database: {e}"))?;
    conn.execute_batch("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;")
        .map_err(|e| format!("Failed to configure SQLite database: {e}"))?;
    Ok(conn)
}

/// Starts an `IMMEDIATE` write transaction so duplicate checks and inserts execute atomically across processes.
pub fn begin_immediate(conn: &Connection) -> Result<Transaction<'_>, String> {
    Transaction::new_unchecked(conn, TransactionBehavior::Immediate)
        .map_err(|e| format!("Failed to start database write: {e}"))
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

    if !columns.iter().any(|c| c == "folder_id") {
        conn.execute(
            "ALTER TABLE requests ADD COLUMN folder_id TEXT REFERENCES folders(id) ON DELETE CASCADE",
            [],
        )
        .map_err(|e| format!("Failed to migrate requests.folder_id: {e}"))?;
    }

    Ok(())
}
