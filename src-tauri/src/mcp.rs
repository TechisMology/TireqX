//! MCP protocol layer (`tireqx mcp [--no-write] [--bridge <port>]`) exposing saved collections and environments over stdio.
//!
//! Layered architecture:
//! `MCP Layer (this module)` -> `Adapter Layer (adapter/)` -> `TireqX Core (core/)`.
//!
//! This module only handles the MCP protocol, schema validation, append-only guardrails, and output
//! redaction. All SQLite persistence, encryption, transactions, and desktop window dispatch live in
//! `core` and `adapter`.
//!
//! Stdout carries the MCP protocol, so nothing in this module may print to it.
//! Values are hidden unless known to be harmless, because agents forward tool output to a model.

use crate::adapter::{BridgeAdapter, DirectAdapter, TireqxAdapter};
use crate::commands::http::is_sensitive_header;
use crate::control::parse_port;
use crate::db::next_id;
use crate::models::{
    AuthConfig, CollectionWithRequests, EnvironmentItem, EnvironmentVar, FormDataRow, KeyValueRow,
    RequestItem,
};
use rmcp::handler::server::router::tool::ToolRouter;
use rmcp::handler::server::tool::ToolCallContext;
use rmcp::handler::server::wrapper::Parameters;
use rmcp::model::{
    CallToolRequestParams, CallToolResponse, CallToolResult, ContentBlock, Implementation,
    ServerCapabilities, ServerConfig,
};
use rmcp::schemars::JsonSchema;
use rmcp::service::RequestContext;
use rmcp::{tool, tool_handler, tool_router, ErrorData, RoleServer, ServerHandler, ServiceExt};
use serde::de::DeserializeOwned;
use serde::Deserialize;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Arc;

pub use crate::adapter::{AppEvent, AppWindow, SendOutcome, TestOutcome};
pub use crate::core::{unique_collection_name, EnsureCollectionOutcome, IfExists};

/// Must match `identifier` in `tauri.conf.json`, which names the app data directory.
pub const APP_IDENTIFIER: &str = "com.fikri.tireqx";

const REDACTED: &str = "[REDACTED]";

/// Tools removed by `--no-write`.
const WRITE_TOOLS: [&str; 3] = ["create_environment", "ensure_collection", "save_request"];

/// Tools that only work on a running app, so they are offered with `--bridge` only.
const OPEN_REQUEST_TOOL: &str = "open_request";
const SEND_REQUEST_TOOL: &str = "send_request";

/// Longest response body returned to the agent; the app shows it in full.
const MAX_BODY_CHARS: usize = 20_000;

const BRIDGE_INSTRUCTIONS: &str = "Tools act in the running TireqX window, which the user can see. \
After saving a request, call open_request with its id to show it.";

const SEND_INSTRUCTIONS: &str = "When the user asks you to check, test or debug an endpoint, work like a \
developer: find the saved request (save it first if it is missing), call send_request, and base your \
answer on the real response instead of guessing. Then explain what was sent, the status and time, what \
the body and test results mean, the likely cause if something is wrong, and the next step. GET, HEAD \
and OPTIONS may be sent whenever that helps. POST, PUT, PATCH and DELETE can change data, so send them \
only when the user asked to run or check that request, and do not repeat them without asking.";

const BASE_INSTRUCTIONS: &str = "Access to API requests saved in the TireqX desktop app. \
Secrets are redacted.";

const WRITE_INSTRUCTIONS: &str = "When the user asks you to create or save API requests, first call \
ensure_collection with the name of the current project's root folder (unless the user names another \
collection). If it returns confirmation_required, stop and ask the user whether to use the existing \
collection or create a new one, then call it again with their answer; never decide for them. Ask once \
per conversation and reuse the answer. Then call save_request with the returned collection id. Do not \
create collections for work unrelated to API requests. Use {{variable}} placeholders for hosts and credentials. Existing \
data cannot be changed or deleted.";

/// Headers whose literal values are safe to show; every other literal value is hidden.
const SAFE_HEADERS: &[&str] = &[
    "accept",
    "accept-encoding",
    "accept-language",
    "cache-control",
    "content-type",
    "user-agent",
];

/// Returns `true` when `value` consists only of `{{variable}}` placeholders, optionally after an auth scheme.
pub fn is_placeholder_only(value: &str) -> bool {
    let mut rest = value.trim();
    for scheme in ["Bearer ", "Basic "] {
        if let Some(stripped) = rest.strip_prefix(scheme) {
            rest = stripped.trim_start();
            break;
        }
    }
    if rest.is_empty() {
        return false;
    }
    while !rest.is_empty() {
        let Some((name, tail)) = rest.strip_prefix("{{").and_then(|r| r.split_once("}}")) else {
            return false;
        };
        let name = name.trim();
        let valid = |c: char| c.is_alphanumeric() || matches!(c, '_' | '.' | '-');
        if name.is_empty() || !name.chars().all(valid) {
            return false;
        }
        rest = tail;
    }
    true
}

/// Hides a literal value while keeping empty values and `{{variable}}` placeholders readable.
pub fn redact_value(value: &str) -> String {
    if value.is_empty() || is_placeholder_only(value) {
        value.to_string()
    } else {
        REDACTED.to_string()
    }
}

