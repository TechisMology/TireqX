import { describe, expect, test } from 'bun:test';
import type { CollectionWithRequests } from '$lib/services/tauri';
import {
  buildWorkspaceSession,
  parseWorkspaceSession,
  resolveSessionAgainstCollections
} from '$lib/utils/sessionState';

describe('workspace sessionState persistence utilities', () => {
  test('buildWorkspaceSession persists saved tabs and meaningful drafts while skipping blank untitled tabs', () => {
    const session = buildWorkspaceSession(
      [
        {
          id: 'tab-blank',
          savedRequestId: null,
          collectionId: 'c1',
          name: 'Untitled Request',
          method: 'GET',
          url: '   '
        },
        {
          id: 'req-1',
          savedRequestId: 'req-1',
          collectionId: 'c1',
          name: 'Get Users',
          method: 'GET',
          url: 'https://api.test/users'
        },
        {
          id: 'tab-draft',
          savedRequestId: null,
          collectionId: 'c1',
          name: 'Quick Check',
          method: 'POST',
          url: 'https://api.test/health'
        }
      ],
      'tab-draft'
    );

    expect(session.version).toBe(1);
    expect(session.activeIndex).toBe(1);
    expect(session.tabs).toEqual([
      { kind: 'saved', savedRequestId: 'req-1' },
      {
        kind: 'draft',
        name: 'Quick Check',
        method: 'POST',
        url: 'https://api.test/health',
        collectionId: 'c1'
      }
    ]);
  });

  test('parseWorkspaceSession validates JSON and clamps out-of-range activeIndex', () => {
    expect(parseWorkspaceSession(null)).toBeNull();
    expect(parseWorkspaceSession('not-json')).toBeNull();
    expect(parseWorkspaceSession('{"version":2,"tabs":[]}')).toBeNull();

    const parsed = parseWorkspaceSession(
      JSON.stringify({
        version: 1,
        activeIndex: 99,
        tabs: [{ kind: 'saved', savedRequestId: 'req-1' }]
      })
    );
    expect(parsed).toEqual({
      version: 1,
      activeIndex: 0,
      tabs: [{ kind: 'saved', savedRequestId: 'req-1' }]
    });
  });

  test('resolveSessionAgainstCollections drops deleted saved requests and remaps stale draft collectionId', () => {
    const collections: CollectionWithRequests[] = [
      {
        id: 'col-live',
        name: 'Live API',
        sortOrder: 0,
        createdAt: 1,
        requests: [
          {
            id: 'req-alive',
            collectionId: 'col-live',
            name: 'Alive',
            method: 'GET',
            url: 'https://api.test/alive',
            params: [],
            headers: [],
            bodyType: 'none',
            bodyContent: '',
            rawContentType: 'text/plain',
            formData: [],
            urlEncoded: [],
            binaryFile: null,
            auth: {
              authType: 'none',
              token: '',
              username: '',
              password: '',
              apiKeyName: '',
              apiKeyValue: '',
              apiKeyIn: 'header'
            },
            sortOrder: 0,
            updatedAt: 1
          }
        ]
      }
    ];

    const resolved = resolveSessionAgainstCollections(
      {
        version: 1,
        activeIndex: 2,
        tabs: [
          { kind: 'saved', savedRequestId: 'req-deleted' },
          { kind: 'saved', savedRequestId: 'req-alive' },
          {
            kind: 'draft',
            name: 'Draft',
            method: 'GET',
            url: 'https://api.test/draft',
            collectionId: 'col-deleted'
          }
        ]
      },
      collections
    );

    expect(resolved).toEqual({
      version: 1,
      activeIndex: 1,
      tabs: [
        { kind: 'saved', savedRequestId: 'req-alive' },
        {
          kind: 'draft',
          name: 'Draft',
          method: 'GET',
          url: 'https://api.test/draft',
          collectionId: 'col-live'
        }
      ]
    });
  });
});
