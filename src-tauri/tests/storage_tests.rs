use std::path::PathBuf;
use std::{env, fs};
use tireqx_lib::commands::storage::{
    delete_collection_in_db, delete_environment_in_db, delete_folder_in_db, delete_request_in_db,
    insert_collection, insert_folder, load_collections, load_environments, load_global_variables,
    rename_collection_in_db, rename_folder_in_db, rename_request_in_db,
    set_active_environment_in_db, store_environment, store_global_variables, store_request,
};
use tireqx_lib::crypto::SecretCipher;
use tireqx_lib::db::{init_db, next_id};
use tireqx_lib::models::{AuthConfig, EnvironmentItem, EnvironmentVar, RequestItem, RequestSettings};

/// Returns a unique temporary directory path for one storage integration test.
fn temp_dir(topic: &str) -> PathBuf {
    env::temp_dir().join(format!("tireqx-storage-{topic}-{}", next_id("t")))
}

/// Verifies full collection and request CRUD lifecycle, including AES-256-GCM encryption of `auth_json` and cascade deletes.
#[test]
fn storage_collection_and_request_crud_encrypts_auth_and_cascades() {
    let dir = temp_dir("col-req-crud");
    let conn = init_db(&dir).unwrap();
    let cipher = SecretCipher::load_or_create(&dir).unwrap();

    // Create and rename collection
    assert!(insert_collection(&conn, "   ").is_err());
    let col = insert_collection(&conn, "  Core API  ").unwrap();
    assert_eq!(col.name, "Core API");

    rename_collection_in_db(&conn, &col.id, "Payments API").unwrap();
    assert!(rename_collection_in_db(&conn, "missing-col", "X").is_err());
    assert!(rename_collection_in_db(&conn, &col.id, "  ").is_err());

    // Store request with bearer token secret and per-request settings
    let req = RequestItem {
        id: String::new(),
        collection_id: col.id.clone(),
        folder_id: None,
        name: "Charge Card".into(),
        method: "POST".into(),
        url: "https://api.payments.test/v1/charges".into(),
        params: vec![],
        headers: vec![],
        body_type: "json".into(),
        body_content: r#"{"amount":1000}"#.into(),
        raw_content_type: "text/plain".into(),
        form_data: vec![],
        url_encoded: vec![],
        binary_file: None,
        auth: AuthConfig {
            auth_type: "bearer".into(),
            token: "sk_live_super_secret_999".into(),
            ..Default::default()
        },
        pre_request_script: "tq.env.set('a', '1');".into(),
        test_script: "tq.test('ok', () => {});".into(),
        settings: RequestSettings {
            timeout_ms: Some(15000),
            verify_ssl: Some(false),
            ..Default::default()
        },
        sort_order: 0,
        updated_at: 0,
    };

    let saved = store_request(&conn, &cipher, req).unwrap();
    assert!(saved.id.starts_with("req-"));

    // Confirm auth_json is encrypted at rest in SQLite and never stored as plaintext
    let raw_auth: String = conn
        .query_row("SELECT auth_json FROM requests WHERE id = ?1", [&saved.id], |r| r.get(0))
        .unwrap();
    assert!(SecretCipher::is_encrypted(&raw_auth));
    assert!(!raw_auth.contains("sk_live_super_secret_999"));

    // Confirm load_collections decrypts auth_json and preserves scripts & settings
    let loaded = load_collections(&conn, &cipher).unwrap();
    assert_eq!(loaded.len(), 1);
    assert_eq!(loaded[0].name, "Payments API");
    assert_eq!(loaded[0].requests.len(), 1);
    assert_eq!(loaded[0].requests[0].auth.token, "sk_live_super_secret_999");
    assert_eq!(loaded[0].requests[0].settings.timeout_ms, Some(15000));
    assert_eq!(loaded[0].requests[0].settings.verify_ssl, Some(false));

    // Rename request
    rename_request_in_db(&conn, &saved.id, "Create Charge").unwrap();
    assert!(rename_request_in_db(&conn, "nope", "X").is_err());
    let after_rename = load_collections(&conn, &cipher).unwrap();
    assert_eq!(after_rename[0].requests[0].name, "Create Charge");

    // Delete collection cascades to its requests
    delete_collection_in_db(&conn, &col.id).unwrap();
    let req_count: i64 = conn.query_row("SELECT COUNT(*) FROM requests", [], |r| r.get(0)).unwrap();
    assert_eq!(req_count, 0);

    // Direct request deletion also works
    let col2 = insert_collection(&conn, "Temp").unwrap();
    let saved2 = store_request(
        &conn,
        &cipher,
        RequestItem {
            id: String::new(),
            collection_id: col2.id.clone(),
            folder_id: None,
            name: "Ping".into(),
            method: "GET".into(),
            url: "https://api.test/ping".into(),
            params: vec![],
            headers: vec![],
            body_type: "none".into(),
            body_content: String::new(),
            raw_content_type: "text/plain".into(),
            form_data: vec![],
            url_encoded: vec![],
            binary_file: None,
            auth: AuthConfig::default(),
            pre_request_script: String::new(),
            test_script: String::new(),
            settings: RequestSettings::default(),
            sort_order: 0,
            updated_at: 0,
        },
    )
    .unwrap();
    delete_request_in_db(&conn, &saved2.id).unwrap();
    assert!(load_collections(&conn, &cipher).unwrap()[0].requests.is_empty());

    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}

