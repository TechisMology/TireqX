import type {
  AuthConfig,
  BodyType,
  FormDataRow,
  KeyValueRow,
  RequestSettings
} from '$lib/services/tauri';
import {
  defaultAuthConfig,
  defaultRequestSettings,
  HTTP_METHODS,
  type HttpMethod
} from '$lib/stores/requests';
import { stripQueryFromUrl, syncParamsFromUrl } from '$lib/utils/url';

export interface ParsedCurlRequest {
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValueRow[];
  headers: KeyValueRow[];
  bodyType: BodyType;
  bodyContent: string;
  rawContentType: string;
  formData: FormDataRow[];
  urlEncoded: KeyValueRow[];
  auth: AuthConfig;
  settings: RequestSettings;
}

/**
 * Generates a unique local row ID for parsed cURL headers, params, and body rows.
 * @returns {string} Unique row identifier.
 */
function makeRowId(): string {
  return `curl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Checks whether a pasted string looks like a `curl` command invocation.
 * @param {string} raw - Raw clipboard or input text.
 * @returns {boolean} True when the trimmed text starts with `curl` followed by whitespace.
 */
export function isCurlCommand(raw: string): boolean {
  return /^\s*curl(?:\.exe)?(?:\s+|$)/i.test(raw) && raw.trim().length > 5;
}

/**
 * Tokenizes a POSIX or Windows CMD `curl` command line into shell arguments.
 * Supports single quotes, double quotes, ANSI-C `$'...'` strings, and line continuations (`\` / `^`).
 * @param {string} raw - Raw multi-line or single-line cURL command text.
 * @returns {string[]} Extracted argument tokens.
 */
export function tokenizeShellCommand(raw: string): string[] {
  // Collapse POSIX (`\`) and Windows CMD (`^`) line continuations.
  const normalized = raw
    .replace(/\\\r?\n/g, ' ')
    .replace(/\^\r?\n/g, ' ')
    .trim();

  const tokens: string[] = [];
  let current = '';
  let hasToken = false;
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];

    if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = '';
        hasToken = false;
      }
      i += 1;
      continue;
    }

    // ANSI-C quoting: $'...'
    if (ch === '$' && normalized[i + 1] === "'") {
      hasToken = true;
      i += 2;
      while (i < normalized.length && normalized[i] !== "'") {
        if (normalized[i] === '\\' && i + 1 < normalized.length) {
          const esc = normalized[i + 1];
          if (esc === 'n') current += '\n';
          else if (esc === 'r') current += '\r';
          else if (esc === 't') current += '\t';
          else current += esc;
          i += 2;
        } else {
          current += normalized[i];
          i += 1;
        }
      }
      if (i < normalized.length && normalized[i] === "'") i += 1;
      continue;
    }

    // Single quotes: literal until closing '
    if (ch === "'") {
      hasToken = true;
      i += 1;
      while (i < normalized.length && normalized[i] !== "'") {
        current += normalized[i];
        i += 1;
      }
      if (i < normalized.length && normalized[i] === "'") i += 1;
      continue;
    }

    // Double quotes: allow escaped ", \, $, `
    if (ch === '"') {
      hasToken = true;
      i += 1;
      while (i < normalized.length && normalized[i] !== '"') {
        if (normalized[i] === '\\' && i + 1 < normalized.length) {
          const next = normalized[i + 1];
          if (next === '"' || next === '\\' || next === '$' || next === '`') {
            current += next;
            i += 2;
          } else {
            current += normalized[i];
            i += 1;
          }
        } else {
          current += normalized[i];
          i += 1;
        }
      }
      if (i < normalized.length && normalized[i] === '"') i += 1;
      continue;
    }

    // Unquoted backslash escape
    if (ch === '\\' && i + 1 < normalized.length) {
      hasToken = true;
      current += normalized[i + 1];
      i += 2;
      continue;
    }

    hasToken = true;
    current += ch;
    i += 1;
  }

  if (hasToken) {
    tokens.push(current);
  }

  return tokens;
}

/**
 * Decodes a Base64 UTF-8 string safely in both browser and Bun test environments.
 * @param {string} b64 - Base64-encoded string.
 * @returns {string | null} Decoded UTF-8 string, or `null` if invalid.
 */
