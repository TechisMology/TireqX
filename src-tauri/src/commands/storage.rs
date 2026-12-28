//! Thin Tauri IPC command wrappers delegating workspace, cookie, and storage operations to `crate::core`.

use crate::core::cookies::{clear_cookies_in_db, delete_cookie_in_db, load_cookies, upsert_cookie};
use crate::core::crypto::CryptoState;
use crate::core::db::{db_file_name, DbState};
use crate::core::models::{
    default_raw_content_type, AuthConfig, CollectionWithRequests, CookieItem, EnvironmentItem,
    EnvironmentVar, FolderItem, HistoryItem, HttpRequestPayload, HttpResponsePayload, RequestItem,
    StorageInfo,
};
use rusqlite::params;
use tauri::{Manager, State};

pub use crate::core::workspace::{
    delete_collection_in_db, delete_environment_in_db, delete_folder_in_db, delete_request_in_db,
    insert_collection, insert_folder, load_collections, load_environments, load_global_variables,
    rename_collection_in_db, rename_folder_in_db, rename_request_in_db,
    set_active_environment_in_db, store_environment, store_global_variables, store_request,
};
    
/// Fetches all collections along with their nested folders and requests ordered by sort order.
#[tauri::command]
pub fn get_collections(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
) -> Result<Vec<CollectionWithRequests>, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    load_collections(&conn, &crypto.0)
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

/// Creates a nested folder inside a collection (at root when `parent_id` is `None`).
#[tauri::command]
pub fn create_folder(
    state: State<'_, DbState>,
    collection_id: String,
    parent_id: Option<String>,
    name: String,
) -> Result<FolderItem, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    insert_folder(&conn, &collection_id, parent_id.as_deref(), &name)
}

/// Renames an existing nested folder in SQLite by ID.
#[tauri::command]
pub fn rename_folder(state: State<'_, DbState>, id: String, name: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    rename_folder_in_db(&conn, &id, &name)
}

/// Deletes a folder and cascades deletion to all nested subfolders and requests inside it.
#[tauri::command]
pub fn delete_folder(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    delete_folder_in_db(&conn, &id)
}

/// Renames an existing collection in SQLite by ID.
#[tauri::command]
pub fn rename_collection(
    state: State<'_, DbState>,
    id: String,
    name: String,
) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    rename_collection_in_db(&conn, &id, &name)
}

/// Deletes a collection and cascades deletion to its folders and requests.
#[tauri::command]
pub fn delete_collection(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    delete_collection_in_db(&conn, &id)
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

/// Renames an existing saved request in SQLite by ID.
#[tauri::command]
pub fn rename_request(state: State<'_, DbState>, id: String, name: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    rename_request_in_db(&conn, &id, &name)
}

/// Deletes a saved request by its identifier.
#[tauri::command]
pub fn delete_request(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    delete_request_in_db(&conn, &id)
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

/// Sets the active environment by ID, or clears active selection when `None`.
#[tauri::command]
pub fn set_active_environment(state: State<'_, DbState>, id: Option<String>) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    set_active_environment_in_db(&conn, id.as_deref())
}

/// Deletes an environment by ID.
#[tauri::command]
pub fn delete_environment(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    delete_environment_in_db(&conn, &id)
}

/// Fetches all workspace global variables from SQLite and decrypts them.
#[tauri::command]
pub fn get_global_variables(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
) -> Result<Vec<EnvironmentVar>, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    load_global_variables(&conn, &crypto.0)
}

/// Persists workspace global variables to SQLite with AES-256-GCM encryption at rest.
#[tauri::command]
pub fn save_global_variables(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
    variables: Vec<EnvironmentVar>,
) -> Result<Vec<EnvironmentVar>, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    store_global_variables(&conn, &crypto.0, variables)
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

/// Returns all non-expired cookies from the local Cookie Jar with decrypted values.
#[tauri::command]
pub fn get_cookies(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
) -> Result<Vec<CookieItem>, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    load_cookies(&conn, &crypto.0)
}

/// Inserts or updates a cookie in the local Cookie Jar (encrypting its value at rest).
#[tauri::command]
pub fn save_cookie(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
    cookie: CookieItem,
) -> Result<CookieItem, String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    upsert_cookie(&conn, &crypto.0, cookie)
}

/// Deletes a single cookie from the Cookie Jar by ID.
#[tauri::command]
pub fn delete_cookie(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    delete_cookie_in_db(&conn, &id)
}

/// Clears either all cookies (`domain = None`) or all cookies for a specific domain.
#[tauri::command]
pub fn clear_cookies(state: State<'_, DbState>, domain: Option<String>) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| format!("DB lock error: {e}"))?;
    clear_cookies_in_db(&conn, domain.as_deref())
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
