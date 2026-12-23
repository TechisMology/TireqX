import { describe, expect, test } from 'bun:test';
import { buildUrlWithParams, stripQueryFromUrl, syncParamsFromUrl } from '$lib/utils/url';
import type { KeyValueRow } from '$lib/services/tauri';

describe('url utilities', () => {
  test('stripQueryFromUrl removes query string while preserving base URL', () => {
    expect(stripQueryFromUrl('https://api.example.com/users?page=1&limit=10')).toBe(
      'https://api.example.com/users'
    );
    expect(stripQueryFromUrl('https://api.example.com/users')).toBe(
      'https://api.example.com/users'
    );
  });

  test('buildUrlWithParams appends only enabled non-empty query rows', () => {
    const params: KeyValueRow[] = [
      { id: '1', enabled: true, key: 'page', value: '2', description: '' },
      { id: '2', enabled: false, key: 'draft', value: 'true', description: '' },
      { id: '3', enabled: true, key: 'q', value: 'hello world', description: '' },
      { id: '4', enabled: true, key: '', value: 'ignored', description: '' }
    ];

    const built = buildUrlWithParams('https://api.example.com/items?old=1', params);
    expect(built).toBe('https://api.example.com/items?page=2&q=hello%20world');
  });

  test('syncParamsFromUrl parses URL query params and keeps disabled existing rows', () => {
    const existing: KeyValueRow[] = [
      { id: '1', enabled: true, key: 'page', value: '1', description: 'Page num' },
      { id: '2', enabled: false, key: 'debug', value: '1', description: 'Disabled flag' }
    ];

    const synced = syncParamsFromUrl('https://api.example.com/items?page=5&sort=asc', existing);
    const active = synced.filter((r) => r.enabled && r.key);
    const disabled = synced.filter((r) => !r.enabled && r.key);

    expect(active.map((r) => [r.key, r.value])).toEqual([
      ['page', '5'],
      ['sort', 'asc']
    ]);
    expect(active[0].description).toBe('Page num');
    expect(disabled.map((r) => r.key)).toEqual(['debug']);
    expect(synced[synced.length - 1].key).toBe('');
  });
});
