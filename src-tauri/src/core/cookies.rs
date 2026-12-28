//! Local encrypted HTTP Cookie Jar with RFC 6265 domain/path matching and `Set-Cookie` parsing.

use super::crypto::SecretCipher;
use super::db::{next_id, now_ms};
use super::models::CookieItem;
use rusqlite::{params, Connection};

/// Parsed result of a single HTTP `Set-Cookie` header.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedSetCookie {
    pub cookie: CookieItem,
    pub expired: bool,
}

/// Normalizes a cookie domain by trimming whitespace, stripping leading dots, and lowercasing.
pub fn normalize_domain(raw: &str) -> String {
    raw.trim().trim_start_matches('.').to_ascii_lowercase()
}

/// Computes the default RFC 6265 cookie path for a request URL path.
pub fn default_path_for_url(url_path: &str) -> String {
    if url_path.is_empty() || !url_path.starts_with('/') {
        return "/".to_string();
    }
    match url_path.rfind('/') {
        Some(0) | None => "/".to_string(),
        Some(idx) => url_path[..idx].to_string(),
    }
}

/// Parses an HTTP date string (RFC 1123 `Wed, 21 Oct 2026 07:28:00 GMT` or RFC 850) to UNIX milliseconds.
pub fn parse_http_date_ms(raw: &str) -> Option<i64> {
    let cleaned = raw.trim().replace('-', " ");
    let parts: Vec<&str> = cleaned.split_whitespace().collect();
    // Expect e.g. ["Wed,", "21", "Oct", "2026", "07:28:00", "GMT"]
    let (day_str, month_str, year_str, time_str) = if parts.len() >= 5 && parts[0].ends_with(',') {
        (parts[1], parts[2], parts[3], parts[4])
    } else if parts.len() >= 4 {
        (parts[0], parts[1], parts[2], parts[3])
    } else {
        return None;
    };

    let day: i64 = day_str.parse().ok()?;
    let month: i64 = match month_str.to_ascii_lowercase().as_str() {
        "jan" => 1,
        "feb" => 2,
        "mar" => 3,
        "apr" => 4,
        "may" => 5,
        "jun" => 6,
        "jul" => 7,
        "aug" => 8,
        "sep" => 9,
        "oct" => 10,
        "nov" => 11,
        "dec" => 12,
        _ => return None,
    };
    let mut year: i64 = year_str.parse().ok()?;
    if year < 100 {
        year += if year >= 70 { 1900 } else { 2000 };
    }
    let time_parts: Vec<&str> = time_str.split(':').collect();
    if time_parts.len() != 3 {
        return None;
    }
    let hour: i64 = time_parts[0].parse().ok()?;
    let min: i64 = time_parts[1].parse().ok()?;
    let sec: i64 = time_parts[2].parse().ok()?;

    if !(1..=31).contains(&day) || hour > 23 || min > 59 || sec > 60 {
        return None;
    }

    // Howard Hinnant's civil-from-days inverse algorithm (UTC days since 1970-01-01).
    let adj_year = if month <= 2 { year - 1 } else { year };
    let era = if adj_year >= 0 { adj_year } else { adj_year - 399 } / 400;
    let yoe = adj_year - era * 400;
    let m_adj = if month > 2 { month - 3 } else { month + 9 };
    let doy = (153 * m_adj + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146097 + doe - 719468;
    let total_secs = days * 86_400 + hour * 3_600 + min * 60 + sec;
    Some(total_secs * 1000)
}

/// Checks whether a `Domain` attribute is valid for the given request host (prevents cross-domain cookies).
fn domain_matches_host(request_host: &str, cookie_domain: &str) -> bool {
    if request_host == cookie_domain {
        return true;
    }
    request_host.ends_with(&format!(".{cookie_domain}"))
}

/// Checks whether a request path matches a cookie path according to RFC 6265 section 5.1.4.
fn path_matches(request_path: &str, cookie_path: &str) -> bool {
    let req_path = if request_path.is_empty() { "/" } else { request_path };
    if req_path == cookie_path || cookie_path == "/" {
        return true;
    }
    if req_path.starts_with(cookie_path) {
        if cookie_path.ends_with('/') {
            return true;
        }
        return req_path.as_bytes().get(cookie_path.len()) == Some(&b'/');
    }
    false
}

/// Parses a `Set-Cookie` header value in the context of `request_url`.
pub fn parse_set_cookie(
    header_value: &str,
    request_url: &reqwest::Url,
    current_ms: i64,
) -> Option<ParsedSetCookie> {
    let host = request_url.host_str()?.to_ascii_lowercase();
    let mut parts = header_value.split(';');
    let name_val = parts.next()?.trim();
    let (raw_name, raw_val) = name_val.split_once('=')?;
    let name = raw_name.trim();
    if name.is_empty() {
        return None;
    }
    let value = raw_val.trim().to_string();

    let mut domain = host.clone();
    let mut host_only = true;
    let mut path = default_path_for_url(request_url.path());
    let mut expires_at: Option<i64> = None;
    let mut max_age_seen = false;
    let mut expired = false;
    let mut secure = false;
    let mut http_only = false;
    let mut same_site = String::new();

    for attr in parts {
        let trimmed = attr.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once('=') {
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim();
            match key.as_str() {
                "domain" => {
                    let norm = normalize_domain(val);
                    if !norm.is_empty() {
                        if !domain_matches_host(&host, &norm) {
                            return None;
                        }
                        domain = norm;
                        host_only = false;
                    }
                }
                "path" => {
                    if val.starts_with('/') {
                        path = val.to_string();
                    }
                }
                "max-age" => {
                    if let Ok(secs) = val.parse::<i64>() {
                        max_age_seen = true;
                        if secs <= 0 {
                            expired = true;
                            expires_at = Some(0);
                        } else {
                            expired = false;
                            expires_at = Some(current_ms.saturating_add(secs.saturating_mul(1000)));
                        }
                    }
                }
                "expires" => {
                    // RFC 6265: Max-Age takes precedence over Expires.
                    if !max_age_seen {
                        if let Some(ts) = parse_http_date_ms(val) {
                            expires_at = Some(ts);
                            expired = ts <= current_ms;
                        }
                    }
                }
                "samesite" => {
                    same_site = val.to_string();
                }
                _ => {}
            }
        } else {
            match trimmed.to_ascii_lowercase().as_str() {
                "secure" => secure = true,
                "httponly" => http_only = true,
                _ => {}
            }
        }
    }

    Some(ParsedSetCookie {
        cookie: CookieItem {
            id: String::new(),
            domain,
            path,
            name: name.to_string(),
            value,
            expires_at,
            secure,
            http_only,
            same_site,
            host_only,
            updated_at: current_ms,
        },
        expired,
    })
}

/// Returns `true` when `cookie` is valid, unexpired, and matches `url` (host, path, and scheme).
pub fn cookie_matches_url(cookie: &CookieItem, url: &reqwest::Url, current_ms: i64) -> bool {
    if let Some(exp) = cookie.expires_at {
        if exp <= current_ms {
            return false;
        }
    }
    if cookie.secure && url.scheme() != "https" {
        return false;
    }
    let Some(host) = url.host_str().map(|h| h.to_ascii_lowercase()) else {
        return false;
    };
    let domain = normalize_domain(&cookie.domain);
    let host_ok = if cookie.host_only {
        host == domain
    } else {
        domain_matches_host(&host, &domain)
    };
    if !host_ok {
        return false;
    }
    path_matches(url.path(), &cookie.path)
}

/// Builds the outbound `Cookie` header value for `url` from stored cookies, longest-path first.
pub fn build_cookie_header(
    cookies: &[CookieItem],
    url: &reqwest::Url,
    current_ms: i64,
) -> Option<String> {
    let mut matching: Vec<&CookieItem> = cookies
        .iter()
        .filter(|c| cookie_matches_url(c, url, current_ms))
        .collect();
    if matching.is_empty() {
        return None;
    }
    matching.sort_by(|a, b| b.path.len().cmp(&a.path.len()).then_with(|| a.name.cmp(&b.name)));
    let header = matching
        .into_iter()
        .map(|c| format!("{}={}", c.name, c.value))
        .collect::<Vec<_>>()
        .join("; ");
    if header.is_empty() {
        None
    } else {
        Some(header)
    }
}

/// Loads all non-expired cookies from SQLite and decrypts their values.
pub fn load_cookies(conn: &Connection, cipher: &SecretCipher) -> Result<Vec<CookieItem>, String> {
    let current = now_ms();
    let _ = conn.execute(
        "DELETE FROM cookies WHERE expires_at IS NOT NULL AND expires_at <= ?1",
        params![current],
    );

    let mut stmt = conn
        .prepare(
            "SELECT id, domain, path, name, value_enc, expires_at, secure, http_only, same_site, host_only, updated_at
             FROM cookies ORDER BY domain ASC, path ASC, name ASC",
        )
        .map_err(|e| format!("Failed to prepare cookies query: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            let value_raw: String = row.get(4)?;
            let value = cipher
                .decrypt_if_needed(&value_raw)
                .unwrap_or_default();
            Ok(CookieItem {
                id: row.get(0)?,
                domain: row.get(1)?,
                path: row.get(2)?,
                name: row.get(3)?,
                value,
                expires_at: row.get(5)?,
                secure: row.get::<_, i64>(6)? != 0,
                http_only: row.get::<_, i64>(7)? != 0,
                same_site: row.get(8)?,
                host_only: row.get::<_, i64>(9)? != 0,
                updated_at: row.get(10)?,
            })
        })
        .map_err(|e| format!("Failed to query cookies: {e}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read cookie rows: {e}"))?;

    Ok(rows)
}

/// Inserts or updates a cookie in SQLite, encrypting its value with AES-256-GCM.
pub fn upsert_cookie(
    conn: &Connection,
    cipher: &SecretCipher,
    mut cookie: CookieItem,
) -> Result<CookieItem, String> {
    cookie.domain = normalize_domain(&cookie.domain);
    cookie.name = cookie.name.trim().to_string();
    cookie.path = if cookie.path.trim().is_empty() {
        "/".to_string()
    } else if cookie.path.starts_with('/') {
        cookie.path.trim().to_string()
    } else {
        format!("/{}", cookie.path.trim())
    };
    if cookie.domain.is_empty() {
        return Err("Cookie domain cannot be empty".to_string());
    }
    if cookie.name.is_empty() {
        return Err("Cookie name cannot be empty".to_string());
    }

    if cookie.id.trim().is_empty() {
        cookie.id = next_id("ck");
    }
    cookie.updated_at = now_ms();
    let value_enc = cipher.encrypt(&cookie.value)?;

    conn.execute(
        "INSERT INTO cookies (id, domain, path, name, value_enc, expires_at, secure, http_only, same_site, host_only, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
         ON CONFLICT(domain, path, name) DO UPDATE SET
           value_enc = excluded.value_enc,
           expires_at = excluded.expires_at,
           secure = excluded.secure,
           http_only = excluded.http_only,
           same_site = excluded.same_site,
           host_only = excluded.host_only,
           updated_at = excluded.updated_at",
        params![
            cookie.id,
            cookie.domain,
            cookie.path,
            cookie.name,
            value_enc,
            cookie.expires_at,
            if cookie.secure { 1 } else { 0 },
            if cookie.http_only { 1 } else { 0 },
            cookie.same_site,
            if cookie.host_only { 1 } else { 0 },
            cookie.updated_at,
        ],
    )
    .map_err(|e| format!("Failed to save cookie: {e}"))?;

    // Return the canonical row ID in case ON CONFLICT updated an existing row.
    let stored_id: String = conn
        .query_row(
            "SELECT id FROM cookies WHERE domain = ?1 AND path = ?2 AND name = ?3",
            params![cookie.domain, cookie.path, cookie.name],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| cookie.id.clone());
    cookie.id = stored_id;

    Ok(cookie)
}

/// Deletes a single cookie by its identifier.
pub fn delete_cookie_in_db(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM cookies WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete cookie: {e}"))?;
    Ok(())
}

/// Clears either all stored cookies (`domain = None`) or all cookies belonging to `domain`.
pub fn clear_cookies_in_db(conn: &Connection, domain: Option<&str>) -> Result<(), String> {
    match domain.map(normalize_domain).filter(|d| !d.is_empty()) {
        Some(dom) => {
            conn.execute("DELETE FROM cookies WHERE domain = ?1", params![dom])
                .map_err(|e| format!("Failed to clear cookies for domain '{dom}': {e}"))?;
        }
        None => {
            conn.execute("DELETE FROM cookies", [])
                .map_err(|e| format!("Failed to clear all cookies: {e}"))?;
        }
    }
    Ok(())
}

/// Stores or removes cookies received in HTTP `Set-Cookie` response headers for `request_url`.
pub fn store_response_set_cookies(
    conn: &Connection,
    cipher: &SecretCipher,
    set_cookie_values: &[String],
    request_url: &reqwest::Url,
) -> Result<usize, String> {
    let current = now_ms();
    let mut changed = 0usize;

    for raw in set_cookie_values {
        let Some(parsed) = parse_set_cookie(raw, request_url, current) else {
            continue;
        };
        if parsed.expired {
            conn.execute(
                "DELETE FROM cookies WHERE domain = ?1 AND path = ?2 AND name = ?3",
                params![parsed.cookie.domain, parsed.cookie.path, parsed.cookie.name],
            )
            .map_err(|e| format!("Failed to expire cookie: {e}"))?;
            changed += 1;
        } else {
            upsert_cookie(conn, cipher, parsed.cookie)?;
            changed += 1;
        }
    }

    Ok(changed)
}