/// Verifies environment CRUD, active environment switching, and AES-256-GCM encryption of `variables_json`.
#[test]
fn storage_environment_crud_encrypts_variables_and_switches_active() {
    let dir = temp_dir("env-crud");
    let conn = init_db(&dir).unwrap();
    let cipher = SecretCipher::load_or_create(&dir).unwrap();

    let dev = store_environment(
        &conn,
        &cipher,
        EnvironmentItem {
            id: String::new(),
            name: "Development".into(),
            variables: vec![EnvironmentVar {
                id: "v1".into(),
                enabled: true,
                key: "api_key".into(),
                value: "dev_secret_token_123".into(),
                secret: true,
            }],
            is_active: true,
            updated_at: 0,
        },
    )
    .unwrap();

    let prod = store_environment(
        &conn,
        &cipher,
        EnvironmentItem {
            id: String::new(),
            name: "Production".into(),
            variables: vec![EnvironmentVar {
                id: "v2".into(),
                enabled: true,
                key: "api_key".into(),
                value: "prod_secret_token_789".into(),
                secret: false,
            }],
            is_active: false,
            updated_at: 0,
        },
    )
    .unwrap();

    // Confirm variables_json is encrypted at rest
    let raw_vars: String = conn
        .query_row("SELECT variables_json FROM environments WHERE id = ?1", [&dev.id], |r| r.get(0))
        .unwrap();
    assert!(SecretCipher::is_encrypted(&raw_vars));
    assert!(!raw_vars.contains("dev_secret_token_123"));

    // Confirm decrypted roundtrip
    let envs = load_environments(&conn, &cipher).unwrap();
    assert_eq!(envs.len(), 2);
    assert_eq!(envs[0].variables[0].value, "dev_secret_token_123");
    assert!(envs[0].variables[0].secret);
    assert!(!envs[1].variables[0].secret);
    assert!(envs[0].is_active);
    assert!(!envs[1].is_active);

    // Switch active environment to Production, then clear active selection
    set_active_environment_in_db(&conn, Some(&prod.id)).unwrap();
    let switched = load_environments(&conn, &cipher).unwrap();
    assert!(!switched[0].is_active);
    assert!(switched[1].is_active);

    set_active_environment_in_db(&conn, None).unwrap();
    let cleared = load_environments(&conn, &cipher).unwrap();
    assert!(cleared.iter().all(|e| !e.is_active));

    // Delete Production environment
    delete_environment_in_db(&conn, &prod.id).unwrap();
    let remaining = load_environments(&conn, &cipher).unwrap();
    assert_eq!(remaining.len(), 1);
    assert_eq!(remaining[0].id, dev.id);

    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}

