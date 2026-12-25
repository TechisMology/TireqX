use crate::crypto::{CryptoState, SecretCipher};
use crate::db::{db_file_name, next_id, now_ms, DbState};
use crate::models::{
    default_raw_content_type, AuthConfig, BodyConfig, CollectionWithRequests, EnvironmentItem,
    EnvironmentVar, HistoryItem, HttpRequestPayload, HttpResponsePayload, KeyValueRow, RequestItem,
    RequestSettings, StorageInfo,
};
use rusqlite::{params, Connection};
use tauri::{Manager, State};

/// Fetches all collections along with their nested requests ordered by sort order.
#[tauri::command]
pub fn get_collections(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
) -> Result<Vec<CollectionWithRequests>, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    load_collections(&conn, &crypto.0)
}

/// Loads all collections with their nested requests from an open connection, decrypting stored auth.
pub fn load_collections(
    conn: &Connection,
    cipher: &SecretCipher,
) -> Result<Vec<CollectionWithRequests>, String> {
    let mut col_stmt = conn
        .prepare("SELECT id, name, sort_order, created_at FROM collections ORDER BY sort_order ASC, created_at ASC")
        .map_err(|e| format!("Failed to prepare collections query: {e}"))?;

    let collections = col_stmt
        .query_map([], |row| {
            Ok(CollectionWithRequests {
                id: row.get(0)?,
                name: row.get(1)?,
                sort_order: row.get(2)?,
                created_at: row.get(3)?,
                requests: Vec::new(),
            })
        })
        .map_err(|e| format!("Failed to query collections: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read collection rows: {e}"))?;

    let mut req_stmt = conn
        .prepare(
            "SELECT id, collection_id, name, method, url, params_json, headers_json, body_type, body_content, body_config_json, auth_json, pre_request_script, test_script, settings_json, sort_order, updated_at
             FROM requests ORDER BY sort_order ASC, updated_at ASC",
        )
        .map_err(|e| format!("Failed to prepare requests query: {e}"))?;

    let requests = req_stmt
        .query_map([], |row| {
            let params_json: String = row.get(5)?;
            let headers_json: String = row.get(6)?;
            let body_config_json: String = row.get(9)?;
            let auth_json: String = row.get(10)?;
            let pre_request_script: String = row.get(11)?;
            let test_script: String = row.get(12)?;
            let settings_json: String = row.get(13)?;

            let params: Vec<KeyValueRow> = serde_json::from_str(&params_json).unwrap_or_default();
            let headers: Vec<KeyValueRow> = serde_json::from_str(&headers_json).unwrap_or_default();
            let body_config: BodyConfig =
                serde_json::from_str(&body_config_json).unwrap_or_default();
            let decrypted_auth = cipher
                .decrypt_if_needed(&auth_json)
                .unwrap_or_else(|_| "{}".to_string());
            let auth: AuthConfig = serde_json::from_str(&decrypted_auth).unwrap_or_default();
            let settings: RequestSettings =
                serde_json::from_str(&settings_json).unwrap_or_default();

            Ok(RequestItem {
                id: row.get(0)?,
                collection_id: row.get(1)?,
                name: row.get(2)?,
                method: row.get(3)?,
                url: row.get(4)?,
                params,
                headers,
                body_type: row.get(7)?,
                body_content: row.get(8)?,
                raw_content_type: body_config.raw_content_type,
                form_data: body_config.form_data,
                url_encoded: body_config.url_encoded,
                binary_file: body_config.binary_file,
                auth,
                pre_request_script,
                test_script,
                settings,
                sort_order: row.get(14)?,
                updated_at: row.get(15)?,
            })
        })
        .map_err(|e| format!("Failed to query requests: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read request rows: {e}"))?;

    let mut result = collections;
    for req in requests {
        if let Some(col) = result.iter_mut().find(|c| c.id == req.collection_id) {
            col.requests.push(req);
        }
    }

    Ok(result)
}

/// Returns SQLite's `data_version`, which changes only when another connection modifies the database.
#[tauri::command]
pub fn get_data_version(state: State<'_, DbState>) -> Result<i64, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    read_data_version(&conn)
}

/// Reads `PRAGMA data_version` from an open connection.
pub fn read_data_version(conn: &Connection) -> Result<i64, String> {
    conn.query_row("PRAGMA data_version", [], |row| row.get(0))
        .map_err(|e| format!("Failed to read database version: {e}"))
}

