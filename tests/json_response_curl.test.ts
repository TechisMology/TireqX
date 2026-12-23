import { describe, expect, test } from 'bun:test';
import { flattenJsonLines, parseJsonSafe } from '$lib/utils/json';
import {
  formatBytes,
  getResponseSizeSummary,
  parseCookiesFromHeaders
} from '$lib/utils/response';
import { buildResolvedRequestUrl, generateCurlCommand } from '$lib/utils/curl';
import { DEFAULT_SETTINGS } from '$lib/stores/settings';
import type { WorkspaceTab } from '$lib/stores/requests';

describe('json viewer utilities', () => {
  test('parseJsonSafe parses and formats valid JSON and rejects invalid JSON', () => {
    const parsed = parseJsonSafe('{"a":1,"b":[2,3]}');
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.formatted).toBe('{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');
    }
    expect(parseJsonSafe('{bad').ok).toBe(false);
    expect(parseJsonSafe('   ').ok).toBe(false);
  });

  test('flattenJsonLines builds matching open/close indices and summaries', () => {
    const value = { user: { name: 'Fikri', roles: ['admin'] } };
    const lines = flattenJsonLines(value);
    const rootOpen = lines[0];
    const userOpen = lines.find((l) => l.keyName === 'user');

    expect(rootOpen.kind).toBe('open');
    expect(rootOpen.closeIndex).toBe(lines.length - 1);
    expect(userOpen?.summary).toBe('2 keys');
    expect(userOpen?.closeIndex).toBeGreaterThan(1);
  });
});

describe('response formatting & cookie parser utilities', () => {
  test('formatBytes formats B, KB, and MB cleanly', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');
  });

  test('parseCookiesFromHeaders extracts attributes and flags', () => {
    const cookies = parseCookiesFromHeaders([
      {
        key: 'Set-Cookie',
        value: 'sid=abc123; Domain=example.com; Path=/api; HttpOnly; Secure; SameSite=Strict'
      }
    ]);

    expect(cookies).toHaveLength(1);
    expect(cookies[0].name).toBe('sid');
    expect(cookies[0].value).toBe('abc123');
    expect(cookies[0].httpOnly).toBe(true);
    expect(cookies[0].secure).toBe(true);
    expect(cookies[0].sameSite).toBe('Strict');
  });

  test('getResponseSizeSummary sums body and header bytes', () => {
    const summary = getResponseSizeSummary({
      status: 200,
      statusText: 'OK',
      headers: [{ key: 'Content-Type', value: 'application/json' }],
      body: '{}',
      durationMs: 10,
      sizeBytes: 2,
      headerBytes: 32
    });
    expect(summary).toEqual({ bodyBytes: 2, headerBytes: 32, totalBytes: 34 });
  });
});

describe('cURL & resolved URL generator', () => {
  const tab: WorkspaceTab = {
    id: 't1',
    collectionId: null,
    savedRequestId: null,
    name: 'Create Item',
    method: 'POST',
    url: '{{base_url}}/items',
    params: [{ id: 'p1', enabled: true, key: 'env', value: '{{stage}}', description: '' }],
    headers: [{ id: 'h1', enabled: true, key: 'X-Trace', value: '123', description: '' }],
    bodyType: 'json',
    bodyContent: '{"title":"{{item_title}}"}',
    rawContentType: 'text/plain',
    formData: [],
    urlEncoded: [],
    binaryFile: null,
    auth: {
      authType: 'bearer',
      token: '{{api_token}}',
      username: '',
      password: '',
      apiKeyName: '',
      apiKeyValue: '',
      apiKeyIn: 'header'
    },
    preRequestScript: '',
    preRequestLogs: [],
    preRequestError: null,
    testScript: '',
    testResults: [],
    testLogs: [],
    testError: null,
    settings: { verifySsl: false, followRedirects: true },
    isDirty: false,
    isSending: false,
    response: null,
    error: null
  };

  test('buildResolvedRequestUrl substitutes env variables and params', () => {
    const resolved = buildResolvedRequestUrl(tab, {
      base_url: 'https://api.example.com',
      stage: 'prod'
    });
    expect(resolved).toBe('https://api.example.com/items?env=prod');
  });

  test('generateCurlCommand includes flags, auth, headers, and JSON body', () => {
    const curl = generateCurlCommand(
      tab,
      {
        base_url: 'https://api.example.com',
        stage: 'prod',
        item_title: 'Hello',
        api_token: 'tok_999'
      },
      { ...DEFAULT_SETTINGS }
    );

    expect(curl).toContain("curl -k -L -X POST 'https://api.example.com/items?env=prod'");
    expect(curl).toContain("-H 'Authorization: Bearer tok_999'");
    expect(curl).toContain("-H 'Content-Type: application/json'");
    expect(curl).toContain("--data-raw '{\"title\":\"Hello\"}'");
  });
});
