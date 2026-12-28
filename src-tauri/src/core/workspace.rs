//! Core workspace persistence and domain logic over SQLite and AES-256-GCM.
//!
//! Zero UI or protocol dependencies: both the Tauri desktop commands (`commands/storage.rs`) and
//! external adapters (`adapter/`) call these functions as the single source of truth for
//! collections, nested folders, requests, environments, encryption, and atomic transactions.

use super::crypto::SecretCipher;
use super::db::{begin_immediate, next_id, now_ms};
use super::models::{
    default_raw_content_type, AuthConfig, BodyConfig, CollectionWithRequests, EnvironmentItem,
    EnvironmentVar, FolderItem, KeyValueRow, RequestItem, RequestSettings,
};
use rusqlite::{params, Connection};

/// Caller choice when creating a collection whose name is already taken.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum IfExists {
    /// Add requests to the existing collection.
    UseExisting,
    /// Create a separate collection with a numbered name.
    CreateNew,
}

/// Typed result of `ensure_collection`, separating actual writes from read-only outcomes.
#[derive(Debug, Clone)]
pub enum EnsureCollectionOutcome {
    /// A brand-new collection was inserted into SQLite.
    Created(CollectionWithRequests),
    /// An existing collection was selected without mutating SQLite.
    Existing(CollectionWithRequests),
    /// A matching collection exists and no `IfExists` choice was given; SQLite was untouched.
    ConfirmationRequired {
        /// Original display name of the matching collection.
        name: String,
        /// Number of saved requests currently inside the matching collection.
        request_count: usize,
    },
}

impl EnsureCollectionOutcome {
    /// Returns `true` only when the operation inserted a new collection into SQLite.
    pub fn did_mutate(&self) -> bool {
        matches!(self, Self::Created(_))
    }
}

/// Fails when stored data cannot be decrypted, since the shared loaders would otherwise fall back to empty values.
pub fn verify_key(conn: &Connection, cipher: &SecretCipher) -> Result<(), String> {
    let mut stmt = conn
        .prepare("SELECT auth_json FROM requests UNION ALL SELECT variables_json FROM environments")
        .map_err(|e| {
            format!("Failed to read TireqX data: {e}. Open the TireqX app once to update it.")
        })?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| format!("Failed to read TireqX data: {e}"))?;
    for raw in rows {
        cipher.decrypt_if_needed(&raw.map_err(|e| format!("Failed to read TireqX data: {e}"))?)?;
    }
    Ok(())
}

/// Returns `name`, or the first free `name (n)` when it is taken (case-insensitive).
pub fn unique_collection_name(name: &str, collections: &[CollectionWithRequests]) -> String {
    let taken = |candidate: &str| {
        collections
            .iter()
            .any(|col| col.name.trim().to_lowercase() == candidate.to_lowercase())
    };
    let base = name.trim();
    let mut candidate = base.to_string();
    let mut n = 2;
    while taken(&candidate) {
        candidate = format!("{base} ({n})");
        n += 1;
    }
    candidate
}

