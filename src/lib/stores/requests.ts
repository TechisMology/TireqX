import { writable, derived, get } from 'svelte/store';
import {
  clearHistory as tauriClearHistory,
  createCollection as tauriCreateCollection,
  deleteEnvironment as tauriDeleteEnvironment,
  getCollections,
  getEnvironments,
  getHistory,
  isTauri,
  saveEnvironment as tauriSaveEnvironment,
  saveRequest as tauriSaveRequest,
  sendHttpRequest,
  setActiveEnvironment as tauriSetActiveEnvironment,
  type AuthConfig,
  type AuthType,
  type BinaryFilePayload,
  type BodyType,
  type CollectionWithRequests,
  type EnvironmentItem,
  type FormDataRow,
  type HistoryItem,
  type HttpResponsePayload,
  type KeyValueRow,
  type RequestItem
} from '$lib/services/tauri';
import {
  buildUrlWithParams,
  stripQueryFromUrl,
  syncParamsFromUrl
} from '$lib/utils/url';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export const HTTP_METHODS: HttpMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS'
];

export const BODY_TYPES: ReadonlyArray<{ id: BodyType; label: string; short: string }> = [
  { id: 'none',                  label: 'none',                  short: '' },
  { id: 'json',                  label: 'JSON',                  short: 'JSON' },
  { id: 'form-data',             label: 'form-data',             short: 'FORM' },
  { id: 'x-www-form-urlencoded', label: 'x-www-form-urlencoded', short: 'URL' },
  { id: 'raw',                   label: 'raw',                   short: 'RAW' },
  { id: 'binary',                label: 'binary',                short: 'BIN' }
];

export const RAW_CONTENT_TYPES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'text/plain',             label: 'Text (text/plain)' },
  { id: 'application/xml',        label: 'XML (application/xml)' },
  { id: 'text/html',              label: 'HTML (text/html)' },
  { id: 'application/javascript', label: 'JavaScript (application/javascript)' }
];

export const AUTH_TYPES: ReadonlyArray<{ id: AuthType; label: string; short: string }> = [
  { id: 'none',    label: 'No Auth',      short: '' },
  { id: 'bearer',  label: 'Bearer Token', short: 'Bearer' },
  { id: 'basic',   label: 'Basic Auth',   short: 'Basic' },
  { id: 'api-key', label: 'API Key',      short: 'Key' }
];

export interface WorkspaceTab {
  id: string;
  collectionId: string | null;
  savedRequestId: string | null;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValueRow[];
  headers: KeyValueRow[];
  bodyType: BodyType;
  bodyContent: string;
  rawContentType: string;
  formData: FormDataRow[];
  urlEncoded: KeyValueRow[];
  binaryFile: BinaryFilePayload | null;
  auth: AuthConfig;
  isDirty: boolean;
  isSending: boolean;
  response: HttpResponsePayload | null;
  error: string | null;
}

/**
 * Creates a blank key-value row for Params, Headers, or URL-encoded form tables.
 * @returns {KeyValueRow} Empty key-value row with a generated ID.
 */
function emptyRow(): KeyValueRow {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    enabled: false,
    key: '',
    value: '',
    description: ''
  };
}

/**
 * Creates a blank multipart form-data row.
 * @param {boolean} [enabled=false] - Whether the new row is enabled by default.
 * @returns {FormDataRow} Empty form-data row initialized as a text field.
 */
export function emptyFormDataRow(enabled = false): FormDataRow {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    enabled,
    key: '',
    fieldType: 'text',
    value: '',
    fileName: '',
    mimeType: '',
    fileSize: 0,
    fileBase64: '',
    description: ''
  };
}

/**
 * Builds a normalized `AuthConfig` object with safe defaults.
 * @param {Partial<AuthConfig>} [auth] - Optional partial authorization configuration.
 * @returns {AuthConfig} Complete authorization configuration object.
 */