/// Hides URL credentials, query values, and the fragment while keeping the host, path, and query names.
pub fn redact_url(url: &str) -> String {
    let (without_fragment, has_fragment) = match url.split_once('#') {
        Some((base, _)) => (base, true),
        None => (url, false),
    };
    let (base, query) = match without_fragment.split_once('?') {
        Some((base, query)) => (base, Some(query)),
        None => (without_fragment, None),
    };

    let authority_start = base.find("://").map_or(0, |i| i + 3);
    let (scheme, rest) = base.split_at(authority_start);
    let authority_end = rest.find('/').unwrap_or(rest.len());
    let (authority, path) = rest.split_at(authority_end);
    let mut out = match authority.rsplit_once('@') {
        Some((_, host)) => format!("{scheme}{REDACTED}@{host}{path}"),
        None => base.to_string(),
    };

    if let Some(query) = query {
        let pairs: Vec<String> = query
            .split('&')
            .map(|pair| match pair.split_once('=') {
                Some((key, value)) => format!("{key}={}", redact_value(value)),
                None => redact_value(pair),
            })
            .collect();
        out.push('?');
        out.push_str(&pairs.join("&"));
    }
    if has_fragment {
        out.push('#');
        out.push_str(REDACTED);
    }
    out
}

/// Replaces every literal inside a JSON body, keeping its keys, nesting, booleans, and nulls.
pub fn redact_json(value: &Value) -> Value {
    match value {
        Value::Object(map) => map
            .iter()
            .map(|(k, v)| (k.clone(), redact_json(v)))
            .collect::<serde_json::Map<_, _>>()
            .into(),
        Value::Array(items) => items.iter().map(redact_json).collect(),
        Value::String(s) => redact_value(s).into(),
        Value::Number(_) => REDACTED.into(),
        Value::Bool(_) | Value::Null => value.clone(),
    }
}

/// Describes key/value rows, hiding literal values except those of well-known harmless headers.
fn describe_rows(rows: &[KeyValueRow], is_headers: bool) -> Value {
    rows.iter()
        .filter(|row| !row.key.trim().is_empty())
        .map(|row| {
            let name = row.key.trim().to_ascii_lowercase();
            let value = if is_headers && SAFE_HEADERS.contains(&name.as_str()) {
                row.value.clone()
            } else {
                redact_value(&row.value)
            };
            json!({ "key": row.key, "value": value, "enabled": row.enabled })
        })
        .collect()
}

/// Describes the auth type and its placeholders without exposing literal credentials.
fn describe_auth(auth: &AuthConfig) -> Value {
    match auth.auth_type.as_str() {
        "bearer" => json!({ "type": "bearer", "token": redact_value(&auth.token) }),
        "basic" => json!({
            "type": "basic",
            "username": redact_value(&auth.username),
            "password": redact_value(&auth.password),
        }),
        "api-key" => json!({
            "type": "api-key",
            "name": auth.api_key_name,
            "in": auth.api_key_in,
            "value": redact_value(&auth.api_key_value),
        }),
        other => json!({ "type": other }),
    }
}

/// Describes the active request body: its structure is kept, its literal values and file contents are not.
fn describe_body(req: &RequestItem) -> Value {
    match req.body_type.as_str() {
        "json" => match serde_json::from_str::<Value>(&req.body_content) {
            Ok(body) => json!({ "type": "json", "content": redact_json(&body) }),
            Err(_) => json!({
                "type": "json",
                "sizeBytes": req.body_content.len(),
                "note": "Body is empty or not valid JSON before variables are resolved; content hidden.",
            }),
        },
        "raw" => json!({
            "type": "raw",
            "contentType": req.raw_content_type,
            "sizeBytes": req.body_content.len(),
            "note": "Raw content hidden.",
        }),
        "x-www-form-urlencoded" => json!({
            "type": "x-www-form-urlencoded",
            "fields": describe_rows(&req.url_encoded, false),
        }),
        "form-data" => {
            let fields: Value = req
                .form_data
                .iter()
                .filter(|f| !f.key.trim().is_empty())
                .map(|f| {
                    if f.field_type == "file" {
                        json!({ "key": f.key, "type": "file", "fileName": f.file_name, "sizeBytes": f.file_size, "enabled": f.enabled })
                    } else {
                        json!({ "key": f.key, "type": "text", "value": redact_value(&f.value), "enabled": f.enabled })
                    }
                })
                .collect();
            json!({ "type": "form-data", "fields": fields })
        }
        "binary" => json!({
            "type": "binary",
            "fileName": req.binary_file.as_ref().map(|f| &f.file_name),
            "sizeBytes": req.binary_file.as_ref().map(|f| f.file_size),
        }),
        other => json!({ "type": other }),
    }
}

/// Builds the `list_collections` output: request IDs, names, methods, and redacted URLs.
pub fn describe_collections(collections: &[CollectionWithRequests]) -> Value {
    collections
        .iter()
        .map(|col| {
            let requests: Value = col
                .requests
                .iter()
                .map(|r| json!({ "id": r.id, "name": r.name, "method": r.method, "url": redact_url(&r.url) }))
                .collect();
            json!({ "id": col.id, "name": col.name, "requests": requests })
        })
        .collect()
}

