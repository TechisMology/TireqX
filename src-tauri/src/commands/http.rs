use crate::cookies::{build_cookie_header, load_cookies, store_response_set_cookies};
use crate::crypto::CryptoState;
use crate::db::{next_id, now_ms, DbState};
use crate::models::{HttpHeader, HttpRequestPayload, HttpResponsePayload, ResponseTiming};
use base64::engine::general_purpose::STANDARD as BASE64_STANDARD;
use base64::Engine;
use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use reqwest::multipart::{Form, Part};
use reqwest::{Client, Method};
use rusqlite::params;
use std::str::FromStr;
use std::time::{Duration, Instant};
use tauri::State;

const MAX_HISTORY_BASE64_LEN: usize = 2 * 1024 * 1024;
const REDACTED_PLACEHOLDER: &str = "[REDACTED]";

/// Checks whether a header name typically carries sensitive credentials.
pub fn is_sensitive_header(name: &str) -> bool {
    matches!(
        name.trim().to_ascii_lowercase().as_str(),
        "authorization"
            | "proxy-authorization"
            | "x-api-key"
            | "api-key"
            | "x-auth-token"
            | "cookie"
    )
}

/// Clones the payload for history storage, redacts sensitive credentials, and strips oversized base64 blobs.
pub fn sanitize_payload_for_history(payload: &HttpRequestPayload) -> HttpRequestPayload {
    let mut cloned = payload.clone();

    for header in &mut cloned.headers {
        if is_sensitive_header(&header.key) && !header.value.is_empty() {
            header.value = REDACTED_PLACEHOLDER.to_string();
        }
    }

    if !cloned.auth.token.is_empty() {
        cloned.auth.token = REDACTED_PLACEHOLDER.to_string();
    }
    if !cloned.auth.password.is_empty() {
        cloned.auth.password = REDACTED_PLACEHOLDER.to_string();
    }
    if !cloned.auth.api_key_value.is_empty() {
        cloned.auth.api_key_value = REDACTED_PLACEHOLDER.to_string();
    }

    for row in &mut cloned.form_data {
        if row.file_base64.len() > MAX_HISTORY_BASE64_LEN {
            row.file_base64.clear();
        }
    }
    if let Some(bin) = &mut cloned.binary_file {
        if bin.file_base64.len() > MAX_HISTORY_BASE64_LEN {
            bin.file_base64.clear();
        }
    }
    cloned
}

/// Checks if an enabled header with the given case-insensitive name already exists.
pub fn has_header(headers: &[crate::models::KeyValueRow], name: &str) -> bool {
    headers
        .iter()
        .any(|h| h.enabled && h.key.trim().eq_ignore_ascii_case(name))
}

/// Calculates the approximate wire size in bytes of the response HTTP headers.
pub fn calculate_header_bytes(headers: &HeaderMap) -> usize {
    headers
        .iter()
        .map(|(k, v)| k.as_str().len() + 2 + v.as_bytes().len() + 2)
        .sum()
}

/// Validates and normalizes the target request URL, defaulting missing schemes to `http://`.
pub fn parse_and_validate_url(raw_url: &str) -> Result<reqwest::Url, String> {
    let candidate = if raw_url.contains("://") {
        raw_url.to_string()
    } else {
        format!("http://{raw_url}")
    };

    let parsed = reqwest::Url::parse(&candidate)
        .map_err(|e| format!("Invalid URL '{raw_url}': {e}"))?;

    let scheme = parsed.scheme();
    if scheme != "http" && scheme != "https" {
        return Err(format!(
            "Unsupported URL scheme '{scheme}': only http and https are supported"
        ));
    }

    let host = parsed
        .host_str()
        .ok_or_else(|| format!("Invalid URL '{raw_url}': missing hostname"))?;

    let is_ipv6 = host.starts_with('[') && host.ends_with(']');
    if !is_ipv6 {
        let valid_chars = host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_');
        let valid_labels = !host.is_empty() && host.split('.').all(|label| !label.is_empty());
        if !valid_chars || !valid_labels {
            return Err(format!("Invalid URL '{raw_url}': invalid hostname '{host}'"));
        }
    }

    Ok(parsed)
}

