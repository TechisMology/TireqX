import { describe, expect, test } from 'bun:test';
import { render } from 'svelte/server';
import Select from '$lib/components/ui/Select.svelte';

describe('Select.svelte component', () => {
  test('renders selected option label, leading icon, and closed aria-expanded state', () => {
    const { body } = render(Select, {
      props: {
        id: 'folder-select',
        value: 'f1',
        icon: 'folder',
        options: [
          { value: '', label: 'Collection Root' },
          { value: 'f1', label: 'Auth / OAuth' }
        ]
      }
    });

    expect(body).toContain('id="folder-select"');
    expect(body).toContain('Auth / OAuth');
    expect(body).toContain('aria-haspopup="listbox"');
    expect(body).toContain('aria-expanded="false"');
  });

  test('falls back to placeholder when value does not match an option', () => {
    const { body } = render(Select, {
      props: {
        value: 'unknown',
        placeholder: 'Choose one',
        options: [{ value: 'a', label: 'Alpha' }]
      }
    });

    expect(body).toContain('Choose one');
  });
});