/// Builds the `get_request` output. Scripts are only reported as present since they may embed secrets.
pub fn describe_request(req: &RequestItem) -> Value {
    json!({
        "id": req.id,
        "collectionId": req.collection_id,
        "name": req.name,
        "method": req.method,
        "url": redact_url(&req.url),
        "params": describe_rows(&req.params, false),
        "headers": describe_rows(&req.headers, true),
        "auth": describe_auth(&req.auth),
        "body": describe_body(req),
        "hasPreRequestScript": !req.pre_request_script.trim().is_empty(),
        "hasTestScript": !req.test_script.trim().is_empty(),
    })
}

/// Builds the `list_environments` output: variable names only, never their values.
pub fn describe_environments(environments: &[EnvironmentItem]) -> Value {
    environments
        .iter()
        .map(|env| {
            let variables: Value = env
                .variables
                .iter()
                .filter(|v| !v.key.trim().is_empty())
                .map(|v| json!({ "key": v.key, "enabled": v.enabled, "hasValue": !v.value.is_empty() }))
                .collect();
            json!({ "id": env.id, "name": env.name, "isActive": env.is_active, "variables": variables })
        })
        .collect()
}

/// Formats an [`EnsureCollectionOutcome`] into the JSON payload returned to MCP clients.
fn describe_ensure_collection(outcome: &EnsureCollectionOutcome) -> Value {
    match outcome {
        EnsureCollectionOutcome::ConfirmationRequired { name, request_count } => json!({
            "status": "confirmation_required",
            "existingCollection": { "name": name, "requestCount": request_count },
            "message": "Ask the user whether to use this collection or create a new one, then call ensure_collection again with ifExists set to useExisting or createNew.",
        }),
        EnsureCollectionOutcome::Existing(col) => {
            json!({ "status": "existing", "id": col.id, "name": col.name })
        }
        EnsureCollectionOutcome::Created(col) => {
            json!({ "status": "created", "id": col.id, "name": col.name })
        }
    }
}

/// Parameters of the `get_request` tool.
#[derive(Debug, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
pub struct GetRequestParams {
    /// Request ID as returned by `list_collections`.
    pub id: String,
}

/// Parameters of the `create_environment` tool.
#[derive(Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
pub struct CreateEnvironmentParams {
    /// Name of the new environment; must not be used by an existing one.
    pub name: String,
    /// Variables to store in the environment.
    #[serde(default)]
    pub variables: Vec<NewVariable>,
}

/// One variable of a new environment.
#[derive(Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
pub struct NewVariable {
    /// Variable name used as `{{key}}` in requests: letters, digits, `_`, `.` or `-`.
    pub key: String,
    /// Variable value. Leave empty for secrets so the user can fill them in the app.
    #[serde(default)]
    pub value: String,
}

/// Validates new variables and converts them to enabled rows, never echoing values in errors.
fn build_variables(variables: Vec<NewVariable>) -> Result<Vec<EnvironmentVar>, String> {
    let mut rows: Vec<EnvironmentVar> = Vec::with_capacity(variables.len());
    for NewVariable { key, value } in variables {
        let key = key.trim().to_string();
        if !is_placeholder_only(&format!("{{{{{key}}}}}")) {
            return Err(format!(
                "Invalid variable name '{key}'. Use only letters, digits, '_', '.' or '-'."
            ));
        }
        if rows.iter().any(|row| row.key == key) {
            return Err(format!("Variable '{key}' is listed more than once."));
        }
        rows.push(EnvironmentVar { id: next_id("var"), enabled: true, key, value, secret: false });
    }
    Ok(rows)
}

/// MCP schema representation of the user's choice for a collection name that is already taken.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
#[serde(rename_all = "camelCase")]
pub enum IfExistsInput {
    /// Add requests to the existing collection.
    UseExisting,
    /// Create a separate collection with a numbered name.
    CreateNew,
}

impl From<IfExistsInput> for IfExists {
    /// Converts an MCP schema choice into the protocol-agnostic core `IfExists` enum.
    fn from(value: IfExistsInput) -> Self {
        match value {
            IfExistsInput::UseExisting => IfExists::UseExisting,
            IfExistsInput::CreateNew => IfExists::CreateNew,
        }
    }
}

/// Parameters of the `ensure_collection` tool.
#[derive(Debug, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
#[serde(deny_unknown_fields)]
#[serde(rename_all = "camelCase")]
pub struct EnsureCollectionParams {
    /// Collection name, normally the current project's root folder name.
    pub name: String,
    /// The user's answer when the collection already exists. Omit it until the user has been asked.
    #[serde(default)]
    pub if_exists: Option<IfExistsInput>,
}

/// One enabled key/value row of a new request.
#[derive(Debug, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
#[serde(deny_unknown_fields)]
pub struct FieldInput {
    pub key: String,
    pub value: String,
}

/// HTTP methods supported by the TireqX editor.
#[derive(Debug, Clone, Copy, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
#[serde(rename_all = "UPPERCASE")]
pub enum MethodInput {
    Get,
    Post,
    Put,
    Patch,
    Delete,
    Head,
    Options,
}