export function defaultAuthConfig(auth?: Partial<AuthConfig>): AuthConfig {
  const validTypes: AuthType[] = ['none', 'bearer', 'basic', 'api-key'];
  const authType: AuthType =
    auth?.authType && (validTypes as string[]).includes(auth.authType)
      ? (auth.authType as AuthType)
      : 'none';
  const apiKeyIn: 'header' | 'query' = auth?.apiKeyIn === 'query' ? 'query' : 'header';

  return {
    authType,
    token: auth?.token ?? '',
    username: auth?.username ?? '',
    password: auth?.password ?? '',
    apiKeyName: auth?.apiKeyName ?? '',
    apiKeyValue: auth?.apiKeyValue ?? '',
    apiKeyIn
  };
}

/**
 * Ensures key-value tables always end with an empty placeholder row for inline entry.
 * @param {KeyValueRow[]} rows - Existing key-value rows.
 * @returns {KeyValueRow[]} Rows array guaranteed to have a blank row at the end.
 */
function ensureTrailingEmptyRow(rows: KeyValueRow[]): KeyValueRow[] {
  const last = rows[rows.length - 1];
  if (!last || last.key || last.value || last.description) {
    return [...rows, emptyRow()];
  }
  return rows;
}

/**
 * Ensures form-data tables always end with an empty placeholder row.
 * @param {FormDataRow[]} rows - Existing form-data rows.
 * @returns {FormDataRow[]} Form-data array guaranteed to end with a blank row.
 */
function ensureTrailingEmptyFormRow(rows: FormDataRow[]): FormDataRow[] {
  const last = rows[rows.length - 1];
  if (!last || last.key || last.value || last.fileName || last.description) {
    return [...rows, emptyFormDataRow(false)];
  }
  return rows;
}

/**
 * Normalizes an arbitrary HTTP method string into a supported `HttpMethod`.
 * @param {string} method - Raw HTTP method string.
 * @returns {HttpMethod} Validated uppercase HTTP method, defaulting to `'GET'`.
 */
function normalizeMethod(method: string): HttpMethod {
  const upper = method.toUpperCase();
  if (upper === 'DEL') return 'DELETE';
  if ((HTTP_METHODS as string[]).includes(upper)) return upper as HttpMethod;
  return 'GET';
}

/**
 * Normalizes a body type identifier into a supported `BodyType`.
 * @param {string | undefined} bt - Raw body type string.
 * @returns {BodyType} Validated body type, defaulting to `'none'`.
 */
function normalizeBodyType(bt: string | undefined): BodyType {
  const valid: BodyType[] = ['none', 'json', 'form-data', 'x-www-form-urlencoded', 'raw', 'binary'];
  if (bt && (valid as string[]).includes(bt)) return bt as BodyType;
  return 'none';
}

const initialDefaultParams = ensureTrailingEmptyRow([
  { id: '1', enabled: true, key: 'page', value: '1', description: 'Page number' },
  { id: '2', enabled: true, key: 'limit', value: '10', description: 'Items per page' }
]);

const defaultTab: WorkspaceTab = {
  id: '1',
  collectionId: 'user-service',
  savedRequestId: 'get-users',
  name: 'Get Users',
  method: 'GET',
  url: buildUrlWithParams('https://jsonplaceholder.typicode.com/users', initialDefaultParams),
  params: initialDefaultParams,
  headers: ensureTrailingEmptyRow([]),
  bodyType: 'none',
  bodyContent: '',
  rawContentType: 'text/plain',
  formData: [emptyFormDataRow(false)],
  urlEncoded: [emptyRow()],
  binaryFile: null,
  auth: defaultAuthConfig(),
  isDirty: false,
  isSending: false,
  response: null,
  error: null
};

export const collections = writable<CollectionWithRequests[]>([]);
export const environments = writable<EnvironmentItem[]>([]);
export const historyItems = writable<HistoryItem[]>([]);
export const requestTabs = writable<WorkspaceTab[]>([defaultTab]);
export const activeTabId = writable<string>('1');
export const activeEnvironmentId = writable<string | null>(null);

export const activeTab = derived(
  [requestTabs, activeTabId],
  ([$tabs, $activeId]) => $tabs.find((t) => t.id === $activeId) ?? $tabs[0] ?? null
);

