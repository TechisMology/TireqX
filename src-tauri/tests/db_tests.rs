use rusqlite::Connection;
use std::env;
use std::fs;
use tireqx_lib::crypto::SecretCipher;
use tireqx_lib::db::{db_file_name, encrypt_legacy_plaintext_secrets, init_db, next_id};

/// Ensures debug/dev builds use an isolated `tireqx-dev.db` database separate from production `tireqx.db`.
#[test]
fn db_file_name_uses_dev_db_in_debug_builds() {
    assert_eq!(db_file_name(), "tireqx-dev.db");
}

/// Ensures a fresh SQLite database initializes with empty collections and requests tables.
#[test]
fn sqlite_init_starts_empty() {
    let dir = env::temp_dir().join(format!("tireqx-db-empty-{}", next_id("t")));
    let conn = init_db(&dir).expect("init_db should succeed");

    let col_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM collections", [], |r| r.get(0))
        .unwrap();
    let req_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM requests", [], |r| r.get(0))
        .unwrap();

    assert_eq!(col_count, 0);
    assert_eq!(req_count, 0);

    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures legacy databases missing newer columns are migrated cleanly without data loss.
#[test]
fn sqlite_migrates_missing_auth_and_body_columns() {
    let dir = env::temp_dir().join(format!("tireqx-db-mig-{}", next_id("t")));
    fs::create_dir_all(&dir).unwrap();
    let db_path = dir.join(db_file_name());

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

/// Ensures legacy plaintext `auth_json` and `variables_json` rows are upgraded to AES-256-GCM ciphertext.
#[test]
fn sqlite_encrypts_legacy_plaintext_secrets() {
    let dir = env::temp_dir().join(format!("tireqx-db-enc-{}", next_id("t")));
    let cipher = SecretCipher::load_or_create(&dir).expect("cipher should initialize");
    let conn = init_db(&dir).expect("init_db should succeed");

    conn.execute(
        "INSERT INTO collections (id, name, sort_order, created_at) VALUES ('c1', 'Col', 0, 1)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO requests (id, collection_id, name, method, url, auth_json, updated_at)
         VALUES ('r1', 'c1', 'Req', 'GET', 'https://example.com', '{\"authType\":\"bearer\",\"token\":\"abc\"}', 1)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO environments (id, name, variables_json, is_active, updated_at)
         VALUES ('e1', 'Local', '[{\"id\":\"1\",\"enabled\":true,\"key\":\"secret\",\"value\":\"xyz\"}]', 1, 1)",
        [],
    )
    .unwrap();

    encrypt_legacy_plaintext_secrets(&conn, &cipher).expect("migration should encrypt secrets");

    let stored_auth: String = conn
        .query_row("SELECT auth_json FROM requests WHERE id = 'r1'", [], |r| {
            r.get(0)
        })
        .unwrap();
    let stored_vars: String = conn
        .query_row(
            "SELECT variables_json FROM environments WHERE id = 'e1'",
            [],
            |r| r.get(0),
        )
        .unwrap();

    assert!(SecretCipher::is_encrypted(&stored_auth));
    assert!(SecretCipher::is_encrypted(&stored_vars));
    assert_eq!(
        cipher.decrypt_if_needed(&stored_auth).unwrap(),
        r#"{"authType":"bearer","token":"abc"}"#
    );
    assert_eq!(
        cipher.decrypt_if_needed(&stored_vars).unwrap(),
        r#"[{"id":"1","enabled":true,"key":"secret","value":"xyz"}]"#
    );

    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}