/// Request body of a new request.
#[derive(Debug, Default, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
#[serde(tag = "type", rename_all_fields = "camelCase", deny_unknown_fields)]
pub enum BodyInput {
    #[default]
    #[serde(rename = "none")]
    None,
    /// JSON text; may contain {{variable}} placeholders.
    #[serde(rename = "json")]
    Json { content: String },
    #[serde(rename = "raw")]
    Raw {
        content: String,
        /// MIME type such as text/plain or application/xml.
        content_type: String,
    },
    #[serde(rename = "x-www-form-urlencoded")]
    UrlEncoded { fields: Vec<FieldInput> },
    /// Multipart text fields; files must be attached in the app.
    #[serde(rename = "form-data")]
    FormData { fields: Vec<FieldInput> },
}

/// Where an API key is sent.
#[derive(Debug, Clone, Copy, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
#[serde(rename_all = "lowercase")]
pub enum ApiKeyPlacement {
    Header,
    Query,
}

/// Authorization of a new request. Credentials must be {{variable}} placeholders.
#[derive(Debug, Default, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
#[serde(tag = "type", deny_unknown_fields)]
pub enum AuthInput {
    #[default]
    #[serde(rename = "none")]
    None,
    #[serde(rename = "bearer")]
    Bearer { token: String },
    #[serde(rename = "basic")]
    Basic { username: String, password: String },
    #[serde(rename = "api-key")]
    ApiKey {
        name: String,
        value: String,
        #[serde(rename = "in")]
        placement: ApiKeyPlacement,
    },
}

/// Parameters of the `save_request` tool.
#[derive(Debug, Deserialize, JsonSchema)]
#[schemars(crate = "rmcp::schemars")]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SaveRequestParams {
    /// Collection id returned by `ensure_collection` or `list_collections`.
    pub collection_id: String,
    /// Short descriptive name, for example "Login".
    pub name: String,
    pub method: MethodInput,
    /// Request URL, for example {{base_url}}/login.
    pub url: String,
    /// Query parameters. Leave empty when the URL already contains a query string.
    #[serde(default)]
    pub params: Vec<FieldInput>,
    #[serde(default)]
    pub headers: Vec<FieldInput>,
    #[serde(default)]
    pub body: BodyInput,
    #[serde(default)]
    pub auth: AuthInput,
}

/// Converts input fields to enabled editor rows, rejecting blank keys.
fn to_rows(fields: Vec<FieldInput>) -> Result<Vec<KeyValueRow>, String> {
    fields
        .into_iter()
        .map(|field| {
            if field.key.trim().is_empty() {
                return Err("Field keys cannot be empty".to_string());
            }
            Ok(KeyValueRow {
                id: next_id("row"),
                enabled: true,
                key: field.key.trim().to_string(),
                value: field.value,
                description: String::new(),
            })
        })
        .collect()
}

/// Rejects a literal credential so agents cannot store real secrets in a request.
fn require_placeholder(label: &str, value: &str) -> Result<(), String> {
    if value.is_empty() || is_placeholder_only(value) {
        return Ok(());
    }
    Err(format!(
        "{label} must be a {{{{variable}}}} placeholder, not a literal value. The user can set the variable in a TireqX environment."
    ))
}

/// Validates tool input and converts it to a new request that has no position in its collection yet.
pub fn build_request(input: SaveRequestParams) -> Result<RequestItem, String> {
    let name = input.name.trim();
    let url = input.url.trim();
    if name.is_empty() {
        return Err("Request name cannot be empty".to_string());
    }
    if url.is_empty() {
        return Err("Request URL cannot be empty".to_string());
    }
    if redact_url(url).contains(&format!("{REDACTED}@")) {
        return Err("Do not put credentials in the URL; use auth with placeholders".to_string());
    }
    if url.contains('?') && !input.params.is_empty() {
        return Err("Put query parameters either in the URL or in params, not both".to_string());
    }
    for header in &input.headers {
        if is_sensitive_header(&header.key) {
            require_placeholder(&format!("Header '{}'", header.key.trim()), &header.value)?;
        }
    }

    let mut auth = AuthConfig::default();
    match input.auth {
        AuthInput::None => {}
        AuthInput::Bearer { token } => {
            require_placeholder("Bearer token", &token)?;
            auth.auth_type = "bearer".into();
            auth.token = token;
        }
        AuthInput::Basic { username, password } => {
            require_placeholder("Basic auth password", &password)?;
            auth.auth_type = "basic".into();
            auth.username = username;
            auth.password = password;
        }
        AuthInput::ApiKey { name, value, placement } => {
            require_placeholder("API key value", &value)?;
            auth.auth_type = "api-key".into();
            auth.api_key_name = name;
            auth.api_key_value = value;
            auth.api_key_in = match placement {
                ApiKeyPlacement::Header => "header",
                ApiKeyPlacement::Query => "query",
            }
            .into();
        }
    }

    let mut body_content = String::new();
    let mut raw_content_type = String::new();
    let mut url_encoded = Vec::new();
    let mut form_data = Vec::new();
    let body_type = match input.body {
        BodyInput::None => "none",
        BodyInput::Json { content } => {
            body_content = content;
            "json"
        }
        BodyInput::Raw { content, content_type } => {
            body_content = content;
            raw_content_type = content_type;
            "raw"
        }
        BodyInput::UrlEncoded { fields } => {
            url_encoded = to_rows(fields)?;
            "x-www-form-urlencoded"
        }
        BodyInput::FormData { fields } => {
            form_data = to_rows(fields)?
                .into_iter()
                .map(|row| FormDataRow {
                    id: row.id,
                    enabled: true,
                    key: row.key,
                    field_type: "text".into(),
                    value: row.value,
                    file_name: String::new(),
                    mime_type: String::new(),
                    file_size: 0,
                    file_base64: String::new(),
                    description: String::new(),
                })
                .collect();
            "form-data"
        }
    };

    Ok(RequestItem {
        // Storing is an upsert, so the process id keeps this distinct from ids made by a running app.
        id: next_id(&format!("req-mcp{}", std::process::id())),
        collection_id: input.collection_id,
        folder_id: None,
        name: name.to_string(),
        method: format!("{:?}", input.method).to_uppercase(),
        url: url.to_string(),
        params: to_rows(input.params)?,
        headers: to_rows(input.headers)?,
        body_type: body_type.into(),
        body_content,
        raw_content_type,
        form_data,
        url_encoded,
        binary_file: None,
        auth,
        pre_request_script: String::new(),
        test_script: String::new(),
        settings: Default::default(),
        sort_order: 0,
        updated_at: 0,
    })
}