export const activeEnvironment = derived(
  [environments, activeEnvironmentId],
  ([$envs, $activeId]) => $envs.find((e) => e.id === $activeId) ?? null
);

export const activeEnvironmentName = derived(
  activeEnvironment,
  ($env) => $env?.name ?? 'No Environment'
);

/**
 * Converts a persisted `RequestItem` into an editable `WorkspaceTab`.
 * @param {RequestItem} req - Saved request loaded from SQLite.
 * @param {string} [idOverride] - Optional tab ID override for opening duplicate views.
 * @returns {WorkspaceTab} Initialized workspace tab state.
 */
function mapRequestToTab(req: RequestItem, idOverride?: string): WorkspaceTab {
  const hasStoredParams = (req.params ?? []).some((p) => p.key.trim() !== '');
  const params = hasStoredParams
    ? ensureTrailingEmptyRow(req.params ?? [])
    : syncParamsFromUrl(req.url, []);
  const url = hasStoredParams ? buildUrlWithParams(req.url, params) : req.url;

  return {
    id: idOverride ?? req.id,
    collectionId: req.collectionId,
    savedRequestId: req.id,
    name: req.name,
    method: normalizeMethod(req.method),
    url,
    params,
    headers: ensureTrailingEmptyRow(req.headers ?? []),
    bodyType: normalizeBodyType(req.bodyType),
    bodyContent: req.bodyContent ?? '',
    rawContentType: req.rawContentType || 'text/plain',
    formData: ensureTrailingEmptyFormRow(req.formData ?? []),
    urlEncoded: ensureTrailingEmptyRow(req.urlEncoded ?? []),
    binaryFile: req.binaryFile ?? null,
    auth: defaultAuthConfig(req.auth),
    isDirty: false,
    isSending: false,
    response: null,
    error: null
  };
}

/**
 * Loads collections, environments, and request history from SQLite when running in Tauri.
 * @returns {Promise<void>}
 */
export async function initWorkspace() {
  if (!isTauri()) return;

  try {
    const [cols, envs, hist] = await Promise.all([
      getCollections(),
      getEnvironments(),
      getHistory(50)
    ]);

    collections.set(cols);
    environments.set(envs);
    historyItems.set(hist);

    const activeEnv = envs.find((e) => e.isActive);
    activeEnvironmentId.set(activeEnv?.id ?? null);

    const firstReq = cols.flatMap((c) => c.requests)[0];
    if (firstReq) {
      requestTabs.set([mapRequestToTab(firstReq, firstReq.id)]);
      activeTabId.set(firstReq.id);
    }
  } catch (err) {
    console.error('Failed to initialize workspace from SQLite:', err);
  }
}

/**
 * Opens a new untitled GET request tab and makes it active.
 * @returns {void}
 */
export function addRequestTab() {
  const nextId = `tab-${Date.now()}`;
  const defaultCollectionId = get(collections)[0]?.id ?? null;
  const newTab: WorkspaceTab = {
    id: nextId,
    collectionId: defaultCollectionId,
    savedRequestId: null,
    name: 'Untitled Request',
    method: 'GET',
    url: '',
    params: [emptyRow()],
    headers: [emptyRow()],
    bodyType: 'none',
    bodyContent: '',
    rawContentType: 'text/plain',
    formData: [emptyFormDataRow(false)],
    urlEncoded: [emptyRow()],
    binaryFile: null,
    auth: defaultAuthConfig(),
    isDirty: true,
    isSending: false,
    response: null,
    error: null
  };
  requestTabs.update((tabs) => [...tabs, newTab]);
  activeTabId.set(nextId);
}

/**
 * Closes a request tab by ID and selects an adjacent fallback tab if needed.
 * @param {string} id - Tab ID to close.
 * @returns {void}
 */
export function closeRequestTab(id: string) {
  const currentId = get(activeTabId);
  let nextActiveId = currentId;

  requestTabs.update((tabs) => {
    const idx = tabs.findIndex((t) => t.id === id);
    const filtered = tabs.filter((t) => t.id !== id);
    if (currentId === id) {
      const fallback = filtered[idx] ?? filtered[idx - 1] ?? filtered[0];
      nextActiveId = fallback?.id ?? '';
    }
    return filtered;
  });

  if (nextActiveId !== currentId) {
    activeTabId.set(nextActiveId);
  }
}

