use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyValueRow {
    pub id: String,
    pub enabled: bool,
    pub key: String,
    pub value: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FormDataRow {
    pub id: String,
    pub enabled: bool,
    pub key: String,
    #[serde(default = "default_form_field_type")]
    pub field_type: String,
    #[serde(default)]
    pub value: String,
    #[serde(default)]
    pub file_name: String,
    #[serde(default)]
    pub mime_type: String,
    #[serde(default)]
    pub file_size: u64,
    #[serde(default)]
    pub file_base64: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BinaryFilePayload {
    pub file_name: String,
    #[serde(default)]
    pub mime_type: String,
    #[serde(default)]
    pub file_size: u64,
    #[serde(default)]
    pub file_base64: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthConfig {
    #[serde(default = "default_auth_type")]
    pub auth_type: String,
    #[serde(default)]
    pub token: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub api_key_name: String,
    #[serde(default)]
    pub api_key_value: String,
    #[serde(default = "default_api_key_in")]
    pub api_key_in: String,
}

impl Default for AuthConfig {
    fn default() -> Self {
        Self {
            auth_type: default_auth_type(),
            token: String::new(),
            username: String::new(),
            password: String::new(),
            api_key_name: String::new(),
            api_key_value: String::new(),
            api_key_in: default_api_key_in(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BodyConfig {
    #[serde(default = "default_raw_content_type")]
    pub raw_content_type: String,
    #[serde(default)]
    pub form_data: Vec<FormDataRow>,
    #[serde(default)]
    pub url_encoded: Vec<KeyValueRow>,
    #[serde(default)]
    pub binary_file: Option<BinaryFilePayload>,
}

impl Default for BodyConfig {
    fn default() -> Self {
        Self {
            raw_content_type: default_raw_content_type(),
            form_data: Vec::new(),
            url_encoded: Vec::new(),
            binary_file: None,
        }
    }
}

/// Returns the default request body type identifier (`"none"`).
fn default_body_type() -> String {
    "none".to_string()
}

/// Returns the default multipart form-data field type (`"text"`).
fn default_form_field_type() -> String {
    "text".to_string()
}

/// Returns the default MIME type for raw request bodies (`"text/plain"`).
pub fn default_raw_content_type() -> String {
    "text/plain".to_string()
}

/// Returns the default authorization type (`"none"`).
fn default_auth_type() -> String {
    "none".to_string()
}

/// Returns the default API key placement (`"header"`).
fn default_api_key_in() -> String {
    "header".to_string()
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestSettings {
    #[serde(default)]
    pub timeout_ms: Option<u64>,
    #[serde(default)]
    pub verify_ssl: Option<bool>,
    #[serde(default)]
    pub follow_redirects: Option<bool>,
    #[serde(default)]
    pub max_redirects: Option<usize>,
    #[serde(default)]
    pub user_agent: Option<String>,
    #[serde(default)]
    pub save_history: Option<bool>,
}

/// Nested folder inside a collection supporting arbitrary multi-level hierarchy via `parent_id`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderItem {
    pub id: String,
    pub collection_id: String,
    #[serde(default)]
    pub parent_id: Option<String>,
    pub name: String,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default)]
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequestItem {
    pub id: String,
    pub collection_id: String,
    #[serde(default)]
    pub folder_id: Option<String>,
    pub name: String,
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub params: Vec<KeyValueRow>,
    #[serde(default)]
    pub headers: Vec<KeyValueRow>,
    #[serde(default = "default_body_type")]
    pub body_type: String,
    #[serde(default)]
    pub body_content: String,
    #[serde(default = "default_raw_content_type")]
    pub raw_content_type: String,
    #[serde(default)]
    pub form_data: Vec<FormDataRow>,
    #[serde(default)]
    pub url_encoded: Vec<KeyValueRow>,
    #[serde(default)]
    pub binary_file: Option<BinaryFilePayload>,
    #[serde(default)]
    pub auth: AuthConfig,
    #[serde(default)]
    pub pre_request_script: String,
    #[serde(default)]
    pub test_script: String,
    #[serde(default)]
    pub settings: RequestSettings,
    #[serde(default)]
    pub sort_order: i64,
    #[serde(default)]
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CollectionWithRequests {
    pub id: String,
    pub name: String,
    pub sort_order: i64,
    pub created_at: i64,
    #[serde(default)]
    pub folders: Vec<FolderItem>,
    pub requests: Vec<RequestItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentVar {
    pub id: String,
    pub enabled: bool,
    pub key: String,
    pub value: String,
    #[serde(default)]
    pub secret: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnvironmentItem {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub variables: Vec<EnvironmentVar>,
    pub is_active: bool,
    #[serde(default)]
    pub updated_at: i64,
}

/// Persistent HTTP cookie stored in the local Cookie Jar (value encrypted at rest in SQLite).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CookieItem {
    #[serde(default)]
    pub id: String,
    pub domain: String,
    #[serde(default = "default_cookie_path")]
    pub path: String,
    pub name: String,
    #[serde(default)]
    pub value: String,
    #[serde(default)]
    pub expires_at: Option<i64>,
    #[serde(default)]
    pub secure: bool,
    #[serde(default)]
    pub http_only: bool,
    #[serde(default)]
    pub same_site: String,
    #[serde(default = "default_true")]
    pub host_only: bool,
    #[serde(default)]
    pub updated_at: i64,
}

/// Returns the default cookie path (`"/"`).
fn default_cookie_path() -> String {
    "/".to_string()
}

/// Returns `true` as the default boolean value for serde fields.
fn default_true() -> bool {
    true
}

/// Returns the default maximum redirect count (`10`).
fn default_max_redirects() -> usize {
    10
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpRequestPayload {
    pub method: String,
    pub url: String,
    #[serde(default)]
    pub params: Vec<KeyValueRow>,
    #[serde(default)]
    pub headers: Vec<KeyValueRow>,
    #[serde(default = "default_body_type")]
    pub body_type: String,
    #[serde(default)]
    pub body_content: String,
    #[serde(default = "default_raw_content_type")]
    pub raw_content_type: String,
    #[serde(default)]
    pub form_data: Vec<FormDataRow>,
    #[serde(default)]
    pub url_encoded: Vec<KeyValueRow>,
    #[serde(default)]
    pub binary_file: Option<BinaryFilePayload>,
    #[serde(default)]
    pub auth: AuthConfig,
    pub timeout_ms: Option<u64>,
    #[serde(default = "default_true")]
    pub verify_ssl: bool,
    #[serde(default = "default_true")]
    pub follow_redirects: bool,
    #[serde(default = "default_max_redirects")]
    pub max_redirects: usize,
    #[serde(default)]
    pub user_agent: Option<String>,
    #[serde(default = "default_true")]
    pub save_history: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    pub db_path: String,
    pub db_size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpHeader {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResponseTiming {
    #[serde(default)]
    pub ttfb_ms: u64,
    #[serde(default)]
    pub download_ms: u64,
    #[serde(default)]
    pub total_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpResponsePayload {
    pub status: u16,
    pub status_text: String,
    pub headers: Vec<HttpHeader>,
    pub body: String,
    pub duration_ms: u64,
    pub size_bytes: usize,
    #[serde(default)]
    pub header_bytes: usize,
    #[serde(default)]
    pub timing: Option<ResponseTiming>,
    #[serde(default)]
    pub final_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryItem {
    pub id: String,
    pub method: String,
    pub url: String,
    pub status: Option<u16>,
    pub status_text: Option<String>,
    pub duration_ms: Option<u64>,
    pub size_bytes: Option<usize>,
    pub request: HttpRequestPayload,
    pub response: Option<HttpResponsePayload>,
    pub created_at: i64,
}
