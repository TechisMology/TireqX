import { describe, expect, test } from 'bun:test';
import { render } from 'svelte/server';
import MethodBadge from '$lib/components/ui/MethodBadge.svelte';

describe('MethodBadge.svelte component', () => {
  test('renders method label and color class for standard HTTP methods', () => {
    const { body } = render(MethodBadge, { props: { method: 'GET' } });
    expect(body).toContain('GET');
    expect(body).toContain('method-get');
    expect(body).toContain('title="GET"');
  });

  test('shortens DELETE and OPTIONS labels when fixedWidth is enabled', () => {
    const del = render(MethodBadge, {
      props: { method: 'DELETE', size: 'xs', fixedWidth: true }
    });
    expect(del.body).toContain('DEL');
    expect(del.body).toContain('method-del');
    expect(del.body).toContain('w-7 shrink-0');
    expect(del.body).toContain('title="DELETE"');

    const opt = render(MethodBadge, {
      props: { method: 'OPTIONS', size: 'sm', fixedWidth: true }
    });
    expect(opt.body).toContain('OPT');
    expect(opt.body).toContain('method-options');
    expect(opt.body).toContain('w-8 shrink-0');
  });

  test('respects explicit short=false override and unknown method fallback', () => {
    const fullDel = render(MethodBadge, {
      props: { method: 'DELETE', fixedWidth: true, short: false }
    });
    expect(fullDel.body).toContain('>DELETE<');

    const custom = render(MethodBadge, {
      props: { method: 'CUSTOM', size: 'md' }
    });
    expect(custom.body).toContain('CUSTOM');
    expect(custom.body).toContain('text-text-secondary');
    expect(custom.body).toContain('text-[13px]');
  });
});