/**
 * Focuses an already-open tab for a saved request or opens it in a new tab.
 * @param {RequestItem} req - Collection request item to open.
 * @returns {void}
 */
export function openRequestInTab(req: RequestItem) {
  const existing = get(requestTabs).find((t) => t.savedRequestId === req.id);
  if (existing) {
    activeTabId.set(existing.id);
    return;
  }

  const newTab = mapRequestToTab(req, `req-${req.id}-${Date.now()}`);
  requestTabs.update((tabs) => [...tabs, newTab]);
  activeTabId.set(newTab.id);
}

/**
 * Opens a historical execution snapshot in a request tab for inspection or replay.
 * @param {HistoryItem} item - History record from SQLite.
 * @returns {void}
 */
export function openHistoryInTab(item: HistoryItem) {
  const tabId = `hist-${item.id}`;
  const existing = get(requestTabs).find((t) => t.id === tabId);
  if (existing) {
    activeTabId.set(existing.id);
    return;
  }

  const storedParams = item.request.params ?? [];
  const params = storedParams.some((p) => p.key.trim() !== '')
    ? ensureTrailingEmptyRow(storedParams)
    : syncParamsFromUrl(item.url, []);

  const newTab: WorkspaceTab = {
    id: tabId,
    collectionId: get(collections)[0]?.id ?? null,
    savedRequestId: null,
    name: item.url.replace(/^https?:\/\//, '').slice(0, 28) || 'History Request',
    method: normalizeMethod(item.method),
    url: item.url,
    params,
    headers: ensureTrailingEmptyRow(item.request.headers ?? []),
    bodyType: normalizeBodyType(item.request.bodyType),
    bodyContent: item.request.bodyContent ?? '',
    rawContentType: item.request.rawContentType || 'text/plain',
    formData: ensureTrailingEmptyFormRow(item.request.formData ?? []),
    urlEncoded: ensureTrailingEmptyRow(item.request.urlEncoded ?? []),
    binaryFile: item.request.binaryFile ?? null,
    auth: defaultAuthConfig(item.request.auth),
    isDirty: false,
    isSending: false,
    response: item.response,
    error: item.status === null ? item.statusText : null
  };

  requestTabs.update((tabs) => [...tabs, newTab]);
  activeTabId.set(tabId);
}

/**
 * Applies a partial update to the currently active request tab.
 * @param {Partial<WorkspaceTab>} patch - Fields to merge into the active tab.
 * @param {boolean} [markDirty=true] - Whether to flag the tab as having unsaved changes.
 * @returns {void}
 */
export function updateActiveTab(patch: Partial<WorkspaceTab>, markDirty = true) {
  const currentId = get(activeTabId);
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === currentId
        ? { ...t, ...patch, isDirty: markDirty ? true : t.isDirty }
        : t
    )
  );
}

/**
 * Updates the HTTP method of the currently active request tab.
 * @param {HttpMethod} method - Selected HTTP method.
 * @returns {void}
 */
export function updateActiveMethod(method: HttpMethod) {
  updateActiveTab({ method });
}

/**
 * Updates the active tab URL and synchronizes its Query Parameters table.
 * @param {string} url - New URL string from the URL input bar.
 * @returns {void}
 */
export function updateActiveUrl(url: string) {
  const currentId = get(activeTabId);
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === currentId
        ? {
            ...t,
            url,
            params: syncParamsFromUrl(url, t.params),
            isDirty: true
          }
        : t
    )
  );
}

/**
 * Updates the active tab's query parameters and rebuilds its URL query string.
 * @param {KeyValueRow[]} params - Updated query parameter rows.
 * @returns {void}
 */
export function updateActiveParams(params: KeyValueRow[]) {
  const currentId = get(activeTabId);
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === currentId
        ? {
            ...t,
            params,
            url: buildUrlWithParams(t.url, params),
            isDirty: true
          }
        : t
    )
  );
}