/// Returns `true` for response field names that usually hold credentials.
fn is_secret_key(key: &str) -> bool {
    let key: String = key
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect::<String>()
        .to_lowercase();
    [
        "token",
        "secret",
        "password",
        "passwd",
        "apikey",
        "authorization",
        "cookie",
        "privatekey",
        "jwt",
    ]
    .iter()
    .any(|word| key.contains(word))
}

/// Hides credentials in a response JSON payload: strings below secret-looking keys and JWTs anywhere.
pub fn redact_response_json(value: &Value, below_secret_key: bool) -> Value {
    match value {
        Value::Object(map) => map
            .iter()
            .map(|(k, v)| (k.clone(), redact_response_json(v, below_secret_key || is_secret_key(k))))
            .collect::<serde_json::Map<_, _>>()
            .into(),
        Value::Array(items) => items
            .iter()
            .map(|item| redact_response_json(item, below_secret_key))
            .collect(),
        Value::String(s) => {
            let is_jwt = s.starts_with("eyJ") && s.matches('.').count() == 2;
            if !s.is_empty() && (below_secret_key || is_jwt) {
                REDACTED.into()
            } else {
                value.clone()
            }
        }
        _ => value.clone(),
    }
}

/// Returns `true` for characters valid inside a Base64URL-encoded JWT segment.
fn is_jwt_char(b: u8) -> bool {
    b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_')
}

/// Matches a JWT starting at `bytes[0]` (`eyJ<seg1>.<seg2>.<seg3>`) and returns its byte length.
fn match_jwt_prefix(bytes: &[u8]) -> Option<usize> {
    if !bytes.starts_with(b"eyJ") {
        return None;
    }
    let mut i = 3;
    while i < bytes.len() && is_jwt_char(bytes[i]) {
        i += 1;
    }
    if i <= 3 || i >= bytes.len() || bytes[i] != b'.' {
        return None;
    }
    i += 1;
    let seg2_start = i;
    while i < bytes.len() && is_jwt_char(bytes[i]) {
        i += 1;
    }
    if i == seg2_start || i >= bytes.len() || bytes[i] != b'.' {
        return None;
    }
    i += 1;
    let seg3_start = i;
    while i < bytes.len() && is_jwt_char(bytes[i]) {
        i += 1;
    }
    if i == seg3_start {
        return None;
    }
    Some(i)
}

/// Redacts JWTs and literal `Bearer <token>` values inside non-JSON response text (HTML, XML, plain text).
pub fn redact_response_text(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;

    while i < bytes.len() {
        // Redact `Bearer <literal>` while keeping `Bearer {{placeholder}}` untouched.
        if bytes[i..].len() >= 7
            && bytes[i..i + 7].eq_ignore_ascii_case(b"bearer ")
            && (i == 0 || !bytes[i - 1].is_ascii_alphanumeric())
        {
            let scheme = &text[i..i + 7];
            let mut token_start = i + 7;
            while token_start < bytes.len() && bytes[token_start] == b' ' {
                token_start += 1;
            }
            let mut token_end = token_start;
            while token_end < bytes.len()
                && !bytes[token_end].is_ascii_whitespace()
                && !matches!(bytes[token_end], b'"' | b'\'' | b',' | b';' | b')' | b'>' | b'<')
            {
                token_end += 1;
            }
            if token_end > token_start {
                let candidate = &text[token_start..token_end];
                out.push_str(scheme);
                out.push_str(&text[i + 7..token_start]);
                if is_placeholder_only(candidate) {
                    out.push_str(candidate);
                } else {
                    out.push_str(REDACTED);
                }
                i = token_end;
                continue;
            }
        }

        // Redact raw JWT tokens (`eyJ... . ... . ...`) on word boundaries.
        if (i == 0 || !is_jwt_char(bytes[i - 1])) && bytes[i..].starts_with(b"eyJ") {
            if let Some(len) = match_jwt_prefix(&bytes[i..]) {
                out.push_str(REDACTED);
                i += len;
                continue;
            }
        }

        let ch = text[i..].chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }

    out
}