/// Loads all collections with their nested folders and requests from an open connection, decrypting stored auth.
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
                folders: Vec::new(),
                requests: Vec::new(),
            })
        })
        .map_err(|e| format!("Failed to query collections: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read collection rows: {e}"))?;

    let mut folder_stmt = conn
        .prepare(
            "SELECT id, collection_id, parent_id, name, sort_order, created_at
             FROM folders ORDER BY sort_order ASC, created_at ASC",
        )
        .map_err(|e| format!("Failed to prepare folders query: {e}"))?;

    let folders = folder_stmt
        .query_map([], |row| {
            Ok(FolderItem {
                id: row.get(0)?,
                collection_id: row.get(1)?,
                parent_id: row.get(2)?,
                name: row.get(3)?,
                sort_order: row.get(4)?,
                created_at: row.get(5)?,
            })
        })
        .map_err(|e| format!("Failed to query folders: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read folder rows: {e}"))?;

    let mut req_stmt = conn
        .prepare(
            "SELECT id, collection_id, folder_id, name, method, url, params_json, headers_json, body_type, body_content, body_config_json, auth_json, pre_request_script, test_script, settings_json, sort_order, updated_at
             FROM requests ORDER BY sort_order ASC, updated_at ASC",
        )
        .map_err(|e| format!("Failed to prepare requests query: {e}"))?;

    let requests = req_stmt
        .query_map([], |row| {
            let params_json: String = row.get(6)?;
            let headers_json: String = row.get(7)?;
            let body_config_json: String = row.get(10)?;
            let auth_json: String = row.get(11)?;
            let pre_request_script: String = row.get(12)?;
            let test_script: String = row.get(13)?;
            let settings_json: String = row.get(14)?;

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
                folder_id: row.get(2)?,
                name: row.get(3)?,
                method: row.get(4)?,
                url: row.get(5)?,
                params,
                headers,
                body_type: row.get(8)?,
                body_content: row.get(9)?,
                raw_content_type: body_config.raw_content_type,
                form_data: body_config.form_data,
                url_encoded: body_config.url_encoded,
                binary_file: body_config.binary_file,
                auth,
                pre_request_script,
                test_script,
                settings,
                sort_order: row.get(15)?,
                updated_at: row.get(16)?,
            })
        })
        .map_err(|e| format!("Failed to query requests: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read request rows: {e}"))?;

    let mut result = collections;
    for folder in folders {
        if let Some(col) = result.iter_mut().find(|c| c.id == folder.collection_id) {
            col.folders.push(folder);
        }
    }
    for req in requests {
        if let Some(col) = result.iter_mut().find(|c| c.id == req.collection_id) {
            col.requests.push(req);
        }
    }

    Ok(result)
}

/// Lists every collection and its nested folders and requests from `conn`, decrypting stored auth.
pub fn list_collections(
    conn: &Connection,
    cipher: &SecretCipher,
) -> Result<Vec<CollectionWithRequests>, String> {
    load_collections(conn, cipher)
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
        folders: Vec::new(),
        requests: Vec::new(),
    })
}

/// Renames a collection by ID directly on an open SQLite connection.
pub fn rename_collection_in_db(conn: &Connection, id: &str, name: &str) -> Result<(), String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Collection name cannot be empty".to_string());
    }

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

/// Deletes a collection by ID directly on an open SQLite connection (cascading to its folders and requests).
pub fn delete_collection_in_db(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM collections WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete collection: {e}"))?;
    Ok(())
}

/// Inserts a nested folder into SQLite and returns the created record.
pub fn insert_folder(
    conn: &Connection,
    collection_id: &str,
    parent_id: Option<&str>,
    name: &str,
) -> Result<FolderItem, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Folder name cannot be empty".to_string());
    }

    if let Some(pid) = parent_id {
        let parent_col: Option<String> = conn
            .query_row("SELECT collection_id FROM folders WHERE id = ?1", params![pid], |r| {
                r.get(0)
            })
            .ok();
        match parent_col {
            Some(col) if col == collection_id => {}
            Some(_) => {
                return Err("Parent folder belongs to a different collection".to_string());
            }
            None => return Err("Parent folder not found".to_string()),
        }
    }

    let id = next_id("fld");
    let ts = now_ms();
    let max_order: i64 = match parent_id {
        Some(pid) => conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) FROM folders WHERE collection_id = ?1 AND parent_id = ?2",
                params![collection_id, pid],
                |r| r.get(0),
            )
            .unwrap_or(-1),
        None => conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) FROM folders WHERE collection_id = ?1 AND parent_id IS NULL",
                params![collection_id],
                |r| r.get(0),
            )
            .unwrap_or(-1),
    };

    conn.execute(
        "INSERT INTO folders (id, collection_id, parent_id, name, sort_order, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, collection_id, parent_id, trimmed, max_order + 1, ts],
    )
    .map_err(|e| format!("Failed to insert folder: {e}"))?;

    Ok(FolderItem {
        id,
        collection_id: collection_id.to_string(),
        parent_id: parent_id.map(str::to_string),
        name: trimmed.to_string(),
        sort_order: max_order + 1,
        created_at: ts,
    })
}

