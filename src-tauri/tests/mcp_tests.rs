use rmcp::handler::server::wrapper::Parameters;
use rusqlite::params;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::{env, fs};
use tireqx_lib::crypto::SecretCipher;
use tireqx_lib::db::{db_file_name, init_db, next_id, open_db_read_only};
use tireqx_lib::mcp::{
    build_request, is_placeholder_only, parse_options, redact_json, redact_response_json,
    redact_response_text, redact_url, redact_value, CreateEnvironmentParams,
    EnsureCollectionParams, GetRequestParams, SaveRequestParams, TireqxMcp, APP_IDENTIFIER,
};

/// Returns a unique temporary directory path for one test.
fn temp_dir(topic: &str) -> PathBuf {
    env::temp_dir().join(format!("tireqx-mcp-{topic}-{}", next_id("t")))
}

/// Seeds a database whose every literal secret contains the marker `s3cret`.
fn seed(dir: &Path) {
    let conn = init_db(dir).unwrap();
    let cipher = SecretCipher::load_or_create(dir).unwrap();
    let row = |key: &str, value: &str| json!({ "id": key, "enabled": true, "key": key, "value": value, "description": "s3cret-note" });

    conn.execute("INSERT INTO collections (id, name, created_at) VALUES ('c1', 'Users', 1)", [])
        .unwrap();
    let bodies = [
        ("r-json", "json", r#"{"password":"s3cret-body","pin":12345,"user":"{{user}}"}"#),
        ("r-raw", "raw", "s3cret-raw"),
        ("r-form", "form-data", ""),
        ("r-url", "x-www-form-urlencoded", ""),
        ("r-bin", "binary", ""),
        ("r-bad", "json", r#"{"id": {{id}}, "k": "s3cret-invalid"}"#),
    ];
    let config = json!({
        "formData": [
            { "id": "1", "enabled": true, "key": "note", "fieldType": "text", "value": "s3cret-form" },
            { "id": "2", "enabled": true, "key": "doc", "fieldType": "file", "fileName": "a.pdf", "fileSize": 3, "fileBase64": "s3cret-file" }
        ],
        "urlEncoded": [row("code", "s3cret-urlenc")],
        "binaryFile": { "fileName": "b.bin", "fileSize": 4, "fileBase64": "s3cret-bin" }
    });
    let auth = json!({ "authType": "bearer", "token": "s3cret-token" });
    for (id, body_type, body) in bodies {
        conn.execute(
            "INSERT INTO requests (id, collection_id, name, method, url, params_json, headers_json, body_type, body_content, body_config_json, auth_json, pre_request_script, updated_at)
             VALUES (?1, 'c1', ?1, 'POST', ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'pm.x(\"s3cret-script\")', 1)",
            params![
                id,
                "https://me:s3cret-pw@api.test/users?key=s3cret-query&page={{page}}",
                json!([row("key", "s3cret-param")]).to_string(),
                json!([row("X-Custom", "s3cret-header"), row("Accept", "application/json"), row("Authorization", "Bearer {{token}}")]).to_string(),
                body_type,
                body,
                config.to_string(),
                cipher.encrypt(&auth.to_string()).unwrap(),
            ],
        )
        .unwrap();
    }
    conn.execute(
        "INSERT INTO environments (id, name, variables_json, is_active, updated_at) VALUES ('e1', 'Prod', ?1, 1, 1)",
        params![cipher.encrypt(&json!([row("token", "s3cret-env")]).to_string()).unwrap()],
    )
    .unwrap();
}

/// Calls `get_request` and parses its JSON output.
fn get_request(server: &TireqxMcp, id: &str) -> Result<Value, String> {
    let params = Parameters(GetRequestParams { id: id.into() });
    server
        .get_request(params)
        .map(|text| serde_json::from_str(&text).unwrap())
}

/// Ensures only pure `{{variable}}` values, optionally with an auth scheme, count as placeholders.
#[test]
fn placeholder_detection_rejects_mixed_literals() {
    for ok in ["{{token}}", " {{ a.b-c }} ", "Bearer {{token}}", "{{a}}{{b}}"] {
        assert!(is_placeholder_only(ok), "{ok}");
    }
    for bad in ["", "Bearer ", "abc", "{{token}}abc", "{{}}", "{{open", "{{a b}}", "Bearer abc"] {
        assert!(!is_placeholder_only(bad), "{bad}");
    }
    assert_eq!(redact_value(""), "");
    assert_eq!(redact_value("abc"), "[REDACTED]");
}

/// Ensures URL credentials, query values, and fragments are hidden while the route stays readable.
#[test]
fn redact_url_hides_credentials_query_and_fragment() {
    let cases = [
        ("https://api.test/users", "https://api.test/users"),
        ("{{base}}/users?id={{id}}", "{{base}}/users?id={{id}}"),
        ("https://u:p@api.test/a", "https://[REDACTED]@api.test/a"),
        ("u:p@api.test", "[REDACTED]@api.test"),
        ("https://api.test/@me", "https://api.test/@me"),
        ("api.test?k=v&flag&e=", "api.test?k=[REDACTED]&[REDACTED]&e="),
        ("https://api.test/#tok", "https://api.test/#[REDACTED]"),
    ];
    for (input, expected) in cases {
        assert_eq!(redact_url(input), expected);
    }
}

/// Ensures JSON bodies keep their structure but lose nested string and number literals.
#[test]
fn redact_json_keeps_structure_only() {
    let input = json!({ "a": ["x", 1, true, null], "b": { "c": "{{v}}" } });
    let expected = json!({ "a": ["[REDACTED]", "[REDACTED]", true, null], "b": { "c": "{{v}}" } });
    assert_eq!(redact_json(&input), expected);
}

/// Ensures responses stay readable while credentials and JWTs are hidden.
#[test]
fn redact_response_json_hides_only_credentials() {
    let input = json!({
        "id": 7, "name": "Budi", "accessToken": "abc", "api-key": "k", "expires": 3600,
        "session": { "cookies": ["c"] }, "note": "eyJh.eyJi.sig", "password": null
    });
    let expected = json!({
        "id": 7, "name": "Budi", "accessToken": "[REDACTED]", "api-key": "[REDACTED]", "expires": 3600,
        "session": { "cookies": ["[REDACTED]"] }, "note": "[REDACTED]", "password": null
    });
    assert_eq!(redact_response_json(&input, false), expected);
}

/// Ensures JWTs and literal Bearer tokens inside non-JSON text responses are redacted while placeholders stay readable.
#[test]
fn redact_response_text_hides_jwts_and_literal_bearer_tokens() {
    let raw = "<html>Auth: Bearer secret_abc_123, JWT: eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyIjoiMSJ9.sig_xyz, ok: Bearer {{token}}</html>";
    let redacted = redact_response_text(raw);
    assert!(!redacted.contains("secret_abc_123"), "{redacted}");
    assert!(!redacted.contains("eyJhbGci"), "{redacted}");
    assert!(redacted.contains("Bearer [REDACTED]"), "{redacted}");
    assert!(redacted.contains("JWT: [REDACTED]"), "{redacted}");
    assert!(redacted.contains("Bearer {{token}}"), "{redacted}");
}

/// Ensures no tool leaks a stored secret while names, structure, and placeholders remain available.
#[test]
fn tools_never_expose_secrets() {
    let dir = temp_dir("secrets");
    seed(&dir);
    let server = TireqxMcp::new(dir.clone(), true);

    let collections = server.list_collections().unwrap();
    let environments = server.list_environments().unwrap();
    let mut outputs = vec![collections.clone(), environments.clone()];
    for id in ["r-json", "r-raw", "r-form", "r-url", "r-bin", "r-bad"] {
        outputs.push(get_request(&server, id).unwrap().to_string());
    }
    for output in &outputs {
        assert!(!output.contains("s3cret"), "secret leaked: {output}");
        assert!(!output.contains("12345"), "number leaked: {output}");
    }

    let collections: Value = serde_json::from_str(&collections).unwrap();
    assert_eq!(collections[0]["requests"].as_array().unwrap().len(), 6);
    let environments: Value = serde_json::from_str(&environments).unwrap();
    assert_eq!(environments[0]["isActive"], true);
    assert_eq!(environments[0]["variables"][0]["key"], "token");

    let req = get_request(&server, "r-json").unwrap();
    assert_eq!(req["body"]["content"]["user"], "{{user}}");
    assert_eq!(req["headers"][1]["value"], "application/json");
    assert_eq!(req["headers"][2]["value"], "Bearer {{token}}");
    assert_eq!(req["auth"], json!({ "type": "bearer", "token": "[REDACTED]" }));
    assert_eq!(req["hasPreRequestScript"], true);
    assert!(get_request(&server, "nope").unwrap_err().contains("not found"));

    let _ = fs::remove_dir_all(&dir);
}

/// Ensures the read-only connection rejects writes and read tools leave the database file unchanged.
#[test]
fn database_is_opened_read_only() {
    let dir = temp_dir("readonly");
    seed(&dir);
    let before = fs::read(dir.join(db_file_name())).unwrap();

    let server = TireqxMcp::new(dir.clone(), true);
    server.list_collections().unwrap();
    server.list_environments().unwrap();
    let conn = open_db_read_only(&dir).unwrap();
    assert!(conn.execute("DELETE FROM collections", []).is_err());
    drop(conn);

    assert_eq!(fs::read(dir.join(db_file_name())).unwrap(), before);
    let _ = fs::remove_dir_all(&dir);
}

/// Calls `create_environment` with JSON arguments, as an MCP client would.
fn create_environment(server: &TireqxMcp, args: Value) -> Result<Value, String> {
    let params: CreateEnvironmentParams = serde_json::from_value(args).unwrap();
    server
        .create_environment(Parameters(params))
        .map(|text| serde_json::from_str(&text).unwrap())
}

/// Ensures a new environment is stored encrypted and inactive, without exposing its values.
#[test]
fn create_environment_adds_inactive_encrypted_environment() {
    let dir = temp_dir("create");
    seed(&dir);
    let server = TireqxMcp::new(dir.clone(), true);

    let created = create_environment(
        &server,
        json!({ "name": " Local ", "variables": [{ "key": "baseUrl", "value": "s3cret-new" }, { "key": "token" }] }),
    )
    .unwrap();
    assert_eq!(created["name"], "Local");
    assert!(
        created["id"].as_str().unwrap().starts_with("env-mcp"),
        "expected process-isolated env id, got {}",
        created["id"]
    );
    assert_eq!(created["isActive"], false);
    assert_eq!(created["variables"][0]["hasValue"], true);
    assert_eq!(created["variables"][1]["hasValue"], false);
    assert!(!created.to_string().contains("s3cret"));

    let conn = open_db_read_only(&dir).unwrap();
    let raw: String = conn
        .query_row("SELECT variables_json FROM environments WHERE name = 'Local'", [], |r| r.get(0))
        .unwrap();
    assert!(SecretCipher::is_encrypted(&raw));
    let plain = SecretCipher::load_existing(&dir).unwrap().decrypt_if_needed(&raw).unwrap();
    assert!(plain.contains("s3cret-new"));

    let listed: Value = serde_json::from_str(&server.list_environments().unwrap()).unwrap();
    assert_eq!(listed.as_array().unwrap().len(), 2);
    assert_eq!(listed[0]["name"], "Prod");
    assert_eq!(listed[0]["isActive"], true);
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures invalid input is rejected without storing anything or creating a database.
#[test]
fn create_environment_rejects_invalid_input() {
    let dir = temp_dir("create-invalid");
    let server = TireqxMcp::new(dir.clone(), true);
    assert!(create_environment(&server, json!({ "name": "Local" })).is_err());
    assert!(!dir.exists());

    seed(&dir);
    let cases = [
        (json!({ "name": "  " }), "cannot be empty"),
        (json!({ "name": "prod" }), "already exists"),
        (json!({ "name": "A", "variables": [{ "key": "a b", "value": "s3cret" }] }), "Invalid variable name"),
        (json!({ "name": "A", "variables": [{ "key": "" }] }), "Invalid variable name"),
        (json!({ "name": "A", "variables": [{ "key": "x" }, { "key": "x" }] }), "more than once"),
    ];
    for (args, expected) in cases {
        let error = create_environment(&server, args).unwrap_err();
        assert!(error.contains(expected) && !error.contains("s3cret"), "{error}");
    }
    let listed: Value = serde_json::from_str(&server.list_environments().unwrap()).unwrap();
    assert_eq!(listed.as_array().unwrap().len(), 1);
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures a missing database or key gives an error and never creates either file.
#[test]
fn missing_database_or_key_is_an_error() {
    let dir = temp_dir("missing");
    let server = TireqxMcp::new(dir.clone(), true);
    assert!(server.list_collections().unwrap_err().contains("Open the TireqX app"));
    assert!(!dir.exists());

    drop(init_db(&dir).unwrap());
    assert!(server.list_collections().unwrap_err().contains("encryption key"));
    assert!(!dir.join(".tireqx.key").exists());
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures a key that does not match the stored data is reported instead of returning empty auth.
#[test]
fn mismatched_key_is_an_error() {
    let dir = temp_dir("key");
    seed(&dir);
    fs::remove_file(dir.join(".tireqx.key")).unwrap();
    SecretCipher::load_or_create(&dir).unwrap();

    let server = TireqxMcp::new(dir.clone(), true);
    assert!(server.list_collections().unwrap_err().contains("decrypt"));
    let _ = fs::remove_dir_all(&dir);
}

/// Calls `ensure_collection` with JSON arguments and parses its JSON output.
fn ensure(server: &TireqxMcp, args: Value) -> Result<Value, String> {
    let params: EnsureCollectionParams = serde_json::from_value(args).unwrap();
    server
        .ensure_collection(Parameters(params))
        .map(|text| serde_json::from_str(&text).unwrap())
}

/// Builds `save_request` input from JSON, as an MCP client would send it.
fn save_input(extra: Value) -> SaveRequestParams {
    let mut input = json!({ "collectionId": "c1", "name": "Login", "method": "POST", "url": "{{base}}/login" });
    input.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
    serde_json::from_value(input).unwrap()
}

/// Ensures an existing collection is only used or duplicated after an explicit choice.
#[test]
fn ensure_collection_asks_before_using_an_existing_one() {
    let dir = temp_dir("ensure");
    seed(&dir);
    let server = TireqxMcp::new(dir.clone(), true);
    let count = || {
        let listed: Value = serde_json::from_str(&server.list_collections().unwrap()).unwrap();
        listed.as_array().unwrap().len()
    };

    let created = ensure(&server, json!({ "name": " Toko-Online " })).unwrap();
    assert_eq!((&created["status"], &created["name"]), (&json!("created"), &json!("Toko-Online")));

    let ask = ensure(&server, json!({ "name": "users" })).unwrap();
    assert_eq!(ask["status"], "confirmation_required");
    assert_eq!(ask["existingCollection"], json!({ "name": "Users", "requestCount": 6 }));
    assert_eq!(count(), 2);

    let used = ensure(&server, json!({ "name": "users", "ifExists": "useExisting" })).unwrap();
    assert_eq!((&used["status"], &used["id"]), (&json!("existing"), &json!("c1")));
    assert_eq!(count(), 2);

    let second = ensure(&server, json!({ "name": "Users", "ifExists": "createNew" })).unwrap();
    assert_eq!((&second["status"], &second["name"]), (&json!("created"), &json!("Users (2)")));
    let third = ensure(&server, json!({ "name": "Users", "ifExists": "createNew" })).unwrap();
    assert_eq!(third["name"], "Users (3)");
    assert!(ensure(&server, json!({ "name": "  " })).is_err());

    let _ = fs::remove_dir_all(&dir);
}

/// Ensures requests are appended with all their parts and existing requests are never overwritten.
#[test]
fn save_request_appends_without_overwriting() {
    let dir = temp_dir("save");
    seed(&dir);
    let server = TireqxMcp::new(dir.clone(), true);
    let input = || {
        save_input(json!({
            "params": [{ "key": "page", "value": "1" }],
            "headers": [{ "key": "Accept", "value": "application/json" }],
            "body": { "type": "json", "content": "{\"user\":\"{{user}}\"}" },
            "auth": { "type": "api-key", "name": "X-Key", "value": "{{key}}", "in": "query" }
        }))
    };

    let saved: Value =
        serde_json::from_str(&server.save_request(Parameters(input())).unwrap()).unwrap();
    let stored = get_request(&server, saved["id"].as_str().unwrap()).unwrap();
    assert_eq!(stored, saved);
    assert_eq!(stored["method"], "POST");
    assert_eq!(stored["params"][0]["key"], "page");
    assert_eq!(stored["body"]["content"]["user"], "{{user}}");
    assert_eq!(
        stored["auth"],
        json!({ "type": "api-key", "name": "X-Key", "in": "query", "value": "{{key}}" })
    );

    let error = server.save_request(Parameters(input())).unwrap_err();
    assert!(error.contains("already exists"), "{error}");
    let mut missing = input();
    missing.collection_id = "nope".into();
    assert!(server.save_request(Parameters(missing)).unwrap_err().contains("not found"));

    let conn = open_db_read_only(&dir).unwrap();
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM requests", [], |r| r.get(0)).unwrap();
    assert_eq!(count, 7);
    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures literal credentials and ambiguous input are rejected while placeholders are accepted.
#[test]
fn build_request_rejects_literal_credentials() {
    let rejected = [
        json!({ "auth": { "type": "bearer", "token": "abc" } }),
        json!({ "auth": { "type": "basic", "username": "me", "password": "abc" } }),
        json!({ "auth": { "type": "api-key", "name": "k", "value": "abc", "in": "header" } }),
        json!({ "headers": [{ "key": "authorization", "value": "Bearer abc" }] }),
        json!({ "url": "https://me:pw@api.test" }),
        json!({ "url": "{{base}}?a=1", "params": [{ "key": "b", "value": "2" }] }),
        json!({ "headers": [{ "key": " ", "value": "x" }] }),
        json!({ "name": " " }),
        json!({ "url": "" }),
    ];
    for extra in rejected {
        assert!(build_request(save_input(extra.clone())).is_err(), "accepted {extra}");
    }
    let accepted = [
        json!({ "auth": { "type": "bearer", "token": "{{token}}" } }),
        json!({ "headers": [{ "key": "Authorization", "value": "Bearer {{token}}" }] }),
        json!({ "body": { "type": "form-data", "fields": [{ "key": "a", "value": "b" }] } }),
        json!({ "body": { "type": "x-www-form-urlencoded", "fields": [{ "key": "a", "value": "b" }] } }),
    ];
    for extra in accepted {
        build_request(save_input(extra)).unwrap();
    }
}

/// Ensures `--no-write` refuses every write and unknown options are errors instead of being ignored.
#[test]
fn no_write_blocks_changes() {
    let args = |list: &[&str]| {
        parse_options(list.iter().map(|s| s.to_string())).map(|o| (o.allow_write, o.bridge_port))
    };
    assert_eq!(args(&[]), Ok((true, None)));
    assert_eq!(args(&["--no-write"]), Ok((false, None)));
    assert_eq!(args(&["--bridge", "9878", "--no-write"]), Ok((false, Some(9878))));
    for bad in [&["--no-wirte"][..], &["--bridge"], &["--bridge", "0"], &["--bridge", "x"]] {
        assert!(args(bad).is_err(), "{bad:?}");
    }

    let dir = temp_dir("nowrite");
    seed(&dir);
    let server = TireqxMcp::new(dir.clone(), false);
    assert!(ensure(&server, json!({ "name": "New" })).unwrap_err().contains("--no-write"));
    assert!(create_environment(&server, json!({ "name": "New" })).is_err());
    assert!(server.save_request(Parameters(save_input(json!({})))).is_err());
    assert!(server.list_collections().is_ok());
    let _ = fs::remove_dir_all(&dir);
}

/// Ensures the MCP data directory stays in sync with the Tauri bundle identifier.
#[test]
fn identifier_matches_tauri_config() {
    let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    assert_eq!(config["identifier"], APP_IDENTIFIER);
}

/// Ensures `tireqx mcp` speaks clean JSON-RPC over stdio and exits when the client disconnects.
#[cfg(unix)]
#[test]
fn stdio_server_answers_protocol_requests() {
    use std::io::{BufRead, BufReader, Write};
    use std::process::{Command, Stdio};

    let home = temp_dir("stdio");
    let data_home = if cfg!(target_os = "macos") {
        home.join("Library/Application Support")
    } else {
        home.join("xdg")
    };
    seed(&data_home.join(APP_IDENTIFIER));

    let mut child = Command::new(env!("CARGO_BIN_EXE_tireqx"))
        .arg("mcp")
        .env("HOME", &home)
        .env("XDG_DATA_HOME", home.join("xdg"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut stdin = child.stdin.take().unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    let mut call = |message: Value| -> Value {
        writeln!(stdin, "{message}").unwrap();
        if message.get("id").is_none() {
            return Value::Null;
        }
        serde_json::from_str(&lines.next().unwrap().unwrap()).unwrap()
    };

    let init = call(json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
        "protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": { "name": "test", "version": "1" } } }));
    assert_eq!(init["result"]["serverInfo"]["name"], "tireqx");
    call(json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }));

    let list = call(json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/list" }));
    let mut names: Vec<&str> = list["result"]["tools"]
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t["name"].as_str().unwrap())
        .collect();
    names.sort_unstable();
    assert_eq!(
        names,
        ["create_environment", "ensure_collection", "get_request", "list_collections", "list_environments", "save_request"]
    );
    assert!(init["result"]["instructions"].as_str().unwrap().contains("root folder"));

    let result = call(json!({ "jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {
        "name": "get_request", "arguments": { "id": "r-json" } } }));
    let text = result["result"]["content"][0]["text"].as_str().unwrap();
    assert!(text.contains("r-json") && !text.contains("s3cret"));

    let result = call(json!({ "jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {
        "name": "save_request", "arguments": {
            "collectionId": "c1", "name": "Login", "method": "POST", "url": "{{base}}/login",
            "body": { "type": "raw", "content": "x", "contentType": "text/plain" } } } }));
    assert_ne!(result["result"]["isError"], true, "{result}");

    drop(stdin);
    assert!(child.wait().unwrap().success());
    let _ = fs::remove_dir_all(&home);
}