/// Formats a `reqwest::Error` with its root-cause source chain for clearer error reporting.
fn format_reqwest_error(err: &reqwest::Error) -> String {
    use std::error::Error;

    let mut causes: Vec<String> = Vec::new();
    let mut current: Option<&(dyn Error + 'static)> = err.source();
    while let Some(src) = current {
        let msg = src.to_string();
        if !msg.is_empty() && causes.last() != Some(&msg) {
            causes.push(msg);
        }
        current = src.source();
    }

    if err.is_timeout() {
        return match causes.last() {
            Some(root) => format!("Request timed out: {root}"),
            None => "Request timed out".to_string(),
        };
    }

    match causes.as_slice() {
        [] => format!("Request failed: {err}"),
        [single] => format!("Request failed: {single}"),
        [first, .., last] => {
            if first.contains(last.as_str()) {
                format!("Request failed: {first}")
            } else {
                format!("Request failed: {last} ({first})")
            }
        }
    }
}

/// Executes an HTTP request using reqwest, attaches matching Cookie Jar cookies, stores response
/// `Set-Cookie` headers, applies auth/body/headers, and logs history in SQLite.
#[tauri::command]
pub async fn send_http_request(
    state: State<'_, DbState>,
    crypto: State<'_, CryptoState>,
    payload: HttpRequestPayload,
) -> Result<HttpResponsePayload, String> {
    let raw_url = payload.url.trim();
    if raw_url.is_empty() {
        return Err("Request URL cannot be empty".to_string());
    }

    let method_str = payload.method.trim().to_uppercase();
    let method = Method::from_bytes(method_str.as_bytes())
        .map_err(|_| format!("Invalid HTTP method: {}", payload.method))?;

    let mut client_builder = Client::builder()
        .danger_accept_invalid_certs(!payload.verify_ssl);

    let timeout_ms = payload.timeout_ms.unwrap_or(30_000);
    if timeout_ms > 0 {
        client_builder = client_builder.timeout(Duration::from_millis(timeout_ms));
    }

    let redirect_policy = if payload.follow_redirects {
        reqwest::redirect::Policy::limited(payload.max_redirects.clamp(1, 50))
    } else {
        reqwest::redirect::Policy::none()
    };
    client_builder = client_builder.redirect(redirect_policy);

    if let Some(ua) = payload.user_agent.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        if !has_header(&payload.headers, "user-agent") {
            client_builder = client_builder.user_agent(ua);
        }
    }

    let client = client_builder
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let mut parsed_url = parse_and_validate_url(raw_url)?;

    let has_active_params = payload
        .params
        .iter()
        .any(|p| p.enabled && !p.key.trim().is_empty());
    let has_api_key_query = payload.auth.auth_type == "api-key"
        && payload.auth.api_key_in == "query"
        && !payload.auth.api_key_name.trim().is_empty();

    if has_active_params || has_api_key_query {
        let mut pairs = parsed_url.query_pairs_mut();
        for p in &payload.params {
            if p.enabled && !p.key.trim().is_empty() {
                pairs.append_pair(p.key.trim(), &p.value);
            }
        }
        if has_api_key_query {
            pairs.append_pair(
                payload.auth.api_key_name.trim(),
                &payload.auth.api_key_value,
            );
        }
    }

    let mut header_map = HeaderMap::new();
    for h in &payload.headers {
        if h.enabled && !h.key.trim().is_empty() {
            // Let reqwest generate Content-Type with boundary for multipart/form-data
            if payload.body_type == "form-data" && h.key.trim().eq_ignore_ascii_case("content-type")
            {
                continue;
            }
            let name = HeaderName::from_str(h.key.trim())
                .map_err(|e| format!("Invalid header name '{}': {e}", h.key))?;
            let value = HeaderValue::from_str(&h.value)
                .map_err(|e| format!("Invalid header value for '{}': {e}", h.key))?;
            header_map.append(name, value);
        }
    }

    // Apply Authorization config when not overridden by explicit Headers
    match payload.auth.auth_type.as_str() {
        "bearer" => {
            let token = payload.auth.token.trim();
            if !token.is_empty() && !has_header(&payload.headers, "authorization") {
                let value = HeaderValue::from_str(&format!("Bearer {token}"))
                    .map_err(|e| format!("Invalid Bearer token header: {e}"))?;
                header_map.insert(HeaderName::from_static("authorization"), value);
            }
        }
        "basic" => {
            if (!payload.auth.username.is_empty() || !payload.auth.password.is_empty())
                && !has_header(&payload.headers, "authorization")
            {
                let credentials = format!("{}:{}", payload.auth.username, payload.auth.password);
                let encoded = BASE64_STANDARD.encode(credentials.as_bytes());
                let value = HeaderValue::from_str(&format!("Basic {encoded}"))
                    .map_err(|e| format!("Invalid Basic auth header: {e}"))?;
                header_map.insert(HeaderName::from_static("authorization"), value);
            }
        }
        "api-key" => {
            if payload.auth.api_key_in != "query" {
                let key_name = payload.auth.api_key_name.trim();
                if !key_name.is_empty() && !has_header(&payload.headers, key_name) {
                    let name = HeaderName::from_str(key_name)
                        .map_err(|e| format!("Invalid API Key header name '{key_name}': {e}"))?;
                    let value = HeaderValue::from_str(&payload.auth.api_key_value)
                        .map_err(|e| format!("Invalid API Key header value: {e}"))?;
                    header_map.insert(name, value);
                }
            }
        }
        _ => {}
    }

    // Attach matching cookies from the local Cookie Jar unless the user supplied an explicit Cookie header.
    if !has_header(&payload.headers, "cookie") {
        let jar_cookie_header = state
            .0
            .lock()
            .ok()
            .and_then(|conn| load_cookies(&conn, &crypto.0).ok())
            .and_then(|jar| build_cookie_header(&jar, &parsed_url, now_ms()));
        if let Some(cookie_str) = jar_cookie_header {
            if let Ok(value) = HeaderValue::from_str(&cookie_str) {
                header_map.insert(HeaderName::from_static("cookie"), value);
            }
        }
    }

    let mut builder = client
        .request(method, parsed_url.clone())
        .headers(header_map);

    match payload.body_type.as_str() {
        "none" => {}
        "json" => {
            if !payload.body_content.is_empty() {
                if !has_header(&payload.headers, "content-type") {
                    builder = builder.header("Content-Type", "application/json");
                }
                builder = builder.body(payload.body_content.clone());
            }
        }
        "raw" => {
            if !payload.body_content.is_empty() {
                if !has_header(&payload.headers, "content-type") {
                    let ct = if payload.raw_content_type.trim().is_empty() {
                        "text/plain"
                    } else {
                        payload.raw_content_type.trim()
                    };
                    builder = builder.header("Content-Type", ct);
                }
                builder = builder.body(payload.body_content.clone());
            }
        }
        "x-www-form-urlencoded" => {
            let form_pairs: Vec<(String, String)> = payload
                .url_encoded
                .iter()
                .filter(|r| r.enabled && !r.key.trim().is_empty())
                .map(|r| (r.key.trim().to_string(), r.value.clone()))
                .collect();
            builder = builder.form(&form_pairs);
        }
        "form-data" => {
            let mut form = Form::new();
            for field in &payload.form_data {
                if !field.enabled || field.key.trim().is_empty() {
                    continue;
                }
                let key = field.key.trim().to_string();
                if field.field_type == "file" {
                    if field.file_base64.is_empty() {
                        continue;
                    }
                    let bytes = BASE64_STANDARD
                        .decode(&field.file_base64)
                        .map_err(|e| format!("Failed to decode file for field '{key}': {e}"))?;
                    let file_name = if field.file_name.trim().is_empty() {
                        "file".to_string()
                    } else {
                        field.file_name.clone()
                    };
                    let mut part = Part::bytes(bytes).file_name(file_name);
                    if !field.mime_type.trim().is_empty() {
                        part = part
                            .mime_str(field.mime_type.trim())
                            .map_err(|e| format!("Invalid MIME type for '{key}': {e}"))?;
                    }
                    form = form.part(key, part);
                } else {
                    form = form.text(key, field.value.clone());
                }
            }
            builder = builder.multipart(form);
        }
        "binary" => {
            if let Some(bin) = &payload.binary_file {
                if !bin.file_base64.is_empty() {
                    let bytes = BASE64_STANDARD
                        .decode(&bin.file_base64)
                        .map_err(|e| format!("Failed to decode binary file: {e}"))?;
                    if !has_header(&payload.headers, "content-type") {
                        let ct = if bin.mime_type.trim().is_empty() {
                            "application/octet-stream"
                        } else {
                            bin.mime_type.trim()
                        };
                        builder = builder.header("Content-Type", ct);
                    }
                    builder = builder.body(bytes);
                }
            }
        }
        other => {
            return Err(format!("Unsupported body type: {other}"));
        }
    }

    let started = Instant::now();
    let response_result = builder.send().await;
    let ttfb_ms = started.elapsed().as_millis() as u64;

    let history_payload = sanitize_payload_for_history(&payload);

    match response_result {
        Ok(res) => {
            let status_code = res.status().as_u16();
            let status_text = res.status().canonical_reason().unwrap_or("").to_string();
            let response_url = res.url().clone();
            let final_url = response_url.to_string();
            let header_bytes = calculate_header_bytes(res.headers());

            let set_cookie_values: Vec<String> = res
                .headers()
                .get_all(reqwest::header::SET_COOKIE)
                .iter()
                .filter_map(|v| v.to_str().ok().map(str::to_string))
                .collect();

            if !set_cookie_values.is_empty() {
                if let Ok(conn) = state.0.lock() {
                    let _ = store_response_set_cookies(
                        &conn,
                        &crypto.0,
                        &set_cookie_values,
                        &response_url,
                    );
                }
            }

            let headers: Vec<HttpHeader> = res
                .headers()
                .iter()
                .map(|(k, v)| HttpHeader {
                    key: k.to_string(),
                    value: v.to_str().unwrap_or("<binary>").to_string(),
                })
                .collect();

            let download_started = Instant::now();
            let bytes = res
                .bytes()
                .await
                .map_err(|e| format!("Failed to read response body: {e}"))?;
            let download_ms = download_started.elapsed().as_millis() as u64;
            let total_ms = started.elapsed().as_millis() as u64;

            let size_bytes = bytes.len();
            let body = String::from_utf8_lossy(&bytes).into_owned();

            let response_payload = HttpResponsePayload {
                status: status_code,
                status_text: status_text.clone(),
                headers,
                body,
                duration_ms: total_ms,
                size_bytes,
                header_bytes,
                timing: Some(ResponseTiming {
                    ttfb_ms,
                    download_ms,
                    total_ms,
                }),
                final_url,
            };

            if payload.save_history {
                if let Ok(conn) = state.0.lock() {
                    let req_json =
                        serde_json::to_string(&history_payload).unwrap_or_else(|_| "{}".into());
                    let res_json = serde_json::to_string(&response_payload).ok();
                    let _ = conn.execute(
                        "INSERT INTO history (id, method, url, status, status_text, duration_ms, size_bytes, request_json, response_json, created_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                        params![
                            next_id("hist"),
                            method_str,
                            parsed_url.to_string(),
                            status_code as i64,
                            status_text,
                            total_ms as i64,
                            size_bytes as i64,
                            req_json,
                            res_json,
                            now_ms(),
                        ],
                    );
                }
            }

            Ok(response_payload)
        }
        Err(err) => {
            let error_message = format_reqwest_error(&err);
            if payload.save_history {
                if let Ok(conn) = state.0.lock() {
                    let req_json =
                        serde_json::to_string(&history_payload).unwrap_or_else(|_| "{}".into());
                    let _ = conn.execute(
                        "INSERT INTO history (id, method, url, status, status_text, duration_ms, size_bytes, request_json, response_json, created_at)
                         VALUES (?1, ?2, ?3, NULL, ?4, ?5, NULL, ?6, NULL, ?7)",
                        params![
                            next_id("hist"),
                            method_str,
                            parsed_url.to_string(),
                            &error_message,
                            ttfb_ms as i64,
                            req_json,
                            now_ms(),
                        ],
                    );
                }
            }
            Err(error_message)
        }
    }
}
