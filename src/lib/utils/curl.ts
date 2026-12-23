import type { WorkspaceTab } from '$lib/stores/requests';
import type { AppSettings } from '$lib/stores/settings';
import { buildUrlWithParams, stripQueryFromUrl } from '$lib/utils/url';

/**
 * Escapes a string for safe inclusion inside POSIX single-quoted shell arguments.
 * @param {string} value - Raw argument string.
 * @returns {string} Shell-safe single-quoted string.
 */
function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Replaces `{{variable}}` tokens using the provided environment map while preserving unknown tokens.
 * @param {string} text - Input template string.
 * @param {Record<string, string>} vars - Active environment variable lookup map.
 * @returns {string} Substituted string.
 */
function substituteVars(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key) =>
    key in vars ? vars[key] : match
  );
}

/**
 * Encodes a UTF-8 string into Base64 for HTTP Basic Authorization headers.
 * @param {string} input - Plain `username:password` credential string.
 * @returns {string} Base64-encoded credential token.
 */
function encodeBasicAuth(input: string): string {
  try {
    const bytes = new TextEncoder().encode(input);
    let binary = '';
    for (const b of bytes) {
      binary += String.fromCharCode(b);
    }
    return btoa(binary);
  } catch {
    return btoa(input);
  }
}

/**
 * Checks whether an enabled header with the given case-insensitive name already exists.
 * @param {Array<{ key: string; value: string }>} headers - Prepared request header entries.
 * @param {string} name - Header name to test.
 * @returns {boolean} True when a matching header is already present.
 */
function hasHeaderName(headers: Array<{ key: string; value: string }>, name: string): boolean {
  const target = name.toLowerCase();
  return headers.some((h) => h.key.toLowerCase() === target);
}

/**
 * Resolves the active request tab's full URL including environment variables, enabled query params, and query API keys.
 * @param {WorkspaceTab} tab - Active request workspace tab.
 * @param {Record<string, string>} envVars - Enabled key-value map from the active environment.
 * @returns {string} Resolved full URL string.
 */
export function buildResolvedRequestUrl(
  tab: WorkspaceTab,
  envVars: Record<string, string>
): string {
  const resolvedParams = tab.params
    .filter((p) => p.enabled && p.key.trim() !== '')
    .map((p) => ({
      ...p,
      key: substituteVars(p.key.trim(), envVars),
      value: substituteVars(p.value, envVars)
    }));

  if (tab.auth.authType === 'api-key' && tab.auth.apiKeyIn === 'query' && tab.auth.apiKeyName.trim()) {
    resolvedParams.push({
      id: 'auth-query',
      enabled: true,
      key: substituteVars(tab.auth.apiKeyName.trim(), envVars),
      value: substituteVars(tab.auth.apiKeyValue, envVars),
      description: ''
    });
  }

  const baseUrl = substituteVars(stripQueryFromUrl(tab.url).trim(), envVars);
  return buildUrlWithParams(baseUrl, resolvedParams);
}

/**
 * Generates a POSIX-compatible `curl` command representing the active request tab.
 * Includes resolved environment variables, query params, headers, auth, body payload, and SSL/redirect flags.
 * @param {WorkspaceTab} tab - Active request workspace tab.
 * @param {Record<string, string>} envVars - Enabled key-value map from the active environment.
 * @param {AppSettings} globalSettings - Global application HTTP settings for fallback values.
 * @returns {string} Multi-line formatted `curl` command string.
 */