/// Builds the `send_request` output from what the window shows, redacting both JSON and non-JSON credentials.
pub fn describe_send(req: &RequestItem, outcome: &SendOutcome) -> Value {
    let mut out = json!({
        "request": { "id": req.id, "name": req.name, "method": req.method, "url": redact_url(&req.url) },
        "environment": outcome.environment,
    });
    if let Some(error) = &outcome.error {
        out["error"] = json!(error);
        return out;
    }
    let Some(res) = &outcome.response else {
        out["error"] = json!("The app returned no response");
        return out;
    };

    let headers: Value = res
        .headers
        .iter()
        .map(|h| {
            let hidden = is_sensitive_header(&h.key) || is_secret_key(&h.key);
            json!({ "key": h.key, "value": if hidden { REDACTED } else { h.value.as_str() } })
        })
        .collect();
    let body = match serde_json::from_str::<Value>(&res.body) {
        Ok(json) => redact_response_json(&json, false).to_string(),
        Err(_) => redact_response_text(&res.body),
    };
    out["response"] = json!({
        "status": res.status,
        "statusText": res.status_text,
        "finalUrl": redact_url(&res.final_url),
        "durationMs": res.duration_ms,
        "sizeBytes": res.size_bytes,
        "headers": headers,
        "body": body.chars().take(MAX_BODY_CHARS).collect::<String>(),
        "bodyTruncated": body.chars().count() > MAX_BODY_CHARS,
    });
    out["tests"] = outcome
        .test_results
        .iter()
        .map(|t| json!({ "name": t.name, "passed": t.passed, "error": t.error }))
        .collect();
    if let Some(error) = &outcome.test_error {
        out["testScriptError"] = json!(error);
    }
    out
}

/// Parses tool arguments, treating missing arguments as an empty object.
fn parse_args<T: DeserializeOwned>(arguments: Value) -> Result<Parameters<T>, String> {
    let arguments = if arguments.is_null() { json!({}) } else { arguments };
    serde_json::from_value(arguments)
        .map(Parameters)
        .map_err(|e| format!("Invalid arguments: {e}"))
}

/// Thin MCP server backed by a pluggable [`TireqxAdapter`].
#[derive(Clone)]
pub struct TireqxMcp {
    adapter: Arc<dyn TireqxAdapter>,
    allow_write: bool,
    bridge: Option<BridgeAdapter>,
    tool_router: ToolRouter<Self>,
}

#[tool_router]
impl TireqxMcp {
    /// Creates an MCP server wired to a [`DirectAdapter`] for `data_dir`.
    pub fn new(data_dir: PathBuf, allow_write: bool) -> Self {
        let adapter = Arc::new(DirectAdapter::new(data_dir, allow_write).with_caller_tag("mcp"));
        Self::with_adapter(adapter, allow_write, false)
    }

    /// Creates an MCP server backed by any [`TireqxAdapter`] implementation (`DirectAdapter`, `AppAdapter`, or test mocks).
    pub fn with_adapter(
        adapter: Arc<dyn TireqxAdapter>,
        allow_write: bool,
        enable_window_tools: bool,
    ) -> Self {
        let mut tool_router = Self::tool_router();
        if !enable_window_tools {
            tool_router.remove_route(OPEN_REQUEST_TOOL);
            tool_router.remove_route(SEND_REQUEST_TOOL);
        }
        if !allow_write {
            tool_router.remove_route(SEND_REQUEST_TOOL);
            for name in WRITE_TOOLS {
                tool_router.remove_route(name);
            }
        }
        Self { adapter, allow_write, bridge: None, tool_router }
    }

    /// Creates an MCP server that forwards every tool via [`BridgeAdapter`] to the running app on `--control <port>`.
    pub fn bridged(data_dir: PathBuf, allow_write: bool, port: u16) -> Self {
        let adapter =
            Arc::new(DirectAdapter::new(data_dir.clone(), allow_write).with_caller_tag("mcp"));
        let mut server = Self::with_adapter(adapter, allow_write, true);
        server.bridge = Some(BridgeAdapter::new(data_dir, port));
        server
    }

    /// Enforces the MCP `--no-write` policy before delegating writes to the adapter layer.
    fn require_write(&self) -> Result<(), String> {
        if !self.allow_write {
            return Err("This server was started with --no-write".to_string());
        }
        Ok(())
    }

    /// Dispatches one tool by name through `self.adapter` (used inside the desktop app with [`crate::adapter::AppAdapter`]).
    pub fn dispatch_tool(&self, tool: &str, arguments: Value) -> Result<String, String> {
        match tool {
            "list_collections" => self.list_collections(),
            "list_environments" => self.list_environments(),
            "get_request" => self.get_request(parse_args(arguments)?),
            "create_environment" => self.create_environment(parse_args(arguments)?),
            "ensure_collection" => self.ensure_collection(parse_args(arguments)?),
            "save_request" => self.save_request(parse_args(arguments)?),
            OPEN_REQUEST_TOOL => self.open_request(parse_args(arguments)?),
            SEND_REQUEST_TOOL => self.send_request(parse_args(arguments)?),
            other => Err(format!(
                "Unknown tool '{other}'. The app and the MCP server may be different versions."
            )),
        }
    }

