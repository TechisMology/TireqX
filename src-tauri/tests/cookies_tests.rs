use std::path::PathBuf;
use std::{env, fs};
use tireqx_lib::cookies::{
    build_cookie_header, clear_cookies_in_db, cookie_matches_url, delete_cookie_in_db,
    load_cookies, parse_http_date_ms, parse_set_cookie, store_response_set_cookies, upsert_cookie,
};
use tireqx_lib::crypto::SecretCipher;
use tireqx_lib::db::{init_db, next_id};
use tireqx_lib::models::CookieItem;

/// Returns a unique temporary directory path for one cookie jar test.
fn temp_dir(topic: &str) -> PathBuf {
    env::temp_dir().join(format!("tireqx-cookies-{topic}-{}", next_id("t")))
}

/// Ensures `parse_set_cookie` handles RFC 6265 attributes, cross-domain rejection, and expiration.
#[test]
fn parse_set_cookie_handles_attributes_security_and_expiry() {
    let url = reqwest::Url::parse("https://api.example.com/v1/auth/login").unwrap();
    let now = 1_700_000_000_000i64;

    let parsed = parse_set_cookie(
        "session_id=tok_abc123; Domain=.example.com; Path=/v1; Max-Age=3600; Secure; HttpOnly; SameSite=Lax",
        &url,
        now,
    )
    .unwrap();
    assert!(!parsed.expired);
    assert_eq!(parsed.cookie.name, "session_id");
    assert_eq!(parsed.cookie.value, "tok_abc123");
    assert_eq!(parsed.cookie.domain, "example.com");
    assert!(!parsed.cookie.host_only);
    assert_eq!(parsed.cookie.path, "/v1");
    assert!(parsed.cookie.secure);
    assert!(parsed.cookie.http_only);
    assert_eq!(parsed.cookie.same_site, "Lax");
    assert_eq!(parsed.cookie.expires_at, Some(now + 3_600_000));

    // Rejects cross-domain cookie attempt
    assert!(parse_set_cookie("evil=1; Domain=other.com", &url, now).is_none());

    // Max-Age=0 marks cookie as expired
    let cleared = parse_set_cookie("session_id=; Max-Age=0; Path=/v1", &url, now).unwrap();
    assert!(cleared.expired);

    // HTTP date parser parses RFC 1123 GMT dates
    assert!(parse_http_date_ms("Wed, 21 Oct 2026 07:28:00 GMT").unwrap() > now);
}

/// Ensures `cookie_matches_url` and `build_cookie_header` enforce host, path specificity, scheme, and expiry.
#[test]
fn cookie_matching_respects_domain_path_secure_and_expiry() {
    let now = 1_700_000_000_000i64;
    let cookies = vec![
        CookieItem {
            id: "1".into(),
            domain: "example.com".into(),
            path: "/".into(),
            name: "root".into(),
            value: "r".into(),
            expires_at: None,
            secure: false,
            http_only: false,
            same_site: String::new(),
            host_only: false,
            updated_at: now,
        },
        CookieItem {
            id: "2".into(),
            domain: "api.example.com".into(),
            path: "/v1/orders".into(),
            name: "deep".into(),
            value: "d".into(),
            expires_at: Some(now + 60_000),
            secure: true,
            http_only: true,
            same_site: "Strict".into(),
            host_only: true,
            updated_at: now,
        },
        CookieItem {
            id: "3".into(),
            domain: "api.example.com".into(),
            path: "/".into(),
            name: "old".into(),
            value: "x".into(),
            expires_at: Some(now - 1000),
            secure: false,
            http_only: false,
            same_site: String::new(),
            host_only: true,
            updated_at: now,
        },
    ];

    let https_orders = reqwest::Url::parse("https://api.example.com/v1/orders/42").unwrap();
    // Longest path comes first; expired cookie is excluded
    assert_eq!(
        build_cookie_header(&cookies, &https_orders, now),
        Some("deep=d; root=r".to_string())
    );

    // HTTP (non-TLS) excludes `Secure` cookie
    let http_orders = reqwest::Url::parse("http://api.example.com/v1/orders/42").unwrap();
    assert_eq!(build_cookie_header(&cookies, &http_orders, now), Some("root=r".to_string()));
    assert!(!cookie_matches_url(&cookies[1], &http_orders, now));
}

/// Ensures Cookie Jar SQLite persistence encrypts values at rest and supports Set-Cookie upsert/expiry/clear.
#[test]
fn cookie_jar_persists_encrypted_values_and_handles_set_cookie_lifecycle() {
    let dir = temp_dir("sqlite-jar");
    let conn = init_db(&dir).unwrap();
    let cipher = SecretCipher::load_or_create(&dir).unwrap();
    let url = reqwest::Url::parse("https://api.shop.test/login").unwrap();

    let count = store_response_set_cookies(
        &conn,
        &cipher,
        &[
            "sid=s3cret_session_val; Path=/; HttpOnly; Secure".to_string(),
            "theme=dark; Path=/".to_string(),
        ],
        &url,
    )
    .unwrap();
    assert_eq!(count, 2);

    // Verify cookie value is encrypted at rest in SQLite
    let raw_enc: String = conn
        .query_row("SELECT value_enc FROM cookies WHERE name = 'sid'", [], |r| r.get(0))
        .unwrap();
    assert!(SecretCipher::is_encrypted(&raw_enc));
    assert!(!raw_enc.contains("s3cret_session_val"));

    let loaded = load_cookies(&conn, &cipher).unwrap();
    assert_eq!(loaded.len(), 2);
    assert_eq!(loaded.iter().find(|c| c.name == "sid").unwrap().value, "s3cret_session_val");

    // Expiring via Set-Cookie Max-Age=0 deletes the cookie
    store_response_set_cookies(&conn, &cipher, &["sid=; Path=/; Max-Age=0".to_string()], &url)
        .unwrap();
    let after_expire = load_cookies(&conn, &cipher).unwrap();
    assert_eq!(after_expire.len(), 1);
    assert_eq!(after_expire[0].name, "theme");

    // Manual upsert + delete + domain clear
    let manual = upsert_cookie(
        &conn,
        &cipher,
        CookieItem {
            id: String::new(),
            domain: "other.test".into(),
            path: "/".into(),
            name: "csrf".into(),
            value: "token_xyz".into(),
            expires_at: None,
            secure: false,
            http_only: false,
            same_site: "Lax".into(),
            host_only: true,
            updated_at: 0,
        },
    )
    .unwrap();
    assert_eq!(load_cookies(&conn, &cipher).unwrap().len(), 2);

    delete_cookie_in_db(&conn, &manual.id).unwrap();
    assert_eq!(load_cookies(&conn, &cipher).unwrap().len(), 1);

    clear_cookies_in_db(&conn, Some("api.shop.test")).unwrap();
    assert!(load_cookies(&conn, &cipher).unwrap().is_empty());

    drop(conn);
    let _ = fs::remove_dir_all(&dir);
}