/**
 * Partially updates the active tab's authorization settings and marks it dirty.
 * @param {Partial<AuthConfig>} patch - Authorization fields to merge.
 * @returns {void}
 */
export function updateActiveAuth(patch: Partial<AuthConfig>) {
  const currentId = get(activeTabId);
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === currentId
        ? {
            ...t,
            auth: defaultAuthConfig({ ...t.auth, ...patch }),
            isDirty: true
          }
        : t
    )
  );
}

/**
 * Replaces `{{variable}}` placeholders in a string using active environment variables.
 * @param {string} text - Input string that may contain `{{key}}` tokens.
 * @param {Record<string, string>} vars - Map of active environment variable key/value pairs.
 * @returns {string} String with matching template variables substituted.
 */
function resolveVariables(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (match, key) =>
    key in vars ? vars[key] : match
  );
}

/**
 * Executes the active request tab with resolved environment variables and updates response state.
 * @returns {Promise<void>}
 */
export async function sendActiveRequest() {
  const tab = get(activeTab);
  if (!tab || tab.isSending) return;

  const env = get(activeEnvironment);
  const vars: Record<string, string> = {};
  if (env) {
    for (const v of env.variables) {
      if (v.enabled && v.key.trim()) {
        vars[v.key.trim()] = v.value;
      }
    }
  }

  const tabId = tab.id;
  requestTabs.update((tabs) =>
    tabs.map((t) => (t.id === tabId ? { ...t, isSending: true, error: null } : t))
  );

  try {
    const resolvedParams = tab.params
      .filter((p) => p.key.trim() !== '')
      .map((p) => ({
        ...p,
        key: resolveVariables(p.key, vars),
        value: resolveVariables(p.value, vars)
      }));

    const resolvedHeaders = tab.headers
      .filter((h) => h.key.trim() !== '')
      .map((h) => ({
        ...h,
        key: resolveVariables(h.key, vars),
        value: resolveVariables(h.value, vars)
      }));

    const resolvedFormData = tab.formData
      .filter((f) => f.key.trim() !== '')
      .map((f) => ({
        ...f,
        key: resolveVariables(f.key, vars),
        value: f.fieldType === 'text' ? resolveVariables(f.value, vars) : f.value
      }));

    const resolvedUrlEncoded = tab.urlEncoded
      .filter((u) => u.key.trim() !== '')
      .map((u) => ({
        ...u,
        key: resolveVariables(u.key, vars),
        value: resolveVariables(u.value, vars)
      }));

    const resolvedAuth: AuthConfig = {
      authType: tab.auth.authType,
      token: resolveVariables(tab.auth.token, vars),
      username: resolveVariables(tab.auth.username, vars),
      password: resolveVariables(tab.auth.password, vars),
      apiKeyName: resolveVariables(tab.auth.apiKeyName, vars),
      apiKeyValue: resolveVariables(tab.auth.apiKeyValue, vars),
      apiKeyIn: tab.auth.apiKeyIn
    };

    const baseUrl = stripQueryFromUrl(tab.url);

    const response = await sendHttpRequest({
      method: tab.method,
      url: resolveVariables(baseUrl, vars),
      params: resolvedParams,
      headers: resolvedHeaders,
      bodyType: tab.bodyType,
      bodyContent: resolveVariables(tab.bodyContent, vars),
      rawContentType: tab.rawContentType,
      formData: resolvedFormData,
      urlEncoded: resolvedUrlEncoded,
      binaryFile: tab.binaryFile,
      auth: resolvedAuth
    });

    requestTabs.update((tabs) =>
      tabs.map((t) =>
        t.id === tabId ? { ...t, isSending: false, response, error: null } : t
      )
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    requestTabs.update((tabs) =>
      tabs.map((t) =>
        t.id === tabId ? { ...t, isSending: false, error: message } : t
      )
    );
  } finally {
    if (isTauri()) {
      const hist = await getHistory(50).catch(() => null);
      if (hist) historyItems.set(hist);
    }
  }
}

/**
 * Persists the currently active request tab to SQLite and refreshes the collections tree.
 * @param {string} [customName] - Optional override for the saved request name.
 * @returns {Promise<void>}
 */
export async function saveActiveTab(customName?: string) {
  const tab = get(activeTab);
  if (!tab || !isTauri()) return;

  let targetCollectionId = tab.collectionId;
  if (!targetCollectionId) {
    const cols = get(collections);
    if (cols.length > 0) {
      targetCollectionId = cols[0].id;
    } else {
      const created = await tauriCreateCollection('My Collection');
      targetCollectionId = created.id;
    }
  }

  const saved = await tauriSaveRequest({
    id: tab.savedRequestId ?? '',
    collectionId: targetCollectionId,
    name: (customName ?? tab.name).trim() || 'Untitled Request',
    method: tab.method,
    url: tab.url,
    params: tab.params.filter((r) => r.key.trim() || r.value.trim() || r.description.trim()),
    headers: tab.headers.filter((r) => r.key.trim() || r.value.trim() || r.description.trim()),
    bodyType: tab.bodyType,
    bodyContent: tab.bodyContent,
    rawContentType: tab.rawContentType,
    formData: tab.formData.filter(
      (r) => r.key.trim() || r.value.trim() || r.fileName.trim() || r.description.trim()
    ),
    urlEncoded: tab.urlEncoded.filter((r) => r.key.trim() || r.value.trim() || r.description.trim()),
    binaryFile: tab.binaryFile,
    auth: tab.auth,
    sortOrder: 0,
    updatedAt: Date.now()
  });

  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === tab.id
        ? {
            ...t,
            collectionId: saved.collectionId,
            savedRequestId: saved.id,
            name: saved.name,
            isDirty: false
          }
        : t
    )
  );

  collections.set(await getCollections());
}