/// Renames a folder by ID directly on an open SQLite connection.
pub fn rename_folder_in_db(conn: &Connection, id: &str, name: &str) -> Result<(), String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Folder name cannot be empty".to_string());
    }
    let updated = conn
        .execute("UPDATE folders SET name = ?1 WHERE id = ?2", params![trimmed, id])
        .map_err(|e| format!("Failed to rename folder: {e}"))?;
    if updated == 0 {
        return Err("Folder not found".to_string());
    }
    Ok(())
}

/// Deletes a folder by ID directly on an open SQLite connection (cascading to children).
pub fn delete_folder_in_db(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM folders WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete folder: {e}"))?;
    Ok(())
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
        "INSERT INTO requests (id, collection_id, folder_id, name, method, url, params_json, headers_json, body_type, body_content, body_config_json, auth_json, pre_request_script, test_script, settings_json, sort_order, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)
         ON CONFLICT(id) DO UPDATE SET
           collection_id = excluded.collection_id,
           folder_id = excluded.folder_id,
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
            request.folder_id,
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

/// Renames a saved request by ID directly on an open SQLite connection.
pub fn rename_request_in_db(conn: &Connection, id: &str, name: &str) -> Result<(), String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Request name cannot be empty".to_string());
    }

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

/// Deletes a saved request by ID directly on an open SQLite connection.
pub fn delete_request_in_db(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM requests WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete request: {e}"))?;
    Ok(())
}

