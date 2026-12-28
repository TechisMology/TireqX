import type { CollectionWithRequests } from '$lib/services/tauri';

const SESSION_STORAGE_KEY = 'tireqx-workspace-session-v1';
const MAX_PERSISTED_TABS = 20;

export interface PersistedSavedTab {
  kind: 'saved';
  savedRequestId: string;
}

export interface PersistedDraftTab {
  kind: 'draft';
  name: string;
  method: string;
  url: string;
  collectionId: string | null;
}

export type PersistedTabEntry = PersistedSavedTab | PersistedDraftTab;

export interface PersistedWorkspaceSession {
  version: 1;
  activeIndex: number;
  tabs: PersistedTabEntry[];
}

export interface SessionTabLike {
  id: string;
  savedRequestId: string | null;
  collectionId: string | null;
  name: string;
  method: string;
  url: string;
}

/**
 * Serializes open workspace tabs into a lightweight, secret-free session snapshot.
 * Saved tabs store only their `savedRequestId` (re-hydrated from SQLite on launch); unsaved drafts
 * keep only basic non-sensitive metadata (`name`, `method`, `url`, `collectionId`).
 * @param {SessionTabLike[]} tabs - Currently open workspace tabs.
 * @param {string} activeTabId - Identifier of the currently focused tab.
 * @returns {PersistedWorkspaceSession} Compact session payload safe for `localStorage`.
 */
export function buildWorkspaceSession(
  tabs: SessionTabLike[],
  activeTabId: string
): PersistedWorkspaceSession {
  const entries: PersistedTabEntry[] = [];
  const seenSavedIds = new Set<string>();
  let activeIndex = 0;

  for (const tab of tabs) {
    if (entries.length >= MAX_PERSISTED_TABS) break;

    if (tab.savedRequestId) {
      if (seenSavedIds.has(tab.savedRequestId)) continue;
      seenSavedIds.add(tab.savedRequestId);
      if (tab.id === activeTabId) activeIndex = entries.length;
      entries.push({ kind: 'saved', savedRequestId: tab.savedRequestId });
      continue;
    }

    // Keep unsaved draft tabs only when the user actually started typing a URL or custom name.
    const isMeaningfulDraft =
      tab.url.trim() !== '' || (tab.name.trim() !== '' && tab.name.trim() !== 'Untitled Request');
    if (isMeaningfulDraft) {
      if (tab.id === activeTabId) activeIndex = entries.length;
      entries.push({
        kind: 'draft',
        name: tab.name.trim() || 'Untitled Request',
        method: tab.method,
        url: tab.url,
        collectionId: tab.collectionId
      });
    }
  }

  return {
    version: 1,
    activeIndex: entries.length > 0 ? Math.min(activeIndex, entries.length - 1) : 0,
    tabs: entries
  };
}

/**
 * Parses and validates a raw JSON session string loaded from `localStorage`.
 * @param {string | null} raw - Raw serialized JSON string.
 * @returns {PersistedWorkspaceSession | null} Validated session object, or `null` when invalid or empty.
 */
export function parseWorkspaceSession(raw: string | null): PersistedWorkspaceSession | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceSession>;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tabs)) return null;

    const tabs: PersistedTabEntry[] = [];
    for (const item of parsed.tabs) {
      if (tabs.length >= MAX_PERSISTED_TABS) break;
      if (!item || typeof item !== 'object') continue;
      if (item.kind === 'saved' && typeof item.savedRequestId === 'string' && item.savedRequestId.trim()) {
        tabs.push({ kind: 'saved', savedRequestId: item.savedRequestId });
      } else if (item.kind === 'draft' && typeof item.url === 'string') {
        tabs.push({
          kind: 'draft',
          name: typeof item.name === 'string' && item.name.trim() ? item.name : 'Untitled Request',
          method: typeof item.method === 'string' ? item.method : 'GET',
          url: item.url,
          collectionId: typeof item.collectionId === 'string' ? item.collectionId : null
        });
      }
    }

    if (tabs.length === 0) return null;
    const rawIdx = typeof parsed.activeIndex === 'number' && Number.isInteger(parsed.activeIndex)
      ? parsed.activeIndex
      : 0;
    const activeIndex = Math.max(0, Math.min(rawIdx, tabs.length - 1));
    return { version: 1, activeIndex, tabs };
  } catch {
    return null;
  }
}

/**
 * Filters a persisted session against currently existing SQLite collections so deleted requests are dropped cleanly.
 * @param {PersistedWorkspaceSession} session - Parsed session snapshot.
 * @param {CollectionWithRequests[]} collections - Fresh collections loaded from SQLite.
 * @returns {PersistedWorkspaceSession | null} Pruned session with valid active index, or `null` if nothing remains.
 */
export function resolveSessionAgainstCollections(
  session: PersistedWorkspaceSession,
  collections: CollectionWithRequests[]
): PersistedWorkspaceSession | null {
  const validRequestIds = new Set(
    collections.flatMap((col) => col.requests).map((req) => req.id)
  );
  const validCollectionIds = new Set(collections.map((col) => col.id));

  const nextTabs: PersistedTabEntry[] = [];
  let nextActiveIndex = 0;

  session.tabs.forEach((entry, idx) => {
    if (entry.kind === 'saved') {
      if (!validRequestIds.has(entry.savedRequestId)) return;
      if (idx === session.activeIndex) nextActiveIndex = nextTabs.length;
      nextTabs.push(entry);
    } else {
      if (idx === session.activeIndex) nextActiveIndex = nextTabs.length;
      nextTabs.push({
        ...entry,
        collectionId:
          entry.collectionId && validCollectionIds.has(entry.collectionId)
            ? entry.collectionId
            : (collections[0]?.id ?? null)
      });
    }
  });

  if (nextTabs.length === 0) return null;
  return {
    version: 1,
    activeIndex: Math.max(0, Math.min(nextActiveIndex, nextTabs.length - 1)),
    tabs: nextTabs
  };
}

/**
 * Persists the current open workspace tabs to `localStorage`.
 * @param {SessionTabLike[]} tabs - Current workspace tabs.
 * @param {string} activeTabId - Active tab ID.
 * @returns {void}
 */
export function saveWorkspaceSession(tabs: SessionTabLike[], activeTabId: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const snapshot = buildWorkspaceSession(tabs, activeTabId);
    if (snapshot.tabs.length === 0) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

/**
 * Loads the previously saved workspace tab session from `localStorage`.
 * @returns {PersistedWorkspaceSession | null} Restored session snapshot, or `null` if none exists.
 */
export function loadWorkspaceSession(): PersistedWorkspaceSession | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return parseWorkspaceSession(localStorage.getItem(SESSION_STORAGE_KEY));
  } catch {
    return null;
  }
}