/**
 * Creates a new collection in SQLite and reloads the collections store.
 * @param {string} name - Display name for the new collection.
 * @returns {Promise<void>}
 */
export async function createNewCollection(name: string) {
  if (!isTauri() || !name.trim()) return;
  await tauriCreateCollection(name.trim());
  collections.set(await getCollections());
}

/**
 * Sets the active environment in both store state and SQLite.
 * @param {string | null} id - Target environment ID or `null` to deactivate.
 * @returns {Promise<void>}
 */
export async function selectEnvironment(id: string | null) {
  activeEnvironmentId.set(id);
  if (!isTauri()) return;
  await tauriSetActiveEnvironment(id);
  environments.set(await getEnvironments());
}

/**
 * Creates a new environment pre-populated with a starter `baseUrl` variable and activates it.
 * @param {string} name - Name for the new environment.
 * @returns {Promise<void>}
 */
export async function createNewEnvironment(name: string) {
  if (!isTauri() || !name.trim()) return;
  const saved = await tauriSaveEnvironment({
    id: '',
    name: name.trim(),
    variables: [{ id: String(Date.now()), enabled: true, key: 'baseUrl', value: 'https://api.example.com' }],
    isActive: true,
    updatedAt: Date.now()
  });
  activeEnvironmentId.set(saved.id);
  environments.set(await getEnvironments());
}

/**
 * Saves modifications to an existing environment and refreshes the environments store.
 * @param {EnvironmentItem} env - Updated environment object.
 * @returns {Promise<void>}
 */
export async function saveEnvironmentItem(env: EnvironmentItem) {
  if (!isTauri()) return;
  await tauriSaveEnvironment(env);
  environments.set(await getEnvironments());
}

/**
 * Deletes an environment by ID and clears active selection if it was active.
 * @param {string} id - Environment ID to delete.
 * @returns {Promise<void>}
 */
export async function removeEnvironment(id: string) {
  if (!isTauri()) return;
  await tauriDeleteEnvironment(id);
  if (get(activeEnvironmentId) === id) {
    activeEnvironmentId.set(null);
  }
  environments.set(await getEnvironments());
}

/**
 * Clears request execution history in SQLite and resets the local history store.
 * @returns {Promise<void>}
 */
export async function clearAllHistory() {
  if (isTauri()) {
    await tauriClearHistory();
  }
  historyItems.set([]);
}