/// Creates a new collection in SQLite and returns the created record.
#[tauri::command]
pub fn create_collection(
    state: State<'_, DbState>,
    name: String,
) -> Result<CollectionWithRequests, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    insert_collection(&conn, &name)
}

/// Inserts a collection after the existing ones and returns the created record.
pub fn insert_collection(conn: &Connection, name: &str) -> Result<CollectionWithRequests, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Collection name cannot be empty".to_string());
    }

    let id = next_id("col");
    let ts = now_ms();
    let max_order: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(sort_order), -1) FROM collections",
            [],
            |r| r.get(0),
        )
        .unwrap_or(-1);

    conn.execute(
        "INSERT INTO collections (id, name, sort_order, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![id, trimmed, max_order + 1, ts],
    )
    .map_err(|e| format!("Failed to insert collection: {e}"))?;

    Ok(CollectionWithRequests {
        id,
        name: trimmed.to_string(),
        sort_order: max_order + 1,
        created_at: ts,
        requests: Vec::new(),
    })
}

/// Renames an existing collection in SQLite by ID.
#[tauri::command]
pub fn rename_collection(
    state: State<'_, DbState>,
    id: String,
    name: String,
) -> Result<(), String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Collection name cannot be empty".to_string());
    }

    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    let updated = conn
        .execute(
            "UPDATE collections SET name = ?1 WHERE id = ?2",
            params![trimmed, id],
        )
        .map_err(|e| format!("Failed to rename collection: {e}"))?;

    if updated == 0 {
        return Err("Collection not found".to_string());
    }
    Ok(())
}

/// Deletes a collection and cascades deletion to its requests.
#[tauri::command]
pub fn delete_collection(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    conn.execute("DELETE FROM collections WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete collection: {e}"))?;
    Ok(())
}

/// Inserts or updates a saved request including params, headers, body, and encrypted auth config.
#[tauri::command]
pub fn save_request(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
    request: RequestItem,
) -> Result<RequestItem, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    store_request(&conn, &crypto.0, request)
}

/// Inserts or updates a request on an open connection, encrypting its auth config.
pub fn store_request(
    conn: &Connection,
    cipher: &SecretCipher,
    mut request: RequestItem,
) -> Result<RequestItem, String> {
    if request.id.trim().is_empty() {
        request.id = next_id("req");
    }
    request.updated_at = now_ms();

    let params_json = serde_json::to_string(&request.params)
        .map_err(|e| format!("Failed to serialize params: {e}"))?;
    let headers_json = serde_json::to_string(&request.headers)
        .map_err(|e| format!("Failed to serialize headers: {e}"))?;

    let body_config = BodyConfig {
        raw_content_type: if request.raw_content_type.trim().is_empty() {
            default_raw_content_type()
        } else {
            request.raw_content_type.clone()
        },
        form_data: request.form_data.clone(),
        url_encoded: request.url_encoded.clone(),
        binary_file: request.binary_file.clone(),
    };
    let body_config_json = serde_json::to_string(&body_config)
        .map_err(|e| format!("Failed to serialize body config: {e}"))?;
    let auth_json_plain = serde_json::to_string(&request.auth)
        .map_err(|e| format!("Failed to serialize auth config: {e}"))?;
    let auth_json = cipher.encrypt(&auth_json_plain)?;
    let settings_json = serde_json::to_string(&request.settings)
        .map_err(|e| format!("Failed to serialize request settings: {e}"))?;

    conn.execute(
        "INSERT INTO requests (id, collection_id, name, method, url, params_json, headers_json, body_type, body_content, body_config_json, auth_json, pre_request_script, test_script, settings_json, sort_order, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
         ON CONFLICT(id) DO UPDATE SET
           collection_id = excluded.collection_id,
           name = excluded.name,
           method = excluded.method,
           url = excluded.url,
           params_json = excluded.params_json,
           headers_json = excluded.headers_json,
           body_type = excluded.body_type,
           body_content = excluded.body_content,
           body_config_json = excluded.body_config_json,
           auth_json = excluded.auth_json,
           pre_request_script = excluded.pre_request_script,
           test_script = excluded.test_script,
           settings_json = excluded.settings_json,
           sort_order = excluded.sort_order,
           updated_at = excluded.updated_at",
        params![
            request.id,
            request.collection_id,
            request.name,
            request.method,
            request.url,
            params_json,
            headers_json,
            request.body_type,
            request.body_content,
            body_config_json,
            auth_json,
            request.pre_request_script,
            request.test_script,
            settings_json,
            request.sort_order,
            request.updated_at,
        ],
    )
    .map_err(|e| format!("Failed to save request: {e}"))?;

    Ok(request)
}

