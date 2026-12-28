import { describe, expect, test } from 'bun:test';
import { render } from 'svelte/server';
import ResponseArea from '$lib/components/features/response/ResponseArea.svelte';
import {
  activeTabId,
  defaultAuthConfig,
  defaultRequestSettings,
  requestTabs,
  type WorkspaceTab
} from '$lib/stores/requests';

/**
 * Builds a workspace tab fixture for ResponseArea rendering states.
 * @param {Partial<WorkspaceTab>} [overrides] - Optional state overrides.
 * @returns {WorkspaceTab} Configured workspace tab.
 */
function makeTab(overrides: Partial<WorkspaceTab> = {}): WorkspaceTab {
  return {
    id: 'tab-res-test',
    collectionId: null,
    savedRequestId: null,
    name: 'Response Test',
    method: 'GET',
    url: 'https://api.example.com/users',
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

describe('ResponseArea.svelte component', () => {
  test('renders error banner when request fails', () => {
    const tab = makeTab({ error: 'Connection refused' });
    requestTabs.set([tab]);
    activeTabId.set(tab.id);

    const { body } = render(ResponseArea);
    expect(body).toContain('Request Failed');
    expect(body).toContain('Connection refused');
  });

  test('renders HTTP status, duration, header/cookie counts, and test result summary badge', () => {
    const tab = makeTab({
      id: 'tab-res-ok',
      response: {
        status: 200,
        statusText: 'OK',
        durationMs: 42,
        sizeBytes: 24,
        headerBytes: 64,
        headers: [
          { key: 'Content-Type', value: 'application/json' },
          { key: 'Set-Cookie', value: 'sid=xyz; HttpOnly; Path=/' }
        ],
        body: '{"ok":true,"count":3}',
        timing: { ttfbMs: 30, downloadMs: 12, totalMs: 42 }
      },
      testResults: [
        { name: 'status is 200', passed: true, error: null, durationMs: 1 },
        { name: 'count is 5', passed: false, error: 'expected 3 to equal 5', durationMs: 1 }
      ]
    });
    requestTabs.set([tab]);
    activeTabId.set(tab.id);

    const { body } = render(ResponseArea);
    expect(body).toContain('200 OK');
    expect(body).toContain('42 ms');
    expect(body).toContain('Headers');
    expect(body).toContain('Cookies');
    expect(body).toContain('Test Results');
    expect(body).toContain('1/2');
  });
});