/// Loads one saved request by `id`, returning a clear error if it does not exist.
pub fn find_request(
    conn: &Connection,
    cipher: &SecretCipher,
    id: &str,
) -> Result<RequestItem, String> {
    load_collections(conn, cipher)?
        .into_iter()
        .flat_map(|col| col.requests)
        .find(|req| req.id == id)
        .ok_or_else(|| format!("Request '{id}' not found. Use list_collections to see valid ids."))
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

/// Lists every environment from `conn`, decrypting stored variable arrays.
pub fn list_environments(
    conn: &Connection,
    cipher: &SecretCipher,
) -> Result<Vec<EnvironmentItem>, String> {
    load_environments(conn, cipher)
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

/// Sets or clears the active environment directly on an open SQLite connection.
pub fn set_active_environment_in_db(conn: &Connection, id: Option<&str>) -> Result<(), String> {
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

/// Deletes an environment by ID directly on an open SQLite connection.
pub fn delete_environment_in_db(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM environments WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete environment: {e}"))?;
    Ok(())
}

/// Loads all workspace global variables from SQLite, decrypting stored variable values.
pub fn load_global_variables(
    conn: &Connection,
    cipher: &SecretCipher,
) -> Result<Vec<EnvironmentVar>, String> {
    let raw: Option<String> = conn
        .query_row(
            "SELECT variables_json FROM global_variables WHERE id = 'global'",
            [],
            |row| row.get(0),
        )
        .ok();

    let Some(vars_json_raw) = raw else {
        return Ok(Vec::new());
    };

    let decrypted = cipher
        .decrypt_if_needed(&vars_json_raw)
        .unwrap_or_else(|_| "[]".to_string());
    let variables: Vec<EnvironmentVar> = serde_json::from_str(&decrypted).unwrap_or_default();
    Ok(variables)
}

/// Persists workspace global variables to SQLite with AES-256-GCM encryption at rest.
pub fn store_global_variables(
    conn: &Connection,
    cipher: &SecretCipher,
    variables: Vec<EnvironmentVar>,
) -> Result<Vec<EnvironmentVar>, String> {
    let vars_json_plain = serde_json::to_string(&variables)
        .map_err(|e| format!("Failed to serialize global variables: {e}"))?;
    let vars_json = cipher.encrypt(&vars_json_plain)?;
    let ts = now_ms();

    conn.execute(
        "INSERT INTO global_variables (id, variables_json, updated_at)
         VALUES ('global', ?1, ?2)
         ON CONFLICT(id) DO UPDATE SET
           variables_json = excluded.variables_json,
           updated_at = excluded.updated_at",
        params![vars_json, ts],
    )
    .map_err(|e| format!("Failed to save global variables: {e}"))?;

    Ok(variables)
}

/// Atomically creates a new inactive environment if no case-insensitive duplicate name exists.
///
/// Uses an `IMMEDIATE` transaction and a caller-supplied `id_prefix` (e.g. `env-ext<pid>`) so
/// concurrent processes can neither create duplicate names nor collide on upsert IDs.
pub fn create_environment_unique(
    conn: &Connection,
    cipher: &SecretCipher,
    name: &str,
    variables: Vec<EnvironmentVar>,
    id_prefix: &str,
) -> Result<EnvironmentItem, String> {
    let trimmed = name.trim().to_string();
    if trimmed.is_empty() {
        return Err("Environment name cannot be empty".to_string());
    }

    let tx = begin_immediate(conn)?;
    let existing = load_environments(&tx, cipher)?;
    if existing
        .iter()
        .any(|env| env.name.trim().to_lowercase() == trimmed.to_lowercase())
    {
        return Err(format!("Environment '{trimmed}' already exists."));
    }

    let env = EnvironmentItem {
        id: next_id(id_prefix),
        name: trimmed,
        variables,
        is_active: false,
        updated_at: 0,
    };
    let saved = store_environment(&tx, cipher, env)?;
    tx.commit()
        .map_err(|e| format!("Failed to save environment: {e}"))?;
    Ok(saved)
}

/// Atomically resolves or creates a collection according to `if_exists`.
///
/// Returns `ConfirmationRequired` without modifying SQLite when a matching collection exists
/// and `if_exists` is `None`.
pub fn ensure_collection(
    conn: &Connection,
    cipher: &SecretCipher,
    name: &str,
    if_exists: Option<IfExists>,
) -> Result<EnsureCollectionOutcome, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Collection name cannot be empty".to_string());
    }

    let tx = begin_immediate(conn)?;
    let collections = load_collections(&tx, cipher)?;
    let wanted = trimmed.to_lowercase();
    let existing = collections
        .iter()
        .find(|col| col.name.trim().to_lowercase() == wanted);

    match (existing, if_exists) {
        (Some(col), None) => {
            return Ok(EnsureCollectionOutcome::ConfirmationRequired {
                name: col.name.clone(),
                request_count: col.requests.len(),
            });
        }
        (Some(col), Some(IfExists::UseExisting)) => {
            return Ok(EnsureCollectionOutcome::Existing(col.clone()));
        }
        _ => {}
    }

    let col = insert_collection(&tx, &unique_collection_name(trimmed, &collections))?;
    tx.commit()
        .map_err(|e| format!("Failed to save collection: {e}"))?;
    Ok(EnsureCollectionOutcome::Created(col))
}

/// Atomically appends a brand-new request to an existing collection, rejecting duplicate `(name, method, url)`.
pub fn append_request(
    conn: &Connection,
    cipher: &SecretCipher,
    mut request: RequestItem,
) -> Result<RequestItem, String> {
    let tx = begin_immediate(conn)?;
    let collections = load_collections(&tx, cipher)?;
    let collection = collections
        .iter()
        .find(|col| col.id == request.collection_id)
        .ok_or_else(|| {
            format!(
                "Collection '{}' not found. Call ensure_collection first.",
                request.collection_id
            )
        })?;

    if let Some(existing) = collection.requests.iter().find(|r| {
        r.name == request.name && r.method == request.method && r.url == request.url
    }) {
        return Err(format!(
            "Request already exists with id '{}'. Existing requests cannot be changed from here; use another name or edit it in TireqX.",
            existing.id
        ));
    }

    request.sort_order = collection
        .requests
        .iter()
        .map(|r| r.sort_order + 1)
        .max()
        .unwrap_or(0);

    let saved = store_request(&tx, cipher, request)?;
    tx.commit()
        .map_err(|e| format!("Failed to save request: {e}"))?;
    Ok(saved)
}
