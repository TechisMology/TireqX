use reqwest::header::{HeaderMap, HeaderName, HeaderValue};
use tireqx_lib::commands::http::{
    calculate_header_bytes, has_header, is_sensitive_header, parse_and_validate_url,
    sanitize_payload_for_history,
};
use tireqx_lib::models::{AuthConfig, BinaryFilePayload, FormDataRow, HttpRequestPayload, KeyValueRow};

/// Builds a minimal `HttpRequestPayload` fixture for testing history sanitization.
fn sample_payload() -> HttpRequestPayload {
    HttpRequestPayload {
        method: "POST".into(),
        url: "https://api.example.com/v1/login".into(),
        params: Vec::new(),
        headers: vec![
            KeyValueRow {
                id: "1".into(),
                enabled: true,
                key: "Authorization".into(),
                value: "Bearer super-secret".into(),
                description: String::new(),
            },
            KeyValueRow {
                id: "2".into(),
                enabled: true,
                key: "X-API-Key".into(),
                value: "key-123".into(),
                description: String::new(),
            },
            KeyValueRow {
                id: "3".into(),
                enabled: true,
                key: "Accept".into(),
                value: "application/json".into(),
                description: String::new(),
            },
        ],
        body_type: "none".into(),
        body_content: String::new(),
        raw_content_type: "text/plain".into(),
        form_data: vec![FormDataRow {
            id: "f1".into(),
            enabled: true,
            key: "avatar".into(),
            field_type: "file".into(),
            value: String::new(),
            file_name: "big.bin".into(),
            mime_type: "application/octet-stream".into(),
            file_size: 3_000_000,
            file_base64: "A".repeat(2 * 1024 * 1024 + 10),
            description: String::new(),
        }],
        url_encoded: Vec::new(),
        binary_file: Some(BinaryFilePayload {
            file_name: "small.bin".into(),
            mime_type: "application/octet-stream".into(),
            file_size: 16,
            file_base64: "AQID".into(),
        }),
        auth: AuthConfig {
            auth_type: "bearer".into(),
            token: "jwt-token-xyz".into(),
            username: "admin".into(),
            password: "secret-password".into(),
            api_key_name: "X-Key".into(),
            api_key_value: "secret-api-key".into(),
            api_key_in: "header".into(),
        },
        timeout_ms: Some(15_000),
        verify_ssl: true,
        follow_redirects: true,
        max_redirects: 10,
        user_agent: Some("TireqX/0.1.0".into()),
        save_history: true,
    }
}

/// Ensures `parse_and_validate_url` auto-prefixes `http://`, accepts valid HTTP(S)/IPv6 URLs, and rejects invalid inputs.
#[test]
fn url_validation_handles_valid_and_invalid_inputs() {
    let prefixed = parse_and_validate_url("localhost:3000/api/health").expect("should prefix http");
    assert_eq!(prefixed.as_str(), "http://localhost:3000/api/health");

    let https = parse_and_validate_url("https://api.example.com/users?page=1").expect("valid https");
    assert_eq!(https.scheme(), "https");

    let ipv6 = parse_and_validate_url("http://[::1]:8080/ping").expect("valid IPv6");
    assert_eq!(ipv6.host_str(), Some("[::1]"));

    assert!(parse_and_validate_url("ftp://example.com/file").is_err());
    assert!(parse_and_validate_url("as;aks;a").is_err());
    assert!(parse_and_validate_url("http://bad..host.com").is_err());
}

/// Ensures `sanitize_payload_for_history` redacts sensitive headers/auth fields and strips oversized base64 blobs.
#[test]
fn history_sanitization_redacts_secrets_and_strips_large_blobs() {
    let sanitized = sanitize_payload_for_history(&sample_payload());

    assert_eq!(sanitized.headers[0].value, "[REDACTED]");
    assert_eq!(sanitized.headers[1].value, "[REDACTED]");
    assert_eq!(sanitized.headers[2].value, "application/json");

    assert_eq!(sanitized.auth.token, "[REDACTED]");
    assert_eq!(sanitized.auth.password, "[REDACTED]");
    assert_eq!(sanitized.auth.api_key_value, "[REDACTED]");
    assert_eq!(sanitized.auth.username, "admin");

    assert!(sanitized.form_data[0].file_base64.is_empty());
    assert_eq!(sanitized.binary_file.as_ref().unwrap().file_base64, "AQID");
}

/// Ensures `is_sensitive_header`, `has_header`, and `calculate_header_bytes` behave accurately.
#[test]
fn header_helpers_match_case_insensitively_and_measure_wire_bytes() {
    assert!(is_sensitive_header("  Authorization "));
    assert!(is_sensitive_header("x-api-key"));
    assert!(is_sensitive_header("Cookie"));
    assert!(!is_sensitive_header("Content-Type"));

    let rows = vec![
        KeyValueRow {
            id: "1".into(),
            enabled: true,
            key: "Content-Type".into(),
            value: "application/json".into(),
            description: String::new(),
        },
        KeyValueRow {
            id: "2".into(),
            enabled: false,
            key: "Authorization".into(),
            value: "Bearer hidden".into(),
            description: String::new(),
        },
    ];
    assert!(has_header(&rows, "content-type"));
    assert!(!has_header(&rows, "authorization"));

    let mut map = HeaderMap::new();
    map.insert(
        HeaderName::from_static("content-type"),
        HeaderValue::from_static("text/plain"),
    );
    // "content-type" (12) + ": " (2) + "text/plain" (10) + "\r\n" (2) = 26
    assert_eq!(calculate_header_bytes(&map), 26);
}