export function generateCurlCommand(
  tab: WorkspaceTab,
  envVars: Record<string, string>,
  globalSettings: AppSettings
): string {
  const parts: string[] = ['curl'];

  const effectiveVerifySsl = tab.settings?.verifySsl ?? globalSettings.verifySsl;
  const effectiveFollowRedirects = tab.settings?.followRedirects ?? globalSettings.followRedirects;
  const effectiveUserAgent = tab.settings?.userAgent ?? globalSettings.userAgent;

  if (!effectiveVerifySsl) {
    parts.push('-k');
  }
  if (effectiveFollowRedirects) {
    parts.push('-L');
  }
  if (tab.method !== 'GET') {
    parts.push(`-X ${tab.method}`);
  }

  const fullUrl = buildResolvedRequestUrl(tab, envVars) || 'http://localhost';
  parts.push(shellQuote(fullUrl));

  const headers: Array<{ key: string; value: string }> = tab.headers
    .filter((h) => h.enabled && h.key.trim() !== '')
    .map((h) => ({
      key: substituteVars(h.key.trim(), envVars),
      value: substituteVars(h.value, envVars)
    }));

  // Apply Auth headers if not explicitly overridden
  if (tab.auth.authType === 'bearer') {
    const token = substituteVars(tab.auth.token, envVars).trim();
    if (token && !hasHeaderName(headers, 'authorization')) {
      headers.push({ key: 'Authorization', value: `Bearer ${token}` });
    }
  } else if (tab.auth.authType === 'basic') {
    const username = substituteVars(tab.auth.username, envVars);
    const password = substituteVars(tab.auth.password, envVars);
    if ((username || password) && !hasHeaderName(headers, 'authorization')) {
      headers.push({
        key: 'Authorization',
        value: `Basic ${encodeBasicAuth(`${username}:${password}`)}`
      });
    }
  } else if (tab.auth.authType === 'api-key' && tab.auth.apiKeyIn === 'header') {
    const keyName = substituteVars(tab.auth.apiKeyName, envVars).trim();
    const keyVal = substituteVars(tab.auth.apiKeyValue, envVars);
    if (keyName && !hasHeaderName(headers, keyName)) {
      headers.push({ key: keyName, value: keyVal });
    }
  }

  // Default Content-Type for body modes when not explicitly specified
  if (tab.bodyType === 'json' && !hasHeaderName(headers, 'content-type')) {
    headers.push({ key: 'Content-Type', value: 'application/json' });
  } else if (tab.bodyType === 'raw' && !hasHeaderName(headers, 'content-type')) {
    headers.push({ key: 'Content-Type', value: tab.rawContentType || 'text/plain' });
  } else if (tab.bodyType === 'x-www-form-urlencoded' && !hasHeaderName(headers, 'content-type')) {
    headers.push({ key: 'Content-Type', value: 'application/x-www-form-urlencoded' });
  } else if (
    tab.bodyType === 'binary' &&
    tab.binaryFile &&
    !hasHeaderName(headers, 'content-type')
  ) {
    headers.push({
      key: 'Content-Type',
      value: tab.binaryFile.mimeType || 'application/octet-stream'
    });
  }

  if (effectiveUserAgent.trim() && !hasHeaderName(headers, 'user-agent')) {
    headers.push({ key: 'User-Agent', value: effectiveUserAgent.trim() });
  }

  const lines: string[] = [parts.join(' ')];

  for (const h of headers) {
    if (tab.bodyType === 'form-data' && h.key.toLowerCase() === 'content-type') {
      continue;
    }
    lines.push(`  -H ${shellQuote(`${h.key}: ${h.value}`)}`);
  }

  if (tab.bodyType === 'json' || tab.bodyType === 'raw') {
    const body = substituteVars(tab.bodyContent, envVars);
    if (body) {
      lines.push(`  --data-raw ${shellQuote(body)}`);
    }
  } else if (tab.bodyType === 'x-www-form-urlencoded') {
    for (const row of tab.urlEncoded) {
      if (!row.enabled || !row.key.trim()) continue;
      const k = substituteVars(row.key.trim(), envVars);
      const v = substituteVars(row.value, envVars);
      lines.push(`  --data-urlencode ${shellQuote(`${k}=${v}`)}`);
    }
  } else if (tab.bodyType === 'form-data') {
    for (const row of tab.formData) {
      if (!row.enabled || !row.key.trim()) continue;
      const k = substituteVars(row.key.trim(), envVars);
      if (row.fieldType === 'file') {
        const fileName = row.fileName || 'path/to/file';
        lines.push(`  -F ${shellQuote(`${k}=@${fileName}`)}`);
      } else {
        const v = substituteVars(row.value, envVars);
        lines.push(`  -F ${shellQuote(`${k}=${v}`)}`);
      }
    }
  } else if (tab.bodyType === 'binary' && tab.binaryFile) {
    const fileName = tab.binaryFile.fileName || 'path/to/file';
    lines.push(`  --data-binary ${shellQuote(`@${fileName}`)}`);
  }

  return lines.join(' \\\n');
}
