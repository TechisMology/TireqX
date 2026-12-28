import { describe, expect, test } from 'bun:test';
import type { EnvironmentVar } from '$lib/services/tauri';
import {
  buildEnvironmentExportFileName,
  parseEnvironmentImport,
  serializeEnvironmentExport
} from '$lib/utils/environmentTransfer';

describe('environment transfer utilities (import/export & secret redaction)', () => {
  const sampleVars: EnvironmentVar[] = [
    { id: '1', enabled: true, key: 'baseUrl', value: 'https://api.example.com', secret: false },
    { id: '2', enabled: true, key: 'apiKey', value: 'sk_live_987654', secret: true },
    { id: '3', enabled: false, key: 'debugMode', value: 'true', secret: false },
    { id: '4', enabled: true, key: '', value: '', secret: false }
  ];

  test('buildEnvironmentExportFileName generates safe filenames for both formats', () => {
    expect(buildEnvironmentExportFileName('Production API (v2)', 'postman-env')).toBe(
      'production-api-v2.postman_environment.json'
    );
    expect(buildEnvironmentExportFileName('Staging Env', 'tireqx-env')).toBe(
      'staging-env.tireqx_environment.json'
    );
    expect(buildEnvironmentExportFileName('   ', 'postman-env')).toBe(
      'environment.postman_environment.json'
    );
  });

  test('serializeEnvironmentExport blanks secret values by default for safe sharing', () => {
    const postmanJson = serializeEnvironmentExport(
      { id: 'env-1', name: 'Production', variables: sampleVars },
      'postman-env'
    );
    const parsedPostman = JSON.parse(postmanJson);
    expect(parsedPostman._postman_variable_scope).toBe('environment');
    expect(parsedPostman.values).toHaveLength(3);
    expect(parsedPostman.values[0]).toEqual({
      key: 'baseUrl',
      value: 'https://api.example.com',
      type: 'default',
      enabled: true
    });
    expect(parsedPostman.values[1]).toEqual({
      key: 'apiKey',
      value: '',
      type: 'secret',
      enabled: true
    });
    expect(parsedPostman.values[2].enabled).toBe(false);

    const tireqxJson = serializeEnvironmentExport(
      { name: 'Production', variables: sampleVars },
      'tireqx-env'
    );
    const parsedTireqx = JSON.parse(tireqxJson);
    expect(parsedTireqx.format).toBe('tireqx-environment');
    expect(parsedTireqx.environment.variables[1]).toEqual({
      key: 'apiKey',
      value: '',
      enabled: true,
      secret: true
    });
  });

  test('serializeEnvironmentExport preserves secret values when includeSecrets is true', () => {
    const postmanJson = serializeEnvironmentExport(
      { name: 'Production', variables: sampleVars },
      'postman-env',
      { includeSecrets: true }
    );
    const roundtripped = parseEnvironmentImport(postmanJson);
    expect(roundtripped.name).toBe('Production');
    expect(roundtripped.formatLabel).toBe('Postman Environment');
    expect(roundtripped.sourceScope).toBe('environment');
    expect(roundtripped.secretCount).toBe(1);
    expect(roundtripped.variables[1].key).toBe('apiKey');
    expect(roundtripped.variables[1].value).toBe('sk_live_987654');
    expect(roundtripped.variables[1].secret).toBe(true);
    expect(roundtripped.variables[2].enabled).toBe(false);

    const tireqxJson = serializeEnvironmentExport(
      { name: 'Production', variables: sampleVars },
      'tireqx-env',
      { includeSecrets: true }
    );
    const roundtrippedTireqx = parseEnvironmentImport(tireqxJson);
    expect(roundtrippedTireqx.formatLabel).toBe('TireqX Environment');
    expect(roundtrippedTireqx.variables[1].value).toBe('sk_live_987654');
    expect(roundtrippedTireqx.variables[1].secret).toBe(true);
  });

  test('parseEnvironmentImport detects Postman Globals scope', () => {
    const globalsJson = JSON.stringify({
      name: 'My Workspace Globals',
      values: [
        { key: 'org', value: 'techismology', type: 'default', enabled: true },
        { key: 'token', value: 'abc', type: 'secret', enabled: true }
      ],
      _postman_variable_scope: 'globals'
    });

    const result = parseEnvironmentImport(globalsJson);
    expect(result.sourceScope).toBe('globals');
    expect(result.formatLabel).toBe('Postman Globals');
    expect(result.secretCount).toBe(1);
    expect(result.variables.map((v) => v.key)).toEqual(['org', 'token']);
  });

  test('parseEnvironmentImport rejects empty input, invalid JSON, and collection files', () => {
    expect(() => parseEnvironmentImport('   ')).toThrow('cannot be empty');
    expect(() => parseEnvironmentImport('{bad json')).toThrow('Invalid JSON');
    expect(() => parseEnvironmentImport('[]')).toThrow('JSON object');
    expect(() =>
      parseEnvironmentImport(
        JSON.stringify({
          info: { name: 'My Col', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
          item: []
        })
      )
    ).toThrow('looks like a Collection');
    expect(() => parseEnvironmentImport(JSON.stringify({ hello: 'world' }))).toThrow(
      'Unsupported environment format'
    );
  });
});