    /// Runs a tool against `self.adapter` while emitting [`AppEvent`] notifications to `window`.
    ///
    /// Only notifies `AppEvent::DataChanged` when SQLite was actually mutated (`created` / `saved`).
    pub fn run_in_app(
        &self,
        tool: &str,
        arguments: Value,
        window: &dyn AppWindow,
    ) -> Result<String, String> {
        let (result, mutated) = match tool {
            "list_collections" => (self.list_collections()?, false),
            "list_environments" => (self.list_environments()?, false),
            "get_request" => (self.get_request(parse_args(arguments)?)?, false),
            "create_environment" => (self.create_environment(parse_args(arguments)?)?, true),
            "ensure_collection" => {
                self.require_write()?;
                let Parameters(EnsureCollectionParams { name, if_exists }) = parse_args(arguments)?;
                let outcome = self.adapter.ensure_collection(name, if_exists.map(Into::into))?;
                let mutated = outcome.did_mutate();
                (describe_ensure_collection(&outcome).to_string(), mutated)
            }
            "save_request" => (self.save_request(parse_args(arguments)?)?, true),
            OPEN_REQUEST_TOOL => {
                let Parameters(GetRequestParams { id }) = parse_args(arguments)?;
                self.adapter.get_request(&id)?;
                window.notify(AppEvent::OpenRequest(id));
                ("Opening the request in TireqX.".to_string(), false)
            }
            SEND_REQUEST_TOOL => {
                self.require_write()?;
                let Parameters(GetRequestParams { id }) = parse_args(arguments)?;
                let request = self.adapter.get_request(&id)?;
                let outcome = window.send(&id)?;
                (describe_send(&request, &outcome).to_string(), false)
            }
            other => {
                return Err(format!(
                    "Unknown tool '{other}'. The app and the MCP server may be different versions."
                ));
            }
        };
        if mutated {
            window.notify(AppEvent::DataChanged);
        }
        Ok(result)
    }

    /// Lists every collection with its requests.
    #[tool(
        description = "List TireqX collections and their saved requests (id, name, method, URL). Literal query values are redacted.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    pub fn list_collections(&self) -> Result<String, String> {
        Ok(describe_collections(&self.adapter.list_collections()?).to_string())
    }

    /// Returns a single saved request.
    #[tool(
        description = "Get one saved TireqX request by id: params, headers, auth type and body structure. Literal values are shown as [REDACTED]; {{variable}} placeholders are kept.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    pub fn get_request(
        &self,
        Parameters(GetRequestParams { id }): Parameters<GetRequestParams>,
    ) -> Result<String, String> {
        Ok(describe_request(&self.adapter.get_request(&id)?).to_string())
    }

    /// Shows a saved request in the app window via the adapter.
    #[tool(
        description = "Show a saved request in a tab of the running TireqX window. It is opened, not sent.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    pub fn open_request(
        &self,
        Parameters(GetRequestParams { id }): Parameters<GetRequestParams>,
    ) -> Result<String, String> {
        self.adapter.open_request(&id)?;
        Ok("Opening the request in TireqX.".to_string())
    }

    /// Sends a saved request in the app window via the adapter and redacts the response.
    #[tool(
        description = "Open a saved request in the running TireqX window and press Send: resolves the active environment, runs its scripts and tests, and returns the real status, headers, body and test results. Credentials in the response are redacted. POST, PUT, PATCH and DELETE can change data on the server.",
        annotations(read_only_hint = false, destructive_hint = true, idempotent_hint = false, open_world_hint = true)
    )]
    pub fn send_request(
        &self,
        Parameters(GetRequestParams { id }): Parameters<GetRequestParams>,
    ) -> Result<String, String> {
        self.require_write()?;
        let (request, outcome) = self.adapter.send_request(&id)?;
        Ok(describe_send(&request, &outcome).to_string())
    }

    /// Lists every environment with its variable names.
    #[tool(
        description = "List TireqX environments, which one is active, and their variable names. Variable values are never returned.",
        annotations(read_only_hint = true, open_world_hint = false)
    )]
    pub fn list_environments(&self) -> Result<String, String> {
        Ok(describe_environments(&self.adapter.list_environments()?).to_string())
    }

    /// Adds an inactive environment, leaving existing environments and the active selection untouched.
    #[tool(
        description = "Create a new TireqX environment with optional variables. It is created inactive and existing environments are never changed. Leave secret values empty and ask the user to fill them in the app.",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = false, open_world_hint = false)
    )]
    pub fn create_environment(
        &self,
        Parameters(CreateEnvironmentParams { name, variables }): Parameters<CreateEnvironmentParams>,
    ) -> Result<String, String> {
        self.require_write()?;
        let variables = build_variables(variables)?;
        let saved = self.adapter.create_environment(name, variables)?;
        Ok(describe_environments(&[saved])[0].to_string())
    }

    /// Creates the named collection, or resolves an existing one according to the user's choice.
    #[tool(
        description = "Get a TireqX collection id for saving requests. Creates the collection if the name (case-insensitive) is unused. If it already exists and ifExists is omitted, nothing changes and confirmation_required is returned: ask the user, then call again with ifExists useExisting or createNew. Use the current project's root folder name unless the user names a collection.",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = false, open_world_hint = false)
    )]
    pub fn ensure_collection(
        &self,
        Parameters(EnsureCollectionParams { name, if_exists }): Parameters<EnsureCollectionParams>,
    ) -> Result<String, String> {
        self.require_write()?;
        let outcome = self.adapter.ensure_collection(name, if_exists.map(Into::into))?;
        Ok(describe_ensure_collection(&outcome).to_string())
    }

    /// Adds a new request to an existing collection.
    #[tool(
        description = "Add a new request to a TireqX collection. Never overwrites: fails if the collection already has a request with the same name, method and URL. Credentials must be {{variable}} placeholders. The request is saved, not sent.",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = false, open_world_hint = false)
    )]
    pub fn save_request(
        &self,
        Parameters(input): Parameters<SaveRequestParams>,
    ) -> Result<String, String> {
        self.require_write()?;
        let request = build_request(input)?;
        let saved = self.adapter.save_request(request)?;
        Ok(describe_request(&saved).to_string())
    }
}

