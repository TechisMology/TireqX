import type { KeyValueRow } from '$lib/services/tauri';

/**
 * Generates a unique local identifier for a key-value parameter row.
 * @returns {string} A pseudo-random identifier string.
 */
function makeRowId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Encodes a query key or value while keeping `{{variable}}` placeholders unescaped.
 * @param {string} str - Raw parameter key or value.
 * @returns {string} URL-encoded segment preserving template variables.
 */
function encodeQueryPart(str: string): string {
  return encodeURIComponent(str).replace(/%7B%7B([\s\S]*?)%7D%7D/gi, '{{$1}}');
}

/**
 * Safely decodes a URL-encoded query component without throwing on malformed sequences.
 * @param {string} str - Encoded query string component.
 * @returns {string} Decoded text, or the original string if decoding fails.
 */
function safeDecode(str: string): string {
  try {
    return decodeURIComponent(str.replace(/\+/g, ' '));
  } catch {
    return str;
  }
}

/**
 * Strips the query string from a URL while preserving any hash fragment.
 * @param {string} url - Full or partial URL string.
 * @returns {string} URL without its `?query` portion.
 */
export function stripQueryFromUrl(url: string): string {
  const hashIdx = url.indexOf('#');
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  const beforeHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const qIdx = beforeHash.indexOf('?');
  const base = qIdx >= 0 ? beforeHash.slice(0, qIdx) : beforeHash;
  return `${base}${hash}`;
}

/**
 * Rebuilds a URL string from its base path and enabled query parameter rows.
 * @param {string} url - Base or existing URL string.
 * @param {KeyValueRow[]} params - Query parameter rows to serialize.
 * @returns {string} Updated URL containing active query parameters.
 */
export function buildUrlWithParams(url: string, params: KeyValueRow[]): string {
  const hashIdx = url.indexOf('#');
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  const beforeHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const qIdx = beforeHash.indexOf('?');
  const base = qIdx >= 0 ? beforeHash.slice(0, qIdx) : beforeHash;

  const active = params.filter((p) => p.enabled && p.key.trim() !== '');
  if (active.length === 0) {
    return `${base}${hash}`;
  }

  const query = active
    .map((p) => `${encodeQueryPart(p.key.trim())}=${encodeQueryPart(p.value)}`)
    .join('&');

  return `${base}?${query}${hash}`;
}

/**
 * Parses query parameters from a URL and merges them with existing parameter metadata.
 * @param {string} url - Current URL input value.
 * @param {KeyValueRow[]} existingParams - Previously configured parameter rows.
 * @returns {KeyValueRow[]} Synchronized parameter rows ending with a trailing empty row.
 */
export function syncParamsFromUrl(url: string, existingParams: KeyValueRow[]): KeyValueRow[] {
  const hashIdx = url.indexOf('#');
  const beforeHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const qIdx = beforeHash.indexOf('?');

  const parsedPairs: Array<{ key: string; value: string }> = [];
  if (qIdx >= 0) {
    const rawQuery = beforeHash.slice(qIdx + 1);
    if (rawQuery.length > 0) {
      for (const segment of rawQuery.split('&')) {
        if (!segment) continue;
        const eqIdx = segment.indexOf('=');
        if (eqIdx >= 0) {
          parsedPairs.push({
            key: safeDecode(segment.slice(0, eqIdx)),
            value: safeDecode(segment.slice(eqIdx + 1))
          });
        } else {
          parsedPairs.push({
            key: safeDecode(segment),
            value: ''
          });
        }
      }
    }
  }

  const disabledRows = existingParams.filter(
    (r) => !r.enabled && (r.key.trim() !== '' || r.value.trim() !== '' || r.description.trim() !== '')
  );

  const availableEnabled = existingParams.filter((r) => r.enabled);
  const usedIds = new Set<string>();

  const activeRows: KeyValueRow[] = parsedPairs.map((pair) => {
    const match =
      availableEnabled.find((r) => !usedIds.has(r.id) && r.key === pair.key) ??
      availableEnabled.find((r) => !usedIds.has(r.id));

    if (match) {
      usedIds.add(match.id);
      return {
        ...match,
        enabled: true,
        key: pair.key,
        value: pair.value
      };
    }

    return {
      id: makeRowId(),
      enabled: true,
      key: pair.key,
      value: pair.value,
      description: ''
    };
  });

  const combined = [...activeRows, ...disabledRows];
  return [
    ...combined,
    {
      id: makeRowId(),
      enabled: false,
      key: '',
      value: '',
      description: ''
    }
  ];
}
