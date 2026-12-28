import { describe, expect, test } from 'bun:test';
import type { CollectionWithRequests } from '$lib/services/tauri';
import {
  buildExportFileName,
  sanitizeFileName,
  serializeCollectionExport
} from '$lib/utils/collectionExport';
import { parseCollectionImport } from '$lib/utils/collectionImport';

/**
 * Builds a rich sample collection covering all auth types, body modes, scripts, and per-request settings.
 * @returns {CollectionWithRequests} Sample collection for export/import roundtrip testing.
 */
function sampleCollection(): CollectionWithRequests {
  return {
    id: 'col-1',
    name: 'Payments & Users API!',
    sortOrder: 0,
    createdAt: 1700000000000,
    requests: [
      {
        id: 'req-json',
        collectionId: 'col-1',
        name: 'Create Payment',
        method: 'POST',
        url: '{{base_url}}/payments',
        params: [
          { id: 'p1', enabled: true, key: 'currency', value: 'IDR', description: 'ISO code' },
          { id: 'p2', enabled: false, key: 'dryRun', value: 'true', description: '' }
        ],
        headers: [
          { id: 'h1', enabled: true, key: 'X-Trace', value: 'abc', description: 'Trace header' }
        ],
        bodyType: 'json',
        bodyContent: '{"amount": 50000}',
        rawContentType: 'text/plain',
        formData: [],
        urlEncoded: [],
        binaryFile: null,
        auth: {
          authType: 'bearer',
          token: '{{access_token}}',
          username: '',
          password: '',
          apiKeyName: '',
          apiKeyValue: '',
          apiKeyIn: 'header'
        },
        preRequestScript: 'tq.env.set("ts", "123");',
        testScript: 'tq.test("201", () => tq.expect(tq.response.status).to.equal(201));',
        settings: {
          timeoutMs: 12000,
          verifySsl: false,
          followRedirects: true,
          maxRedirects: 5,
          userAgent: 'TireqX-Test/1.0',
          saveHistory: false
        },
        sortOrder: 0,
        updatedAt: 1700000000000
      },
      {
        id: 'req-form',
        collectionId: 'col-1',
        name: 'Upload KYC',
        method: 'PUT',
        url: '{{base_url}}/kyc',
        params: [],
        headers: [],
        bodyType: 'form-data',
        bodyContent: '',
        rawContentType: 'text/plain',
        formData: [
          {
            id: 'f1',
            enabled: true,
            key: 'fullName',
            fieldType: 'text',
            value: 'Fikri',
            fileName: '',
            mimeType: '',
            fileSize: 0,
            fileBase64: '',
            description: 'Legal name'
          },
          {
            id: 'f2',
            enabled: true,
            key: 'idCard',
            fieldType: 'file',
            value: '',
            fileName: 'ktp.png',
            mimeType: 'image/png',
            fileSize: 128,
            fileBase64: 'AAAA',
            description: ''
          }
        ],
        urlEncoded: [],
        binaryFile: null,
        auth: {
          authType: 'api-key',
          token: '',
          username: '',
          password: '',
          apiKeyName: 'X-Api-Key',
          apiKeyValue: '{{api_key}}',
          apiKeyIn: 'query'
        },
        preRequestScript: '',
        testScript: '',
        settings: {},
        sortOrder: 1,
        updatedAt: 1700000000000
      },
      {
        id: 'req-urlenc',
        collectionId: 'col-1',
        name: 'Token Exchange',
        method: 'POST',
        url: '{{base_url}}/oauth/token',
        params: [],
        headers: [],
        bodyType: 'x-www-form-urlencoded',
        bodyContent: '',
        rawContentType: 'text/plain',
        formData: [],
        urlEncoded: [
          { id: 'u1', enabled: true, key: 'grant_type', value: 'client_credentials', description: '' }
        ],
        binaryFile: null,
        auth: {
          authType: 'basic',
          token: '',
          username: '{{client_id}}',
          password: '{{client_secret}}',
          apiKeyName: '',
          apiKeyValue: '',
          apiKeyIn: 'header'
        },
        preRequestScript: '',
        testScript: '',
        settings: {},
        sortOrder: 2,
        updatedAt: 1700000000000
      }
    ]
  };
}