function safeBase64Decode(b64: string): string | null {
  try {
    if (typeof atob === 'function') {
      return atob(b64.trim());
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Parses `key=value&k2=v2` urlencoded payload segments into `KeyValueRow[]`.
 * @param {string[]} parts - Raw urlencoded data chunks.
 * @returns {KeyValueRow[]} Decoded key-value rows.
 */
function parseUrlEncodedParts(parts: string[]): KeyValueRow[] {
  const rows: KeyValueRow[] = [];
  for (const part of parts) {
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const eqIdx = pair.indexOf('=');
      const rawKey = eqIdx >= 0 ? pair.slice(0, eqIdx) : pair;
      const rawVal = eqIdx >= 0 ? pair.slice(eqIdx + 1) : '';
      const decode = (s: string) => {
        try {
          return decodeURIComponent(s.replace(/\+/g, ' '));
        } catch {
          return s;
        }
      };
      rows.push({
        id: makeRowId(),
        enabled: true,
        key: decode(rawKey),
        value: decode(rawVal),
        description: ''
      });
    }
  }
  return rows;
}

/**
 * Derives a clean default request name from the parsed URL path.
 * @param {string} url - Target request URL.
 * @param {HttpMethod} method - Resolved HTTP method.
 * @returns {string} Suggested display name.
 */
function suggestNameFromUrl(url: string, method: HttpMethod): string {
  const stripped = stripQueryFromUrl(url).replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (!stripped) return `${method} Request`;
  const segments = stripped.split('/').filter(Boolean);
  if (segments.length <= 1) return stripped.slice(0, 40);
  return segments.slice(-2).join('/').slice(0, 40);
}

/**
 * Parses a `curl` command string into a structured TireqX request draft (method, URL, params,
 * headers, authorization, body, and request settings).
 * @param {string} raw - Raw `curl` command text.
 * @returns {ParsedCurlRequest} Parsed TireqX request configuration.
 */
export function parseCurlCommand(raw: string): ParsedCurlRequest {
  const tokens = tokenizeShellCommand(raw);
  if (tokens.length === 0 || !/^curl(?:\.exe)?$/i.test(tokens[0])) {
    throw new Error('Input must start with a valid `curl` command.');
  }

  let explicitMethod: HttpMethod | null = null;
  let forceGet = false;
  let rawUrl = '';
  const headers: KeyValueRow[] = [];
  const dataEntries: Array<{ value: string; urlEncoded: boolean }> = [];
  const formFields: FormDataRow[] = [];
  let auth = defaultAuthConfig();
  const settings = defaultRequestSettings();

  const normalizeMethodToken = (val: string): HttpMethod => {
    const upper = val.trim().toUpperCase();
    if (upper === 'DEL') return 'DELETE';
    if ((HTTP_METHODS as string[]).includes(upper)) return upper as HttpMethod;
    return 'GET';
  };

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = () => (i + 1 < tokens.length ? tokens[++i] : '');

    if (tok === '-X' || tok === '--request') {
      explicitMethod = normalizeMethodToken(next());
    } else if (/^-X[A-Za-z]+$/.test(tok)) {
      explicitMethod = normalizeMethodToken(tok.slice(2));
    } else if (tok === '-I' || tok === '--head') {
      explicitMethod = 'HEAD';
    } else if (tok === '-G' || tok === '--get') {
      forceGet = true;
    } else if (tok === '--url') {
      rawUrl = next();
    } else if (tok === '-H' || tok === '--header') {
      const line = next();
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const key = line.slice(0, colonIdx).trim();
        const value = line.slice(colonIdx + 1).trim();
        const lowerKey = key.toLowerCase();

        if (lowerKey === 'authorization' && auth.authType === 'none') {
          if (/^bearer\s+/i.test(value)) {
            auth = defaultAuthConfig({
              authType: 'bearer',
              token: value.replace(/^bearer\s+/i, '').trim()
            });
            continue;
          }
          if (/^basic\s+/i.test(value)) {
            const decoded = safeBase64Decode(value.replace(/^basic\s+/i, '').trim());
            if (decoded !== null) {
              const sep = decoded.indexOf(':');
              auth = defaultAuthConfig({
                authType: 'basic',
                username: sep >= 0 ? decoded.slice(0, sep) : decoded,
                password: sep >= 0 ? decoded.slice(sep + 1) : ''
              });
              continue;
            }
          }
        }

        headers.push({ id: makeRowId(), enabled: true, key, value, description: '' });
      }
    } else if (tok === '-u' || tok === '--user') {
      const creds = next();
      const sep = creds.indexOf(':');
      auth = defaultAuthConfig({
        authType: 'basic',
        username: sep >= 0 ? creds.slice(0, sep) : creds,
        password: sep >= 0 ? creds.slice(sep + 1) : ''
      });
    } else if (tok === '-b' || tok === '--cookie') {
      const cookieVal = next();
      if (cookieVal) {
        headers.push({ id: makeRowId(), enabled: true, key: 'Cookie', value: cookieVal, description: '' });
      }
    } else if (tok === '-A' || tok === '--user-agent') {
      const ua = next();
      if (ua) {
        headers.push({ id: makeRowId(), enabled: true, key: 'User-Agent', value: ua, description: '' });
      }
    } else if (tok === '-e' || tok === '--referer') {
      const referer = next();
      if (referer) {
        headers.push({ id: makeRowId(), enabled: true, key: 'Referer', value: referer, description: '' });
      }
    } else if (
      tok === '-d' ||
      tok === '--data' ||
      tok === '--data-raw' ||
      tok === '--data-binary' ||
      tok === '--data-ascii'
    ) {
      dataEntries.push({ value: next(), urlEncoded: false });
    } else if (tok === '--data-urlencode') {
      dataEntries.push({ value: next(), urlEncoded: true });
    } else if (tok === '-F' || tok === '--form' || tok === '--form-string') {
      const entry = next();
      const eqIdx = entry.indexOf('=');
      if (eqIdx > 0) {
        const key = entry.slice(0, eqIdx).trim();
        const rawVal = entry.slice(eqIdx + 1);
        const isFile = tok !== '--form-string' && rawVal.startsWith('@');
        formFields.push({
          id: makeRowId(),
          enabled: true,
          key,
          fieldType: isFile ? 'file' : 'text',
          value: isFile ? '' : rawVal,
          fileName: isFile ? rawVal.slice(1).split(';')[0] : '',
          mimeType: '',
          fileSize: 0,
          fileBase64: '',
          description: ''
        });
      }
    } else if (tok === '-k' || tok === '--insecure') {
      settings.verifySsl = false;
    } else if (tok === '-L' || tok === '--location') {
      settings.followRedirects = true;
    } else if (tok === '-m' || tok === '--max-time') {
      const seconds = Number(next());
      if (Number.isFinite(seconds) && seconds > 0) {
        settings.timeoutMs = Math.round(seconds * 1000);
      }
    } else if (tok === '--compressed' || tok === '-s' || tok === '--silent' || tok === '-S' || tok === '-v' || tok === '--verbose' || tok === '-i' || tok === '--include') {
      // Harmless curl transport/output flags
    } else if (
      tok === '-o' ||
      tok === '--output' ||
      tok === '--connect-timeout' ||
      tok === '--max-redirs' ||
      tok === '-x' ||
      tok === '--proxy'
    ) {
      // Flags taking one value that are ignored or mapped selectively
      const val = next();
      if (tok === '--max-redirs') {
        const n = Number(val);
        if (Number.isFinite(n) && n >= 1) settings.maxRedirects = Math.min(50, Math.round(n));
      }
    } else if (!tok.startsWith('-') && !rawUrl) {
      rawUrl = tok;
    }
  }

  if (!rawUrl.trim()) {
    throw new Error('Could not find a target URL in the cURL command.');
  }

  const contentTypeHeader =
    headers.find((h) => h.key.toLowerCase() === 'content-type')?.value.toLowerCase() ?? '';

  let params = syncParamsFromUrl(rawUrl, []).filter((p) => p.key.trim() !== '');
  let bodyType: BodyType = 'none';
  let bodyContent = '';
  let rawContentType = 'text/plain';
  let urlEncoded: KeyValueRow[] = [];
  let formData: FormDataRow[] = [];

  const hasDataEntries = dataEntries.length > 0;
  const hasExplicitUrlEncoded = dataEntries.some((entry) => entry.urlEncoded);
  const allDataValues = dataEntries.map((entry) => entry.value);

  if (forceGet && hasDataEntries) {
    const queryFromData = parseUrlEncodedParts(allDataValues);
    params = [...params, ...queryFromData];
  } else if (formFields.length > 0) {
    bodyType = 'form-data';
    formData = formFields;
  } else if (
    hasExplicitUrlEncoded ||
    (hasDataEntries && contentTypeHeader.includes('application/x-www-form-urlencoded'))
  ) {
    bodyType = 'x-www-form-urlencoded';
    urlEncoded = parseUrlEncodedParts(allDataValues);
  } else if (hasDataEntries) {
    const joined = allDataValues.join('&');
    const trimmedBody = joined.trim();
    const looksLikeJson =
      (trimmedBody.startsWith('{') && trimmedBody.endsWith('}')) ||
      (trimmedBody.startsWith('[') && trimmedBody.endsWith(']'));

    let isValidJson = false;
    if (looksLikeJson) {
      try {
        JSON.parse(trimmedBody);
        isValidJson = true;
      } catch {
        isValidJson = false;
      }
    }

    if (contentTypeHeader.includes('json') || isValidJson) {
      bodyType = 'json';
      bodyContent = joined;
    } else {
      bodyType = 'raw';
      bodyContent = joined;
      if (contentTypeHeader) {
        rawContentType = contentTypeHeader.split(';')[0].trim() || 'text/plain';
      }
    }
  }

  const hasBody = bodyType !== 'none';
  const method: HttpMethod = forceGet
    ? 'GET'
    : explicitMethod ?? (hasBody ? 'POST' : 'GET');

  return {
    name: suggestNameFromUrl(rawUrl, method),
    method,
    url: rawUrl,
    params,
    headers,
    bodyType,
    bodyContent,
    rawContentType,
    formData,
    urlEncoded,
    auth,
    settings
  };
}