/// Renames an existing saved request in SQLite by ID.
#[tauri::command]
pub fn rename_request(state: State<'_, DbState>, id: String, name: String) -> Result<(), String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Request name cannot be empty".to_string());
    }

    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    let updated = conn
        .execute(
            "UPDATE requests SET name = ?1, updated_at = ?2 WHERE id = ?3",
            params![trimmed, now_ms(), id],
        )
        .map_err(|e| format!("Failed to rename request: {e}"))?;

    if updated == 0 {
        return Err("Request not found".to_string());
    }
    Ok(())
}

/// Deletes a saved request by its identifier.
#[tauri::command]
pub fn delete_request(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    conn.execute("DELETE FROM requests WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete request: {e}"))?;
    Ok(())
}

/// Fetches all configured environments from SQLite and decrypts their stored variables.
#[tauri::command]
pub fn get_environments(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
) -> Result<Vec<EnvironmentItem>, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    load_environments(&conn, &crypto.0)
}

/// Loads all environments from an open connection, decrypting their stored variables.
pub fn load_environments(
    conn: &Connection,
    cipher: &SecretCipher,
) -> Result<Vec<EnvironmentItem>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, variables_json, is_active, updated_at FROM environments ORDER BY updated_at ASC")
        .map_err(|e| format!("Failed to prepare environments query: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            let vars_json_raw: String = row.get(2)?;
            let decrypted_vars = cipher
                .decrypt_if_needed(&vars_json_raw)
                .unwrap_or_else(|_| "[]".to_string());
            let variables: Vec<EnvironmentVar> =
                serde_json::from_str(&decrypted_vars).unwrap_or_default();
            let active_int: i64 = row.get(3)?;
            Ok(EnvironmentItem {
                id: row.get(0)?,
                name: row.get(1)?,
                variables,
                is_active: active_int != 0,
                updated_at: row.get(4)?,
            })
        })
        .map_err(|e| format!("Failed to query environments: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read environment rows: {e}"))?;

    Ok(rows)
}

/// Inserts or updates an environment and encrypts its variable list at rest.
#[tauri::command]
pub fn save_environment(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
    env: EnvironmentItem,
) -> Result<EnvironmentItem, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    store_environment(&conn, &crypto.0, env)
}

/// Inserts or updates an environment on an open connection, generating an ID when it is empty.
pub fn store_environment(
    conn: &Connection,
    cipher: &SecretCipher,
    mut env: EnvironmentItem,
) -> Result<EnvironmentItem, String> {
    let trimmed = env.name.trim();
    if trimmed.is_empty() {
        return Err("Environment name cannot be empty".to_string());
    }
    env.name = trimmed.to_string();

    if env.id.trim().is_empty() {
        env.id = next_id("env");
    }
    env.updated_at = now_ms();

    let vars_json_plain = serde_json::to_string(&env.variables)
        .map_err(|e| format!("Failed to serialize variables: {e}"))?;
    let vars_json = cipher.encrypt(&vars_json_plain)?;

    if env.is_active {
        conn.execute("UPDATE environments SET is_active = 0", [])
            .map_err(|e| format!("Failed to reset active environment: {e}"))?;
    }

    conn.execute(
        "INSERT INTO environments (id, name, variables_json, is_active, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           variables_json = excluded.variables_json,
           is_active = excluded.is_active,
           updated_at = excluded.updated_at",
        params![
            env.id,
            env.name,
            vars_json,
            if env.is_active { 1 } else { 0 },
            env.updated_at
        ],
    )
    .map_err(|e| format!("Failed to save environment: {e}"))?;

    Ok(env)
}

/// Sets the active environment by ID, or clears active selection when `None`.
#[tauri::command]
pub fn set_active_environment(state: State<'_, DbState>, id: Option<String>) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    conn.execute("UPDATE environments SET is_active = 0", [])
        .map_err(|e| format!("Failed to clear active environment: {e}"))?;

    if let Some(env_id) = id {
        conn.execute(
            "UPDATE environments SET is_active = 1 WHERE id = ?1",
            params![env_id],
        )
        .map_err(|e| format!("Failed to set active environment: {e}"))?;
    }

    Ok(())
}