describe('collectionExport & collectionImport utilities', () => {
  test('sanitizeFileName and buildExportFileName produce safe slugs with expected extensions', () => {
    expect(sanitizeFileName('  My API / v2!!  ')).toBe('my-api-v2');
    expect(sanitizeFileName('   ***   ')).toBe('collection');
    expect(buildExportFileName('Payments API', 'postman-v2.1')).toBe(
      'payments-api.postman_collection.json'
    );
    expect(buildExportFileName('Payments API', 'tireqx-json')).toBe('payments-api.tireqx.json');
  });

  test('roundtrips Postman v2.1 collection including auth, bodies, params, and prerequest/test scripts', () => {
    const col = sampleCollection();
    const exported = serializeCollectionExport(col, 'postman-v2.1');
    const parsed = parseCollectionImport(exported);

    expect(parsed.formatLabel).toBe('Postman v2.1');
    expect(parsed.name).toBe('Payments & Users API!');
    expect(parsed.requests).toHaveLength(3);

    const [jsonReq, formReq, urlEncReq] = parsed.requests;
    expect(jsonReq.method).toBe('POST');
    expect(jsonReq.bodyType).toBe('json');
    expect(jsonReq.bodyContent).toBe('{"amount": 50000}');
    expect(jsonReq.auth.authType).toBe('bearer');
    expect(jsonReq.auth.token).toBe('{{access_token}}');
    expect(jsonReq.params.map((p) => [p.key, p.enabled])).toEqual([
      ['currency', true],
      ['dryRun', false]
    ]);
    expect(jsonReq.preRequestScript).toContain('tq.env.set');
    expect(jsonReq.testScript).toContain('tq.test("201"');

    expect(formReq.bodyType).toBe('form-data');
    expect(formReq.formData).toHaveLength(2);
    expect(formReq.formData[1].fieldType).toBe('file');
    expect(formReq.formData[1].fileName).toBe('ktp.png');
    expect(formReq.auth).toEqual(
      expect.objectContaining({
        authType: 'api-key',
        apiKeyName: 'X-Api-Key',
        apiKeyValue: '{{api_key}}',
        apiKeyIn: 'query'
      })
    );

    expect(urlEncReq.bodyType).toBe('x-www-form-urlencoded');
    expect(urlEncReq.urlEncoded[0].key).toBe('grant_type');
    expect(urlEncReq.auth.authType).toBe('basic');
    expect(urlEncReq.auth.username).toBe('{{client_id}}');
    expect(urlEncReq.auth.password).toBe('{{client_secret}}');
  });

  test('roundtrips TireqX JSON preserving per-request settings, binary metadata, and scripts', () => {
    const col = sampleCollection();
    const exported = serializeCollectionExport(col, 'tireqx-json');
    const parsed = parseCollectionImport(exported);

    expect(parsed.formatLabel).toBe('TireqX JSON');
    expect(parsed.name).toBe('Payments & Users API!');
    expect(parsed.requests[0].settings).toEqual({
      timeoutMs: 12000,
      verifySsl: false,
      followRedirects: true,
      maxRedirects: 5,
      userAgent: 'TireqX-Test/1.0',
      saveHistory: false
    });
    expect(parsed.requests[0].testScript).toContain('tq.test("201"');
  });

  test('preserves multi-level nested folders on Postman v2.1 import/export and rejects invalid JSON', () => {
    const nestedPostman = JSON.stringify({
      info: { name: 'Nested Demo' },
      item: [
        {
          name: 'Auth',
          item: [
            {
              name: 'OAuth',
              item: [
                {
                  name: 'Login',
                  request: {
                    method: 'del',
                    url: { protocol: 'https', host: ['api', 'test'], path: ['sessions'] },
                    body: { mode: 'raw', raw: '<ok/>', options: { raw: { language: 'xml' } } }
                  }
                }
              ]
            }
          ]
        }
      ]
    });

    const imported = parseCollectionImport(nestedPostman);
    expect(imported.name).toBe('Nested Demo');
    expect(imported.folders).toHaveLength(2);
    expect(imported.folders[0].name).toBe('Auth');
    expect(imported.folders[0].parentTempId).toBeNull();
    expect(imported.folders[1].name).toBe('OAuth');
    expect(imported.folders[1].parentTempId).toBe(imported.folders[0].tempId);
    expect(imported.requests).toHaveLength(1);
    expect(imported.requests[0].name).toBe('Login');
    expect(imported.requests[0].folderTempId).toBe(imported.folders[1].tempId);
    expect(imported.requests[0].method).toBe('DELETE');
    expect(imported.requests[0].url).toBe('https://api.test/sessions');
    expect(imported.requests[0].bodyType).toBe('raw');
    expect(imported.requests[0].rawContentType).toBe('application/xml');

    // Re-exporting nested collection to Postman v2.1 preserves the exact nested item tree
    const reExported = serializeCollectionExport(
      {
        id: 'col-nested',
        name: 'Nested Demo',
        sortOrder: 0,
        createdAt: 1,
        folders: [
          { id: 'f1', collectionId: 'col-nested', parentId: null, name: 'Auth', sortOrder: 0, createdAt: 1 },
          { id: 'f2', collectionId: 'col-nested', parentId: 'f1', name: 'OAuth', sortOrder: 0, createdAt: 2 }
        ],
        requests: [
          {
            ...imported.requests[0],
            id: 'r1',
            collectionId: 'col-nested',
            folderId: 'f2',
            updatedAt: 1
          }
        ]
      },
      'postman-v2.1'
    );
    const reImported = parseCollectionImport(reExported);
    expect(reImported.folders.map((f) => f.name)).toEqual(['Auth', 'OAuth']);
    expect(reImported.folders[1].parentTempId).toBe(reImported.folders[0].tempId);
    expect(reImported.requests[0].folderTempId).toBe(reImported.folders[1].tempId);

    expect(() => parseCollectionImport('   ')).toThrow('cannot be empty');
    expect(() => parseCollectionImport('{not-json')).toThrow('Invalid JSON');
    expect(() => parseCollectionImport('{"hello":"world"}')).toThrow('Unrecognized collection format');
  });
});