#[tool_handler(router = self.tool_router)]
impl ServerHandler for TireqxMcp {
    /// Describes the server, including the project collection rule when writing is allowed.
    fn get_info(&self) -> ServerConfig {
        let mode = if self.allow_write { WRITE_INSTRUCTIONS } else { "This server is read-only." };
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(Implementation::new("tireqx", env!("CARGO_PKG_VERSION")))
            .with_instructions(match self.bridge {
                Some(_) if self.allow_write => {
                    format!("{BASE_INSTRUCTIONS} {mode} {BRIDGE_INSTRUCTIONS} {SEND_INSTRUCTIONS}")
                }
                Some(_) => {
                    format!("{BASE_INSTRUCTIONS} {mode} Requests cannot be sent. {BRIDGE_INSTRUCTIONS}")
                }
                None => format!("{BASE_INSTRUCTIONS} {mode} Requests cannot be sent without --bridge."),
            })
    }

    /// Runs a tool through the local adapter, or forwards it via `BridgeAdapter` when bridged.
    async fn call_tool(
        &self,
        request: CallToolRequestParams,
        context: RequestContext<RoleServer>,
    ) -> Result<CallToolResponse, ErrorData> {
        let Some(bridge) = self.bridge.clone() else {
            return self.tool_router.call(ToolCallContext::new(self, request, context)).await;
        };
        if !self.tool_router.has_route(&request.name) {
            return Err(ErrorData::invalid_params("tool not found", None));
        }
        let arguments = Value::Object(request.arguments.unwrap_or_default());
        let tool_name = request.name.to_string();
        let slow = tool_name == SEND_REQUEST_TOOL;
        let result = tokio::task::spawn_blocking(move || bridge.invoke(&tool_name, arguments, slow))
            .await
            .map_err(|e| ErrorData::internal_error(format!("Bridge call failed: {e}"), None))?;
        Ok(match result {
            Ok(text) => CallToolResult::success(vec![ContentBlock::text(text)]),
            Err(text) => CallToolResult::error(vec![ContentBlock::text(text)]),
        }
        .into())
    }
}

/// Options of `tireqx mcp`.
#[derive(Debug, PartialEq, Eq)]
pub struct McpOptions {
    pub allow_write: bool,
    pub bridge_port: Option<u16>,
}

/// Parses the arguments after `mcp`.
/// Unknown arguments are errors, so a misspelled `--no-write` never starts a writable server.
pub fn parse_options(args: impl IntoIterator<Item = String>) -> Result<McpOptions, String> {
    let mut options = McpOptions { allow_write: true, bridge_port: None };
    let mut args = args.into_iter();
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--no-write" => options.allow_write = false,
            "--bridge" => options.bridge_port = Some(parse_port(args.next(), "--bridge")?),
            other => {
                return Err(format!(
                    "Unknown option '{other}'. Usage: tireqx mcp [--no-write] [--bridge <port>]"
                ))
            }
        }
    }
    Ok(options)
}

/// Serves MCP over stdio until the client disconnects. `args` are the arguments after `mcp`.
pub fn run(args: impl IntoIterator<Item = String>) -> Result<(), String> {
    let options = parse_options(args)?;
    let data_dir = dirs::data_dir()
        .ok_or("Failed to resolve the user data directory")?
        .join(APP_IDENTIFIER);
    let server = match options.bridge_port {
        Some(port) => TireqxMcp::bridged(data_dir, options.allow_write, port),
        None => TireqxMcp::new(data_dir, options.allow_write),
    };

    tokio::runtime::Runtime::new()
        .map_err(|e| format!("Failed to start async runtime: {e}"))?
        .block_on(async {
            let service = server
                .serve(rmcp::transport::stdio())
                .await
                .map_err(|e| format!("Failed to start MCP server: {e}"))?;
            service
                .waiting()
                .await
                .map_err(|e| format!("MCP server stopped unexpectedly: {e}"))?;
            Ok(())
        })
}