/// Verifies multi-level nested folder CRUD, cross-collection parent rejection, and cascade deletion.
#[test]
fn storage_nested_folders_crud_and_cascade_delete() {
    let dir = temp_dir("nested-folders");
    let conn = init_db(&dir).unwrap();
    let cipher = SecretCipher::load_or_create(&dir).unwrap();

    let col_a = insert_collection(&conn, "Platform API").unwrap();
    let col_b = insert_collection(&conn, "Other API").unwrap();

    assert!(insert_folder(&conn, &col_a.id, None, "  ").is_err());
    let auth_fld = insert_folder(&conn, &col_a.id, None, "Auth").unwrap();
    let oauth_fld = insert_folder(&conn, &col_a.id, Some(&auth_fld.id), "OAuth").unwrap();
    assert_eq!(oauth_fld.parent_id.as_deref(), Some(auth_fld.id.as_str()));

    // Parent folder from another collection must be rejected
    assert!(insert_folder(&conn, &col_b.id, Some(&auth_fld.id), "Bad").is_err());

    // Save request inside nested subfolder
    let saved_req = store_request(
        &conn,
        &cipher,
        RequestItem {
            id: String::new(),
            collection_id: col_a.id.clone(),
            folder_id: Some(oauth_fld.id.clone()),
            name: "Exchange Token".into(),
            method: "POST".into(),
            url: "https://api.test/oauth/token".into(),
            params: vec![],
            headers: vec![],
            body_type: "none".into(),
            body_content: String::new(),
            raw_content_type: "text/plain".into(),
            form_data: vec![],
            url_encoded: vec![],
            binary_file: None,
            auth: AuthConfig::default(),
            pre_request_script: String::new(),
            test_script: String::new(),
            settings: RequestSettings::default(),
            sort_order: 0,
            updated_at: 0,
        },
    )
    .unwrap();
    assert_eq!(saved_req.folder_id.as_deref(), Some(oauth_fld.id.as_str()));

    rename_folder_in_db(&conn, &oauth_fld.id, "OAuth2").unwrap();
    let loaded = load_collections(&conn, &cipher).unwrap();
    let platform = loaded.iter().find(|c| c.id == col_a.id).unwrap();
    assert_eq!(platform.folders.len(), 2);
    assert_eq!(platform.folders[1].name, "OAuth2");
    assert_eq!(platform.requests[0].folder_id.as_deref(), Some(oauth_fld.id.as_str()));

    // Deleting parent folder cascades to nested subfolder and its requests
    delete_folder_in_db(&conn, &auth_fld.id).unwrap();
    let after_delete = load_collections(&conn, &cipher).unwrap();
    let platform_after = after_delete.iter().find(|c| c.id == col_a.id).unwrap();
    assert!(platform_after.folders.is_empty());
    assert!(platform_after.requests.is_empty());

    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}

/// Verifies global variables storage encrypts secrets at rest and preserves the `secret` flag across reloads.
#[test]
fn storage_global_variables_encrypts_and_roundtrips() {
    let dir = temp_dir("global-vars");
    let conn = init_db(&dir).unwrap();
    let cipher = SecretCipher::load_or_create(&dir).unwrap();

    // Fresh database starts with an empty global variable list
    assert!(load_global_variables(&conn, &cipher).unwrap().is_empty());

    let saved = store_global_variables(
        &conn,
        &cipher,
        vec![
            EnvironmentVar {
                id: "g1".into(),
                enabled: true,
                key: "org".into(),
                value: "techismology".into(),
                secret: false,
            },
            EnvironmentVar {
                id: "g2".into(),
                enabled: true,
                key: "global_api_token".into(),
                value: "tok_global_super_secret".into(),
                secret: true,
            },
        ],
    )
    .unwrap();
    assert_eq!(saved.len(), 2);

    // Confirm ciphertext is stored in SQLite with no plaintext leak
    let raw: String = conn
        .query_row(
            "SELECT variables_json FROM global_variables WHERE id = 'global'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert!(SecretCipher::is_encrypted(&raw));
    assert!(!raw.contains("tok_global_super_secret"));
    assert!(!raw.contains("techismology"));

    let loaded = load_global_variables(&conn, &cipher).unwrap();
    assert_eq!(loaded.len(), 2);
    assert_eq!(loaded[0].key, "org");
    assert!(!loaded[0].secret);
    assert_eq!(loaded[1].key, "global_api_token");
    assert_eq!(loaded[1].value, "tok_global_super_secret");
    assert!(loaded[1].secret);

    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}
