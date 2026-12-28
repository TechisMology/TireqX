import { describe, expect, test } from 'bun:test';
import { render } from 'svelte/server';
import UrlBar from '$lib/components/features/request/UrlBar.svelte';
import {
  activeTabId,
  defaultAuthConfig,
  defaultRequestSettings,
  requestTabs,
  type WorkspaceTab
} from '$lib/stores/requests';

/**
 * Creates a minimal workspace tab fixture for component rendering tests.
 * @param {Partial<WorkspaceTab>} [overrides] - Optional field overrides.
 * @returns {WorkspaceTab} Populated workspace tab object.
 */
function makeTab(overrides: Partial<WorkspaceTab> = {}): WorkspaceTab {
  return {
    id: 'tab-url-test',
    collectionId: null,
    savedRequestId: null,
    name: 'Test Request',
    method: 'POST',
    url: 'https://api.example.com/v1/login',
    params: [],
    headers: [],
    bodyType: 'none',
    bodyContent: '',
    rawContentType: 'text/plain',
    formData: [],
    urlEncoded: [],
    binaryFile: null,
    auth: defaultAuthConfig(),
    preRequestScript: '',
    preRequestLogs: [],
    preRequestError: null,
    testScript: '',
    testResults: [],
    testLogs: [],
    testError: null,
    settings: defaultRequestSettings(),
    isDirty: false,
    isSending: false,
    response: null,
    error: null,
    ...overrides
  };
}

describe('UrlBar.svelte component', () => {
  test('renders active HTTP method, URL value, and enabled Send button', () => {
    const tab = makeTab();
    requestTabs.set([tab]);
    activeTabId.set(tab.id);

    const { body } = render(UrlBar);
    expect(body).toContain('POST');
    expect(body).toContain('https://api.example.com/v1/login');
    expect(body).toContain('>Send<');
    expect(body).not.toContain('Sending...');
  });

  test('disables Send button when URL is blank and shows Sending state during execution', () => {
    const emptyTab = makeTab({ id: 'tab-empty', url: '   ', isSending: false });
    requestTabs.set([emptyTab]);
    activeTabId.set(emptyTab.id);

    const emptyRender = render(UrlBar);
    expect(emptyRender.body).toContain('disabled');

    const sendingTab = makeTab({ id: 'tab-sending', isSending: true });
    requestTabs.set([sendingTab]);
    activeTabId.set(sendingTab.id);

    const sendingRender = render(UrlBar);
    expect(sendingRender.body).toContain('Sending...');
    expect(sendingRender.body).toContain('disabled');
  });
});
