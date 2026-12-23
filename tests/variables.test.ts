import { describe, expect, test } from 'bun:test';
import {
  extractVariableTrigger,
  filterEnvironmentVariables,
  insertVariableSuggestion
} from '$lib/utils/variables';
import type { EnvironmentVar } from '$lib/services/tauri';

describe('environment variable autocomplete utilities', () => {
  const vars: EnvironmentVar[] = [
    { id: '1', enabled: true, key: 'base_url', value: 'https://api.example.com' },
    { id: '2', enabled: true, key: 'auth_token', value: 'tok_123' },
    { id: '3', enabled: false, key: 'base_disabled', value: 'http://disabled' }
  ];

  test('extractVariableTrigger detects open {{ query before cursor', () => {
    const input = 'https://{{base';
    const trigger = extractVariableTrigger(input, input.length);
    expect(trigger).toEqual({ start: 8, end: 14, query: 'base' });
  });

  test('extractVariableTrigger returns null once placeholder is closed', () => {
    const input = 'https://{{base_url}}/users';
    expect(extractVariableTrigger(input, input.length)).toBeNull();
  });

  test('filterEnvironmentVariables excludes disabled vars and matches query', () => {
    const matched = filterEnvironmentVariables(vars, 'base');
    expect(matched.map((v) => v.key)).toEqual(['base_url']);
  });

  test('insertVariableSuggestion inserts {{key}} and updates cursor offset', () => {
    const input = '{{ba/users';
    const trigger = extractVariableTrigger(input, 4)!;
    const applied = insertVariableSuggestion(input, trigger, 'base_url');
    expect(applied.nextValue).toBe('{{base_url}}/users');
    expect(applied.nextCursor).toBe('{{base_url}}'.length);
  });
});
