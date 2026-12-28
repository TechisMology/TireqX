import { describe, expect, test } from 'bun:test';
import { isCurlCommand, parseCurlCommand, tokenizeShellCommand } from '$lib/utils/curlImport';

describe('cURL import parser utilities', () => {
  test('isCurlCommand detects valid curl invocations and ignores normal URLs', () => {
    expect(isCurlCommand('curl https://api.test/users')).toBe(true);
    expect(isCurlCommand('  curl -X POST "https://api.test/login"')).toBe(true);
    expect(isCurlCommand('https://api.test/users')).toBe(false);
    expect(isCurlCommand('curl')).toBe(false);
  });

  test('tokenizeShellCommand handles multi-line continuations, quotes, and ANSI-C strings', () => {
    const tokens = tokenizeShellCommand(
      `curl -X POST \\\n  'https://api.test/items' \\\n  -H $'X-Note: hi\\nthere' -d "{\\"a\\":1}"`
    );
    expect(tokens).toEqual([
      'curl',
      '-X',
      'POST',
      'https://api.test/items',
      '-H',
      'X-Note: hi\nthere',
      '-d',
      '{"a":1}'
    ]);
  });

  test('parseCurlCommand extracts method, URL, query params, headers, bearer auth, JSON body, and settings', () => {
    const parsed = parseCurlCommand(`
      curl -k -L -m 15 -X POST "https://api.example.com/v1/orders?currency=IDR&dryRun=true" \\
        -H "Authorization: Bearer tok_live_123" \\
        -H "Content-Type: application/json" \\
        -H "X-Trace-Id: trace-9" \\
        -d '{"item":"coffee","qty":2}'
    `);

    expect(parsed.method).toBe('POST');
    expect(parsed.url).toBe('https://api.example.com/v1/orders?currency=IDR&dryRun=true');
    expect(parsed.params.map((p) => [p.key, p.value])).toEqual([
      ['currency', 'IDR'],
      ['dryRun', 'true']
    ]);
    expect(parsed.auth.authType).toBe('bearer');
    expect(parsed.auth.token).toBe('tok_live_123');
    expect(parsed.headers.map((h) => h.key)).toEqual(['Content-Type', 'X-Trace-Id']);
    expect(parsed.bodyType).toBe('json');
    expect(parsed.bodyContent).toBe('{"item":"coffee","qty":2}');
    expect(parsed.settings.verifySsl).toBe(false);
    expect(parsed.settings.followRedirects).toBe(true);
    expect(parsed.settings.timeoutMs).toBe(15000);
  });

  test('parseCurlCommand supports basic auth (-u), urlencoded, form-data files, and -G GET query data', () => {
    const basicForm = parseCurlCommand(
      `curl -u alice:s3cret -F "title=KTP" -F "file=@/tmp/ktp.png" https://api.test/upload`
    );
    expect(basicForm.method).toBe('POST');
    expect(basicForm.auth.authType).toBe('basic');
    expect(basicForm.auth.username).toBe('alice');
    expect(basicForm.auth.password).toBe('s3cret');
    expect(basicForm.bodyType).toBe('form-data');
    expect(basicForm.formData).toHaveLength(2);
    expect(basicForm.formData[1].fieldType).toBe('file');
    expect(basicForm.formData[1].fileName).toBe('/tmp/ktp.png');

    const getWithData = parseCurlCommand(
      `curl -G https://api.test/search --data-urlencode "q=hello world" -d "page=2"`
    );
    expect(getWithData.method).toBe('GET');
    expect(getWithData.bodyType).toBe('none');
    expect(getWithData.params.map((p) => [p.key, p.value])).toEqual([
      ['q', 'hello world'],
      ['page', '2']
    ]);

    expect(() => parseCurlCommand('curl -X POST')).toThrow('target URL');
  });
});