/// Deletes an environment by ID.
#[tauri::command]
pub fn delete_environment(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    conn.execute("DELETE FROM environments WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete environment: {e}"))?;
    Ok(())
}

/// Fetches recent HTTP request history entries ordered newest first.
#[tauri::command]
pub fn get_history(
    state: State<'_, DbState>,
    limit: Option<usize>,
) -> Result<Vec<HistoryItem>, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    let max_rows = limit.unwrap_or(50) as i64;

    let mut stmt = conn
        .prepare(
            "SELECT id, method, url, status, status_text, duration_ms, size_bytes, request_json, response_json, created_at
             FROM history ORDER BY created_at DESC LIMIT ?1",
        )
        .map_err(|e| format!("Failed to prepare history query: {e}"))?;

    let rows = stmt
        .query_map(params![max_rows], |row| {
            let req_json: String = row.get(7)?;
            let res_json: Option<String> = row.get(8)?;

            let request: HttpRequestPayload =
                serde_json::from_str(&req_json).unwrap_or(HttpRequestPayload {
                    method: row.get(1)?,
                    url: row.get(2)?,
                    params: Vec::new(),
                    headers: Vec::new(),
                    body_type: "none".into(),
                    body_content: String::new(),
                    raw_content_type: default_raw_content_type(),
                    form_data: Vec::new(),
                    url_encoded: Vec::new(),
                    binary_file: None,
                    auth: AuthConfig::default(),
                    timeout_ms: None,
                    verify_ssl: true,
                    follow_redirects: true,
                    max_redirects: 10,
                    user_agent: None,
                    save_history: true,
                });

            let response: Option<HttpResponsePayload> =
                res_json.and_then(|s| serde_json::from_str(&s).ok());

            Ok(HistoryItem {
                id: row.get(0)?,
                method: row.get(1)?,
                url: row.get(2)?,
                status: row.get::<_, Option<i64>>(3)?.map(|v| v as u16),
                status_text: row.get(4)?,
                duration_ms: row.get::<_, Option<i64>>(5)?.map(|v| v as u64),
                size_bytes: row.get::<_, Option<i64>>(6)?.map(|v| v as usize),
                request,
                response,
                created_at: row.get(9)?,
            })
        })
        .map_err(|e| format!("Failed to query history: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read history rows: {e}"))?;

    Ok(rows)
}

/// Clears all saved entries from the request history table.
#[tauri::command]
pub fn clear_history(state: State<'_, DbState>) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    conn.execute("DELETE FROM history", [])
        .map_err(|e| format!("Failed to clear history: {e}"))?;
    Ok(())
}

/// Writes exported text content (such as collection JSON) to the user's Downloads directory.
#[tauri::command]
pub fn save_export_file(
    app: tauri::AppHandle,
    file_name: String,
    content: String,
) -> Result<String, String> {
    let base_name = std::path::Path::new(file_name.trim())
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.is_empty())
        .ok_or_else(|| "Invalid export file name".to_string())?;

    let target_dir = app
        .path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| format!("Failed to resolve export directory: {e}"))?;

    std::fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Failed to create export directory: {e}"))?;

    let mut target_path = target_dir.join(base_name);
    if target_path.exists() {
        let stem = target_path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("export")
            .to_string();
        let ext = target_path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| format!(".{e}"))
            .unwrap_or_default();

        let mut counter = 2usize;
        while target_path.exists() {
            target_path = target_dir.join(format!("{stem}-{counter}{ext}"));
            counter += 1;
        }
    }

    std::fs::write(&target_path, content.as_bytes())
        .map_err(|e| format!("Failed to write export file: {e}"))?;

    Ok(target_path.to_string_lossy().into_owned())
}

/// Returns local SQLite database file path and current file size in bytes.
#[tauri::command]
pub fn get_storage_info(app: tauri::AppHandle) -> Result<StorageInfo, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;

    let db_path = app_data_dir.join(db_file_name());
    let db_size_bytes = std::fs::metadata(&db_path).map(|m| m.len()).unwrap_or(0);

    Ok(StorageInfo {
        db_path: db_path.to_string_lossy().into_owned(),
        db_size_bytes,
    })
}
