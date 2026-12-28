import { describe, expect, test } from 'bun:test';
import { render } from 'svelte/server';
import TabBar, { type TabItem } from '$lib/components/ui/TabBar.svelte';

describe('TabBar.svelte component', () => {
  test('renders tab labels, active styling, and optional badges', () => {
    const tabs: TabItem[] = [
      { id: 'params', label: 'Params', badge: 2 },
      { id: 'headers', label: 'Headers', badge: 3, badgeClass: 'custom-badge' },
      { id: 'body', label: 'Body' }
    ];

    const { body } = render(TabBar, {
      props: { tabs, activeTab: 'headers', className: 'extra-bar' }
    });

    expect(body).toContain('tab-bar extra-bar');
    expect(body).toContain('Params');
    expect(body).toContain('Headers');
    expect(body).toContain('Body');
    expect(body).toContain('tab-item-active');
    expect(body).toContain('tab-badge custom-badge');
    expect(body).toContain('>2<');
    expect(body).toContain('>3<');
  });
});
