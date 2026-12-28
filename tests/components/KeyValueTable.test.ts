import { describe, expect, test } from 'bun:test';
import { render } from 'svelte/server';
import KeyValueTable, { type KeyValueRow } from '$lib/components/features/request/KeyValueTable.svelte';

describe('KeyValueTable.svelte component', () => {
  test('renders table headers, populated enabled rows, and omits delete action on blank trailing row', () => {
    const rows: KeyValueRow[] = [
      { id: 'r1', enabled: true, key: 'Authorization', value: 'Bearer {{token}}', description: 'Auth' },
      { id: 'r2', enabled: false, key: '', value: '', description: '' }
    ];

    const { body } = render(KeyValueTable, { props: { rows } });

    expect(body).toContain('KEY');
    expect(body).toContain('VALUE');
    expect(body).toContain('DESCRIPTION');
    expect(body).toContain('Authorization');
    expect(body).toContain('Bearer {{token}}');
    expect(body).toContain('Auth');
    expect(body).toContain('border-primary bg-primary text-white');
    // Only the populated row renders the Delete row button.
    expect(body.match(/title="Delete row"/g)).toHaveLength(1);
  });
});
