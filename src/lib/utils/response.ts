import type { HttpHeader, HttpResponsePayload } from '$lib/services/tauri';

export interface ParsedCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: string;
}

export interface ResponseSizeSummary {
  bodyBytes: number;
  headerBytes: number;
  totalBytes: number;
}

export interface RequestErrorInfo {
  title: string;
  hint: string;
  detail: string;
}

/**
 * Classifies a raw request error string into a human-friendly title, hint, and technical detail.
 * @param {string} rawError - Raw error message returned by the HTTP runner.
 * @returns {RequestErrorInfo} Structured error metadata for display in the response panel.
 */
export function parseRequestError(rawError: string): RequestErrorInfo {
  const detail = rawError.trim() || 'Unknown error';
  const lower = detail.toLowerCase();

  if (lower.includes('invalid url') || lower.includes('unsupported url scheme') || lower.includes('cannot be empty')) {
    return {
      title: 'Invalid Request URL',
      hint: 'Check the URL format, scheme (http:// or https://), and hostname.',
      detail
    };
  }

  if (lower.includes('timed out') || lower.includes('timeout')) {
    return {
      title: 'Request Timed Out',
      hint: 'The server did not respond within the configured timeout window.',
      detail
    };
  }

  if (lower.includes('lookup address') || lower.includes('dns') || lower.includes('name or service not known')) {
    return {
      title: 'Could Not Resolve Host',
      hint: 'Check that the hostname is spelled correctly and your network is reachable.',
      detail
    };
  }

  if (lower.includes('connection refused')) {
    return {
      title: 'Connection Refused',
      hint: 'Ensure the target server is running and accepting connections on that port.',
      detail
    };
  }

  return {
    title: 'Could Not Send Request',
    hint: 'An error occurred while trying to complete the HTTP request.',
    detail
  };
}

/**
 * Formats a byte count into a human-readable unit string (`B`, `KB`, `MB`).
 * @param {number} bytes - Payload size in bytes.
 * @returns {string} Formatted byte size label.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Parses `Set-Cookie` HTTP response headers into structured cookie entries.
 * @param {HttpHeader[]} headers - Response headers returned by the server.
 * @returns {ParsedCookie[]} Parsed list of cookies with attributes.
 */
export function parseCookiesFromHeaders(headers: HttpHeader[]): ParsedCookie[] {
  const cookies: ParsedCookie[] = [];

  for (const header of headers) {
    if (header.key.trim().toLowerCase() !== 'set-cookie') continue;

    const parts = header.value
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean);

    if (parts.length === 0) continue;

    const firstEq = parts[0].indexOf('=');
    const name = firstEq >= 0 ? parts[0].slice(0, firstEq).trim() : parts[0];
    const value = firstEq >= 0 ? parts[0].slice(firstEq + 1).trim() : '';

    if (!name) continue;

    const cookie: ParsedCookie = {
      name,
      value,
      domain: '',
      path: '/',
      expires: 'Session',
      httpOnly: false,
      secure: false,
      sameSite: ''
    };

    let hasMaxAge = false;

    for (let i = 1; i < parts.length; i++) {
      const attr = parts[i];
      const eqIdx = attr.indexOf('=');
      const attrName = (eqIdx >= 0 ? attr.slice(0, eqIdx) : attr).trim().toLowerCase();
      const attrVal = eqIdx >= 0 ? attr.slice(eqIdx + 1).trim() : '';

      switch (attrName) {
        case 'domain':
          cookie.domain = attrVal;
          break;
        case 'path':
          cookie.path = attrVal || '/';
          break;
        case 'max-age': {
          hasMaxAge = true;
          const seconds = Number(attrVal);
          cookie.expires = Number.isFinite(seconds)
            ? seconds <= 0
              ? 'Expired (Max-Age=0)'
              : `${seconds}s`
            : attrVal;
          break;
        }
        case 'expires':
          if (!hasMaxAge && attrVal) {
            cookie.expires = attrVal;
          }
          break;
        case 'httponly':
          cookie.httpOnly = true;
          break;
        case 'secure':
          cookie.secure = true;
          break;
        case 'samesite':
          cookie.sameSite = attrVal || 'Lax';
          break;
      }
    }

    cookies.push(cookie);
  }

  return cookies;
}

/**
 * Estimates wire header size when `headerBytes` is missing (such as legacy history entries).
 * @param {HttpHeader[]} headers - Response headers list.
 * @returns {number} Approximate header size in bytes.
 */
function estimateHeaderBytes(headers: HttpHeader[]): number {
  return headers.reduce((sum, h) => sum + h.key.length + 2 + h.value.length + 2, 0);
}

/**
 * Computes body, header, and total byte sizes for an HTTP response payload.
 * @param {HttpResponsePayload} res - Response payload returned by the HTTP runner.
 * @returns {ResponseSizeSummary} Size breakdown in bytes.
 */
export function getResponseSizeSummary(res: HttpResponsePayload): ResponseSizeSummary {
  const bodyBytes = res.sizeBytes ?? 0;
  const headerBytes = res.headerBytes ?? estimateHeaderBytes(res.headers);
  return {
    bodyBytes,
    headerBytes,
    totalBytes: bodyBytes + headerBytes
  };
}
