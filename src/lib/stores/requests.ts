import { writable, derived, get } from 'svelte/store';
import {
  clearCookies as tauriClearCookies,
  clearHistory as tauriClearHistory,
  completeBridgeSend,
  createCollection as tauriCreateCollection,
  createFolder as tauriCreateFolder,
  deleteCollection as tauriDeleteCollection,
  deleteCookie as tauriDeleteCookie,
  deleteEnvironment as tauriDeleteEnvironment,
  deleteFolder as tauriDeleteFolder,
  deleteRequest as tauriDeleteRequest,
  getCollections,
  getCookies,
  getEnvironments,
  getGlobalVariables,
  getHistory,
  isTauri,
  onBackendEvent,
  renameCollection as tauriRenameCollection,
  renameFolder as tauriRenameFolder,
  renameRequest as tauriRenameRequest,
  saveCookie as tauriSaveCookie,
  saveEnvironment as tauriSaveEnvironment,
  saveGlobalVariables as tauriSaveGlobalVariables,
  saveRequest as tauriSaveRequest,
  sendHttpRequest,
  setActiveEnvironment as tauriSetActiveEnvironment,
  type AuthConfig,
  type AuthType,
  type BinaryFilePayload,
  type BodyType,
  type BridgeSendOutcome,
  type CollectionWithRequests,
  type CookieItem,
  type EnvironmentItem,
  type EnvironmentVar,
  type FolderItem,
  type FormDataRow,
  type HistoryItem,
  type HttpResponsePayload,
  type KeyValueRow,
  type RequestItem,
  type RequestSettings
} from '$lib/services/tauri';
import {
  buildUrlWithParams,
  stripQueryFromUrl,
  syncParamsFromUrl
} from '$lib/utils/url';
import { createSerialQueue } from '$lib/utils/asyncQueue';
import {
  loadWorkspaceSession,
  resolveSessionAgainstCollections,
  saveWorkspaceSession
} from '$lib/utils/sessionState';
import type { ParsedCurlRequest } from '$lib/utils/curlImport';
import type { ImportedCollectionData } from '$lib/utils/collectionImport';
import type { ImportedEnvironmentData } from '$lib/utils/environmentTransfer';
import {
  activeSettingsSection,
  appSettings,
  settingsOpen,
  type SettingsSectionId
} from '$lib/stores/settings';
import {
  executePreRequestScript,
  type PreRequestExecutionResult,
  type ScriptLogEntry
} from '$lib/utils/preRequestScript';
import {
  executeTestScript,
  type TestAssertionResult,
  type TestScriptExecutionResult
} from '$lib/utils/testScript';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';
export type SidebarTabId = 'collections' | 'history' | 'environments' | 'settings';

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
  folderId?: string | null;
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
  preRequestScript: string;
  preRequestLogs: ScriptLogEntry[];
  preRequestError: string | null;
  testScript: string;
  testResults: TestAssertionResult[];
  testLogs: ScriptLogEntry[];
  testError: string | null;
  settings: RequestSettings;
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
 * Builds a normalized per-request `RequestSettings` object where `null` means inherit global App Settings.
 * @param {Partial<RequestSettings> | null | undefined} input - Optional partial per-request override settings.
 * @returns {RequestSettings} Sanitized per-request settings object.
 */
export function defaultRequestSettings(input?: Partial<RequestSettings> | null): RequestSettings {
  const src = input ?? {};
  const timeoutMs =
    typeof src.timeoutMs === 'number' && Number.isFinite(src.timeoutMs)
      ? Math.min(600_000, Math.max(0, Math.round(src.timeoutMs)))
      : null;
  const maxRedirects =
    typeof src.maxRedirects === 'number' && Number.isFinite(src.maxRedirects)
      ? Math.min(50, Math.max(1, Math.round(src.maxRedirects)))
      : null;

  return {
    timeoutMs,
    verifySsl: typeof src.verifySsl === 'boolean' ? src.verifySsl : null,
    followRedirects: typeof src.followRedirects === 'boolean' ? src.followRedirects : null,
    maxRedirects,
    userAgent: typeof src.userAgent === 'string' ? src.userAgent : null,
    saveHistory: typeof src.saveHistory === 'boolean' ? src.saveHistory : null
  };
}

/**
 * Counts how many per-request settings currently override the global App Settings defaults.
 * @param {RequestSettings | null | undefined} settings - Per-request settings object.
 * @returns {number} Number of active custom override fields.
 */
export function countActiveRequestSettings(settings?: RequestSettings | null): number {
  if (!settings) return 0;
  let count = 0;
  if (settings.timeoutMs !== null && settings.timeoutMs !== undefined) count++;
  if (settings.verifySsl !== null && settings.verifySsl !== undefined) count++;
  if (settings.followRedirects !== null && settings.followRedirects !== undefined) count++;
  if (settings.maxRedirects !== null && settings.maxRedirects !== undefined) count++;
  if (settings.userAgent !== null && settings.userAgent !== undefined) count++;
  if (settings.saveHistory !== null && settings.saveHistory !== undefined) count++;
  return count;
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

const defaultTab: WorkspaceTab = {
  id: 'tab-initial',
  collectionId: null,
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
  error: null
};

export const collections = writable<CollectionWithRequests[]>([]);
export const environments = writable<EnvironmentItem[]>([]);
export const globalVariables = writable<EnvironmentVar[]>([]);
export const historyItems = writable<HistoryItem[]>([]);
export const cookies = writable<CookieItem[]>([]);
export const requestTabs = writable<WorkspaceTab[]>([defaultTab]);
export const activeTabId = writable<string>('tab-initial');
export const activeEnvironmentId = writable<string | null>(null);
export const editingEnvironmentId = writable<string | null>(null);
export const editingGlobals = writable<boolean>(false);
export const saveModalOpen = writable<boolean>(false);
export const saveModalMode = writable<'save' | 'save-as'>('save');
export const isSavingTab = writable<boolean>(false);
export const lastSavedTabId = writable<string | null>(null);
export const sidebarTab = writable<SidebarTabId>('collections');
export const sidebarDrawerOpen = writable<boolean>(true);
export const collectionSearchFocusPending = writable<boolean>(false);
export const workspaceInitError = writable<string | null>(null);

export const activeTab = derived(
  [requestTabs, activeTabId],
  ([$tabs, $activeId]) => $tabs.find((t) => t.id === $activeId) ?? $tabs[0] ?? null
);

export const activeEnvironment = derived(
  [environments, activeEnvironmentId],
  ([$envs, $activeId]) => $envs.find((e) => e.id === $activeId) ?? null
);

export const editingEnvironment = derived(
  [environments, editingEnvironmentId],
  ([$envs, $editId]) => $envs.find((e) => e.id === $editId) ?? null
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
    folderId: req.folderId ?? null,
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
    preRequestScript: req.preRequestScript ?? '',
    preRequestLogs: [],
    preRequestError: null,
    testScript: req.testScript ?? '',
    testResults: [],
    testLogs: [],
    testError: null,
    settings: defaultRequestSettings(req.settings),
    isDirty: false,
    isSending: false,
    response: null,
    error: null
  };
}

let sessionPersistenceReady = false;
let sessionSaveTimer: ReturnType<typeof setTimeout> | null = null;
let sessionSubscribersAttached = false;

/**
 * Immediately saves the current open workspace tabs and active tab selection to local storage.
 * @returns {void}
 */
export function persistWorkspaceSessionNow(): void {
  if (!sessionPersistenceReady) return;
  if (sessionSaveTimer) {
    clearTimeout(sessionSaveTimer);
    sessionSaveTimer = null;
  }
  saveWorkspaceSession(get(requestTabs), get(activeTabId));
}

/**
 * Schedules a debounced workspace session save whenever tabs or active tab selection change.
 * @returns {void}
 */
function scheduleWorkspaceSessionSave(): void {
  if (!sessionPersistenceReady) return;
  if (sessionSaveTimer) clearTimeout(sessionSaveTimer);
  sessionSaveTimer = setTimeout(() => {
    sessionSaveTimer = null;
    saveWorkspaceSession(get(requestTabs), get(activeTabId));
  }, 200);
}

/**
 * Attaches reactive subscribers once so tab changes are automatically persisted across restarts.
 * @returns {void}
 */
function ensureSessionSubscribers(): void {
  if (sessionSubscribersAttached) return;
  sessionSubscribersAttached = true;
  requestTabs.subscribe(() => scheduleWorkspaceSessionSave());
  activeTabId.subscribe(() => scheduleWorkspaceSessionSave());
}

/**
 * Loads collections, environments, and request history from SQLite when running in Tauri,
 * restoring the previously open tabs when a valid session snapshot exists.
 * @returns {Promise<void>}
 */
export async function initWorkspace() {
  if (!isTauri()) return;

  try {
    workspaceInitError.set(null);
    const historyLimit = get(appSettings).historyLimit;
    const [cols, envs, globals, hist, jarCookies] = await Promise.all([
      getCollections(),
      getEnvironments(),
      getGlobalVariables(),
      getHistory(historyLimit),
      getCookies()
    ]);

    collections.set(cols);
    environments.set(envs);
    globalVariables.set(globals);
    historyItems.set(hist);
    cookies.set(jarCookies);

    const activeEnv = envs.find((e) => e.isActive);
    activeEnvironmentId.set(activeEnv?.id ?? null);

    const requestById = new Map(cols.flatMap((c) => c.requests).map((req) => [req.id, req]));
    const savedSession = loadWorkspaceSession();
    const resolvedSession = savedSession
      ? resolveSessionAgainstCollections(savedSession, cols)
      : null;

    if (resolvedSession && resolvedSession.tabs.length > 0) {
      const restoredTabs: WorkspaceTab[] = [];
      resolvedSession.tabs.forEach((entry, idx) => {
        if (entry.kind === 'saved') {
          const req = requestById.get(entry.savedRequestId);
          if (req) restoredTabs.push(mapRequestToTab(req, req.id));
        } else {
          const url = entry.url ?? '';
          restoredTabs.push({
            id: `tab-restored-${Date.now()}-${idx}`,
            collectionId: entry.collectionId,
            savedRequestId: null,
            name: entry.name,
            method: normalizeMethod(entry.method),
            url,
            params: ensureTrailingEmptyRow(syncParamsFromUrl(url, [])),
            headers: [emptyRow()],
            bodyType: 'none',
            bodyContent: '',
            rawContentType: 'text/plain',
            formData: [emptyFormDataRow(false)],
            urlEncoded: [emptyRow()],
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
            isDirty: true,
            isSending: false,
            response: null,
            error: null
          });
        }
      });

      if (restoredTabs.length > 0) {
        const activeIdx = Math.min(resolvedSession.activeIndex, restoredTabs.length - 1);
        requestTabs.set(restoredTabs);
        activeTabId.set(restoredTabs[activeIdx].id);
      }
    } else {
      const firstReq = cols.flatMap((c) => c.requests)[0];
      if (firstReq) {
        requestTabs.set([mapRequestToTab(firstReq, firstReq.id)]);
        activeTabId.set(firstReq.id);
      }
    }

    sessionPersistenceReady = true;
    ensureSessionSubscribers();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Failed to initialize workspace from SQLite:', err);
    workspaceInitError.set(`Failed to load local workspace: ${message}`);
  }
}

/**
 * Reloads collections and environments written by a bridged MCP tool, keeping open tabs untouched.
 * @returns {Promise<boolean>} `false` when local edits happened meanwhile and the reload must be retried.
 */
async function refreshExternalChanges(): Promise<boolean> {
  if (envSaveTimers.size > 0) return false;
  const colsBefore = get(collections);
  const envsBefore = get(environments);
  const [cols, envs] = await Promise.all([getCollections(), getEnvironments()]);
  if (
    envSaveTimers.size > 0 ||
    get(collections) !== colsBefore ||
    get(environments) !== envsBefore
  ) {
    return false;
  }
  collections.set(cols);
  environments.set(envs);
  return true;
}

/**
 * Applies a bridged change, waiting briefly while local edits are still being saved.
 * @returns {Promise<void>}
 */
async function applyExternalChange(): Promise<void> {
  try {
    for (let attempt = 0; attempt < 10; attempt++) {
      if (await refreshExternalChanges()) return;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    console.warn('Skipped a bridge update because local edits were still in progress.');
  } catch (err) {
    console.error('Failed to apply a bridge update:', err);
  }
}

/**
 * Updates the workspace when MCP tools run in this app through the bridge.
 * @returns {() => void} Function that ends the subscriptions.
 */
export function listenToBridge(): () => void {
  const sendQueue = createSerialQueue();
  const stopChange = onBackendEvent('external-change', () => void applyExternalChange());
  const stopOpen = onBackendEvent<string>('open-request', (id) => {
    openSavedRequestById(id).catch((err) =>
      console.error('Failed to open request from the bridge:', err)
    );
  });
  const stopSend = onBackendEvent<{ callId: number; requestId: string }>(
    'send-request',
    ({ callId, requestId }) => {
      void sendQueue.enqueue(() =>
        sendSavedRequest(requestId)
          .catch((err) => failedSend(err instanceof Error ? err.message : String(err)))
          .then((outcome) => completeBridgeSend(callId, outcome))
          .catch((err) => console.error('Failed to answer the bridge:', err))
      );
    }
  );
  return () => {
    stopChange();
    stopOpen();
    stopSend();
  };
}

/**
 * Opens a saved request in a tab, reading SQLite when the sidebar has not caught up yet.
 * @param {string} id - Saved request ID.
 * @returns {Promise<void>}
 */
async function openSavedRequestById(id: string): Promise<void> {
  const find = (cols: CollectionWithRequests[]) =>
    cols.flatMap((col) => col.requests).find((req) => req.id === id);
  const req = find(get(collections)) ?? find(await getCollections());
  if (!req) throw new Error('The request no longer exists in TireqX.');
  openRequestInTab(req);
}

/**
 * Builds the outcome of a bridged send that produced no response.
 * @param {string} error - Reason shown to the agent.
 * @returns {BridgeSendOutcome} Outcome without a response.
 */
function failedSend(error: string): BridgeSendOutcome {
  return {
    error,
    response: null,
    environment: get(activeEnvironment)?.name ?? null,
    testResults: [],
    testError: null
  };
}

/**
 * Opens a saved request and sends it exactly as the Send button does.
 * Tabs with unsaved edits are refused, since the agent only knows the saved version.
 * @param {string} id - Saved request ID.
 * @returns {Promise<BridgeSendOutcome>} What the tab shows after sending.
 */
async function sendSavedRequest(id: string): Promise<BridgeSendOutcome> {
  await openSavedRequestById(id);
  const tab = get(activeTab);
  if (!tab || tab.savedRequestId !== id) return failedSend('The request tab could not be opened.');
  if (tab.isSending) return failedSend('This request is already being sent.');
  if (tab.isDirty) {
    return failedSend('Not sent: this request has unsaved edits in TireqX. Ask the user to save it first.');
  }

  await sendActiveRequest();

  const sent = get(requestTabs).find((t) => t.id === tab.id);
  if (!sent) return failedSend('The tab was closed before the result could be read.');
  if (sent.error) return failedSend(sent.error);
  return {
    error: null,
    response: sent.response,
    environment: get(activeEnvironment)?.name ?? null,
    testResults: sent.testResults.map(({ name, passed, error }) => ({ name, passed, error })),
    testError: sent.testError
  };
}

/**
 * Opens a new untitled GET request tab in the specified collection/folder and makes it active.
 * @param {string | null} [collectionId] - Optional collection ID to associate with the new request tab.
 * @param {string | null} [folderId] - Optional nested folder ID inside the collection.
 * @returns {void}
 */
export function openNewRequestTab(
  collectionId?: string | null,
  folderId?: string | null
): void {
  const nextId = `tab-${Date.now()}`;
  const defaultCollectionId = collectionId ?? get(collections)[0]?.id ?? null;
  const newTab: WorkspaceTab = {
    id: nextId,
    collectionId: defaultCollectionId,
    folderId: folderId ?? null,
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
    preRequestScript: '',
    preRequestLogs: [],
    preRequestError: null,
    testScript: '',
    testResults: [],
    testLogs: [],
    testError: null,
    settings: defaultRequestSettings(),
    isDirty: true,
    isSending: false,
    response: null,
    error: null
  };
  requestTabs.update((tabs) => [...tabs, newTab]);
  settingsOpen.set(false);
  editingEnvironmentId.set(null);
  editingGlobals.set(false);
  activeTabId.set(nextId);
}

/**
 * Selects a request tab by ID and closes any open environment or settings view.
 * @param {string} id - Request tab ID to activate.
 * @returns {void}
 */
export function selectRequestTab(id: string): void {
  settingsOpen.set(false);
  editingEnvironmentId.set(null);
  editingGlobals.set(false);
  activeTabId.set(id);
}

/**
 * Opens an environment in the main workspace editor area.
 * @param {string} id - Environment ID to inspect and edit.
 * @returns {void}
 */
export function openEnvironmentEditor(id: string): void {
  settingsOpen.set(false);
  editingGlobals.set(false);
  editingEnvironmentId.set(id);
}

/**
 * Opens the workspace Global Variables editor in the main workspace area.
 * @returns {void}
 */
export function openGlobalVariablesEditor(): void {
  settingsOpen.set(false);
  editingEnvironmentId.set(null);
  editingGlobals.set(true);
}

/**
 * Closes the main workspace environment or globals editor and returns to the active request tab.
 * @returns {void}
 */
export function closeEnvironmentEditor(): void {
  editingEnvironmentId.set(null);
  editingGlobals.set(false);
}

/**
 * Opens the main workspace settings view at the requested section.
 * @param {SettingsSectionId} [section] - Optional settings category to activate.
 * @returns {void}
 */
export function openSettingsView(section?: SettingsSectionId): void {
  if (section) {
    activeSettingsSection.set(section);
  }
  editingEnvironmentId.set(null);
  editingGlobals.set(false);
  settingsOpen.set(true);
}

/**
 * Closes the main workspace settings view and returns to the active request tab.
 * @returns {void}
 */
export function closeSettingsView(): void {
  settingsOpen.set(false);
}

/**
 * Opens a new untitled GET request tab and makes it active.
 * @returns {void}
 */
export function addRequestTab() {
  openNewRequestTab(null);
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
 * Duplicates the currently active request tab as a new unsaved tab and activates it.
 * @returns {void}
 */
export function duplicateActiveTab(): void {
  const tab = get(activeTab);
  if (!tab) return;

  const nextId = `tab-${Date.now()}`;
  const copy: WorkspaceTab = {
    ...tab,
    id: nextId,
    savedRequestId: null,
    name: tab.name.endsWith(' (Copy)') ? tab.name : `${tab.name} (Copy)`,
    params: tab.params.map((r) => ({ ...r })),
    headers: tab.headers.map((r) => ({ ...r })),
    formData: tab.formData.map((r) => ({ ...r })),
    urlEncoded: tab.urlEncoded.map((r) => ({ ...r })),
    binaryFile: tab.binaryFile ? { ...tab.binaryFile } : null,
    auth: { ...tab.auth },
    settings: defaultRequestSettings(tab.settings),
    preRequestLogs: [],
    preRequestError: null,
    testResults: [],
    testLogs: [],
    testError: null,
    isDirty: true,
    isSending: false,
    response: null,
    error: null
  };

  requestTabs.update((tabs) => [...tabs, copy]);
  settingsOpen.set(false);
  editingEnvironmentId.set(null);
  editingGlobals.set(false);
  activeTabId.set(nextId);
}

/**
 * Closes all request tabs except the specified tab ID (defaults to the currently active tab).
 * @param {string} [keepId] - Optional tab ID to preserve.
 * @returns {void}
 */
export function closeOtherRequestTabs(keepId?: string): void {
  const targetId = keepId ?? get(activeTabId);
  if (!targetId) return;

  requestTabs.update((tabs) => {
    const kept = tabs.filter((t) => t.id === targetId);
    return kept.length > 0 ? kept : tabs.slice(0, 1);
  });
  activeTabId.set(targetId);
}

/**
 * Closes all request tabs that have no unsaved modifications (`!isDirty`), updating the active tab if needed.
 * @returns {number} Number of closed tabs.
 */
export function closeSavedRequestTabs(): number {
  const currentId = get(activeTabId);
  let closedCount = 0;
  let nextActiveId = currentId;

  requestTabs.update((tabs) => {
    const remaining = tabs.filter((t) => t.isDirty);
    closedCount = tabs.length - remaining.length;
    if (!remaining.some((t) => t.id === currentId)) {
      nextActiveId = remaining[0]?.id ?? '';
    }
    return remaining;
  });

  if (nextActiveId !== currentId) {
    activeTabId.set(nextActiveId);
  }
  return closedCount;
}

/**
 * Closes every open request tab and clears the active tab selection.
 * @returns {void}
 */
export function closeAllRequestTabs(): void {
  requestTabs.set([]);
  activeTabId.set('');
}

/**
 * Clears the response payload, error message, and test outputs on the currently active request tab.
 * @returns {void}
 */
export function clearActiveResponse(): void {
  updateActiveTab(
    {
      response: null,
      error: null,
      testResults: [],
      testLogs: [],
      testError: null,
      preRequestLogs: [],
      preRequestError: null
    },
    false
  );
}

/**
 * Resets all request inputs, scripts, settings, and response data on the currently active tab.
 * @returns {void}
 */
export function resetActiveRequest(): void {
  updateActiveTab(
    {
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
      preRequestScript: '',
      preRequestLogs: [],
      preRequestError: null,
      testScript: '',
      testResults: [],
      testLogs: [],
      testError: null,
      settings: defaultRequestSettings(),
      response: null,
      error: null
    },
    true
  );
}

/**
 * Focuses an already-open tab for a saved request or opens it in a new tab.
 * @param {RequestItem} req - Collection request item to open.
 * @returns {void}
 */
export function openRequestInTab(req: RequestItem) {
  settingsOpen.set(false);
  editingEnvironmentId.set(null);
  editingGlobals.set(false);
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
  settingsOpen.set(false);
  editingEnvironmentId.set(null);
  editingGlobals.set(false);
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
 * Applies a parsed cURL request onto the currently active workspace tab, replacing its method,
 * URL, query params, headers, authorization, body, and settings.
 * @param {ParsedCurlRequest} parsed - Parsed cURL configuration.
 * @returns {void}
 */
export function applyCurlToActiveTab(parsed: ParsedCurlRequest): void {
  const current = get(activeTab);
  if (!current) {
    openCurlInNewTab(parsed);
    return;
  }

  updateActiveTab({
    name: current.savedRequestId ? current.name : parsed.name,
    method: parsed.method,
    url: parsed.url,
    params: ensureTrailingEmptyRow(parsed.params),
    headers: ensureTrailingEmptyRow(parsed.headers),
    bodyType: parsed.bodyType,
    bodyContent: parsed.bodyContent,
    rawContentType: parsed.rawContentType,
    formData: ensureTrailingEmptyFormRow(parsed.formData),
    urlEncoded: ensureTrailingEmptyRow(parsed.urlEncoded),
    binaryFile: null,
    auth: defaultAuthConfig(parsed.auth),
    settings: defaultRequestSettings(parsed.settings),
    response: null,
    error: null
  });
}

/**
 * Opens a brand-new workspace tab populated from a parsed cURL command and focuses it.
 * @param {ParsedCurlRequest} parsed - Parsed cURL configuration.
 * @param {string | null} [collectionId] - Optional target collection ID.
 * @returns {void}
 */
export function openCurlInNewTab(
  parsed: ParsedCurlRequest,
  collectionId?: string | null
): void {
  const nextId = `tab-curl-${Date.now()}`;
  const defaultCollectionId = collectionId ?? get(collections)[0]?.id ?? null;
  const newTab: WorkspaceTab = {
    id: nextId,
    collectionId: defaultCollectionId,
    savedRequestId: null,
    name: parsed.name,
    method: parsed.method,
    url: parsed.url,
    params: ensureTrailingEmptyRow(parsed.params),
    headers: ensureTrailingEmptyRow(parsed.headers),
    bodyType: parsed.bodyType,
    bodyContent: parsed.bodyContent,
    rawContentType: parsed.rawContentType,
    formData: ensureTrailingEmptyFormRow(parsed.formData),
    urlEncoded: ensureTrailingEmptyRow(parsed.urlEncoded),
    binaryFile: null,
    auth: defaultAuthConfig(parsed.auth),
    preRequestScript: '',
    preRequestLogs: [],
    preRequestError: null,
    testScript: '',
    testResults: [],
    testLogs: [],
    testError: null,
    settings: defaultRequestSettings(parsed.settings),
    isDirty: true,
    isSending: false,
    response: null,
    error: null
  };
  requestTabs.update((tabs) => [...tabs, newTab]);
  settingsOpen.set(false);
  editingEnvironmentId.set(null);
  editingGlobals.set(false);
  activeTabId.set(nextId);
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
 * Partially updates the active tab's per-request HTTP settings and marks the tab dirty.
 * @param {Partial<RequestSettings>} patch - Setting overrides to merge (`null` reverts a field to inherit App Settings).
 * @returns {void}
 */
export function updateActiveRequestSettings(patch: Partial<RequestSettings>): void {
  const currentId = get(activeTabId);
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === currentId
        ? {
            ...t,
            settings: defaultRequestSettings({ ...t.settings, ...patch }),
            isDirty: true
          }
        : t
    )
  );
}

/**
 * Resets all per-request setting overrides on the active tab so every option inherits global App Settings.
 * @returns {void}
 */
export function resetActiveRequestSettings(): void {
  const currentId = get(activeTabId);
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === currentId
        ? {
            ...t,
            settings: defaultRequestSettings(),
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
 * Extracts any unresolved `{{variable}}` placeholders from a string.
 * @param {string} text - Resolved string to inspect for remaining placeholders.
 * @returns {string[]} Distinct unresolved placeholder tokens (e.g. `['{{base_url}}']`).
 */
function findUnresolvedVariables(text: string): string[] {
  const matches = text.match(/\{\{\s*[\w.-]+\s*\}\}/g);
  return matches ? [...new Set(matches)] : [];
}

/**
 * Builds a flat key-value map of enabled variables combining Global Variables (base)
 * and Active Environment variables (higher precedence).
 * @param {EnvironmentItem | null} env - Active environment or `null`.
 * @param {EnvironmentVar[]} [globals] - Optional global variables list (defaults to current `globalVariables` store).
 * @returns {Record<string, string>} Lookup map of enabled variable keys and values.
 */
function buildEnvVarMap(
  env: EnvironmentItem | null,
  globals: EnvironmentVar[] = get(globalVariables)
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const v of globals) {
    if (v.enabled && v.key.trim()) {
      vars[v.key.trim()] = v.value;
    }
  }
  if (!env) return vars;
  for (const v of env.variables) {
    if (v.enabled && v.key.trim()) {
      vars[v.key.trim()] = v.value;
    }
  }
  return vars;
}

/**
 * Applies environment mutations produced by a pre-request script to the active environment store & SQLite.
 * @param {EnvironmentItem | null} env - Currently active environment.
 * @param {Record<string, string>} updates - Key-value pairs set via `pm.environment.set`.
 * @param {string[]} unsets - Keys removed via `pm.environment.unset`.
 * @returns {Promise<void>}
 */
async function applyScriptEnvChanges(
  env: EnvironmentItem | null,
  updates: Record<string, string>,
  unsets: string[]
): Promise<void> {
  if (!env) return;
  const updateKeys = Object.keys(updates);
  if (updateKeys.length === 0 && unsets.length === 0) return;

  const unsetSet = new Set(unsets);
  await mutateEnvironmentVariables(
    env.id,
    (currentVars) => {
      const next = currentVars
        .filter((v) => !unsetSet.has(v.key.trim()))
        .map((v) => {
          const k = v.key.trim();
          if (k in updates) {
            return { ...v, enabled: true, value: updates[k] };
          }
          return v;
        });

      const existingKeys = new Set(next.map((v) => v.key.trim()));
      for (const key of updateKeys) {
        if (!existingKeys.has(key)) {
          next.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            enabled: true,
            key,
            value: updates[key]
          });
        }
      }
      return next;
    },
    true
  );
}

/**
 * Executes the active tab's pre-request script standalone (without sending HTTP) for testing and debugging.
 * @returns {Promise<PreRequestExecutionResult | null>} Script execution result, or `null` when no tab is active.
 */
export async function runActivePreRequestScript(): Promise<PreRequestExecutionResult | null> {
  const tab = get(activeTab);
  if (!tab) return null;

  await flushPendingEnvironmentSaves();
  const env = get(activeEnvironment);
  const envVars = buildEnvVarMap(env);

  const result = await executePreRequestScript({
    script: tab.preRequestScript,
    method: tab.method,
    url: stripQueryFromUrl(tab.url),
    headers: tab.headers,
    params: tab.params,
    envVars
  });

  await applyScriptEnvChanges(env, result.envUpdates, result.envUnsets);

  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === tab.id
        ? {
            ...t,
            preRequestLogs: result.logs,
            preRequestError: result.error
          }
        : t
    )
  );

  return result;
}

/**
 * Re-executes the active tab's post-response test script against its latest captured HTTP response.
 * @returns {Promise<TestScriptExecutionResult | null>} Test execution result, or `null` when no tab or response is available.
 */
export async function runActiveTestScript(): Promise<TestScriptExecutionResult | null> {
  const tab = get(activeTab);
  if (!tab || !tab.response) return null;

  await flushPendingEnvironmentSaves();
  const env = get(activeEnvironment);
  const envVars = buildEnvVarMap(env);

  const result = await executeTestScript({
    script: tab.testScript,
    response: tab.response,
    request: {
      method: tab.method,
      url: stripQueryFromUrl(tab.url),
      headers: tab.headers,
      params: tab.params
    },
    envVars
  });

  await applyScriptEnvChanges(env, result.envUpdates, result.envUnsets);

  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === tab.id
        ? {
            ...t,
            testResults: result.results,
            testLogs: result.logs,
            testError: result.error
          }
        : t
    )
  );

  return result;
}

/**
 * Executes the active request tab (running any Pre-request Script first), resolves environment variables, and updates response state.
 * @returns {Promise<void>}
 */
export async function sendActiveRequest() {
  const tab = get(activeTab);
  if (!tab || tab.isSending) return;

  await flushPendingEnvironmentSaves();

  const env = get(activeEnvironment);
  const vars = buildEnvVarMap(env);
  let effectiveUrl = stripQueryFromUrl(tab.url);
  let effectiveParams = tab.params;
  let effectiveHeaders = tab.headers;

  if (tab.preRequestScript.trim()) {
    const scriptResult = await executePreRequestScript({
      script: tab.preRequestScript,
      method: tab.method,
      url: effectiveUrl,
      headers: effectiveHeaders,
      params: effectiveParams,
      envVars: vars
    });

    await applyScriptEnvChanges(env, scriptResult.envUpdates, scriptResult.envUnsets);

    for (const key of scriptResult.envUnsets) {
      delete vars[key];
    }
    Object.assign(vars, scriptResult.envUpdates, scriptResult.localVars);

    requestTabs.update((tabs) =>
      tabs.map((t) =>
        t.id === tab.id
          ? {
              ...t,
              preRequestLogs: scriptResult.logs,
              preRequestError: scriptResult.error
            }
          : t
      )
    );

    if (!scriptResult.ok) {
      requestTabs.update((tabs) =>
        tabs.map((t) =>
          t.id === tab.id ? { ...t, error: scriptResult.error } : t
        )
      );
      return;
    }

    effectiveUrl = stripQueryFromUrl(scriptResult.url);
    effectiveParams = scriptResult.params;
    effectiveHeaders = scriptResult.headers;
  } else if (tab.preRequestLogs.length > 0 || tab.preRequestError) {
    requestTabs.update((tabs) =>
      tabs.map((t) =>
        t.id === tab.id ? { ...t, preRequestLogs: [], preRequestError: null } : t
      )
    );
  }

  const resolvedUrl = resolveVariables(effectiveUrl, vars);
  const unresolvedInUrl = findUnresolvedVariables(resolvedUrl);
  if (unresolvedInUrl.length > 0) {
    const missingList = unresolvedInUrl.join(', ');
    const message = env
      ? `Unresolved variable(s) in URL: ${missingList}. Define or enable it in the active environment "${env.name}".`
      : `Unresolved variable(s) in URL: ${missingList}. Select an active environment or define the variable first.`;
    requestTabs.update((tabs) =>
      tabs.map((t) => (t.id === tab.id ? { ...t, error: message } : t))
    );
    return;
  }

  const tabId = tab.id;
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.id === tabId
        ? { ...t, isSending: true, error: null, testResults: [], testLogs: [], testError: null }
        : t
    )
  );

  try {
    const resolvedParams = effectiveParams
      .filter((p) => p.key.trim() !== '')
      .map((p) => ({
        ...p,
        key: resolveVariables(p.key, vars),
        value: resolveVariables(p.value, vars)
      }));

    const resolvedHeaders = effectiveHeaders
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

    const currentSettings = get(appSettings);
    const reqCfg = tab.settings ?? {};
    const effectiveTimeoutMs = reqCfg.timeoutMs ?? currentSettings.timeoutMs;
    const effectiveVerifySsl = reqCfg.verifySsl ?? currentSettings.verifySsl;
    const effectiveFollowRedirects = reqCfg.followRedirects ?? currentSettings.followRedirects;
    const effectiveMaxRedirects = reqCfg.maxRedirects ?? currentSettings.maxRedirects;
    const effectiveUserAgent = reqCfg.userAgent ?? currentSettings.userAgent;
    const effectiveSaveHistory = reqCfg.saveHistory ?? currentSettings.saveHistory;

    const response = await sendHttpRequest({
      method: tab.method,
      url: resolvedUrl,
      params: resolvedParams,
      headers: resolvedHeaders,
      bodyType: tab.bodyType,
      bodyContent: resolveVariables(tab.bodyContent, vars),
      rawContentType: tab.rawContentType,
      formData: resolvedFormData,
      urlEncoded: resolvedUrlEncoded,
      binaryFile: tab.binaryFile,
      auth: resolvedAuth,
      timeoutMs: effectiveTimeoutMs,
      verifySsl: effectiveVerifySsl,
      followRedirects: effectiveFollowRedirects,
      maxRedirects: effectiveMaxRedirects,
      userAgent: effectiveUserAgent,
      saveHistory: effectiveSaveHistory
    });

    let testResults: TestAssertionResult[] = [];
    let testLogs: ScriptLogEntry[] = [];
    let testError: string | null = null;

    if (tab.testScript.trim()) {
      const latestEnv = get(activeEnvironment);
      const testEnvVars = { ...buildEnvVarMap(latestEnv), ...vars };
      const testOutcome = await executeTestScript({
        script: tab.testScript,
        response,
        request: {
          method: tab.method,
          url: resolvedUrl,
          headers: resolvedHeaders,
          params: resolvedParams
        },
        envVars: testEnvVars
      });
      await applyScriptEnvChanges(latestEnv, testOutcome.envUpdates, testOutcome.envUnsets);
      testResults = testOutcome.results;
      testLogs = testOutcome.logs;
      testError = testOutcome.error;
    }

    requestTabs.update((tabs) =>
      tabs.map((t) =>
        t.id === tabId
          ? {
              ...t,
              isSending: false,
              response,
              error: null,
              testResults,
              testLogs,
              testError
            }
          : t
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
      const [hist, jar] = await Promise.all([
        getHistory(get(appSettings).historyLimit).catch(() => null),
        getCookies().catch(() => null)
      ]);
      if (hist) historyItems.set(hist);
      if (jar) cookies.set(jar);
    }
  }
}

/**
 * Reloads all non-expired cookies from the local SQLite Cookie Jar.
 * @returns {Promise<void>}
 */
export async function refreshCookies(): Promise<void> {
  if (!isTauri()) return;
  cookies.set(await getCookies());
}

/**
 * Saves (inserts or updates) a cookie in the local Cookie Jar and refreshes the store.
 * @param {CookieItem} item - Cookie item to save.
 * @returns {Promise<CookieItem>} Saved cookie record.
 */
export async function saveCookieItem(item: CookieItem): Promise<CookieItem> {
  if (!isTauri()) {
    const normalized: CookieItem = {
      ...item,
      id: item.id || `local-ck-${Date.now()}`,
      domain: item.domain.trim().replace(/^\.+/, '').toLowerCase(),
      path: item.path.trim() || '/',
      name: item.name.trim(),
      updatedAt: Date.now()
    };
    cookies.update((list) => {
      const idx = list.findIndex(
        (c) =>
          c.id === normalized.id ||
          (c.domain === normalized.domain && c.path === normalized.path && c.name === normalized.name)
      );
      if (idx >= 0) {
        const next = [...list];
        next[idx] = normalized;
        return next;
      }
      return [...list, normalized];
    });
    return normalized;
  }

  const saved = await tauriSaveCookie(item);
  cookies.set(await getCookies());
  return saved;
}

/**
 * Deletes a single cookie by ID from the local Cookie Jar.
 * @param {string} id - Cookie ID to delete.
 * @returns {Promise<void>}
 */
export async function removeCookieItem(id: string): Promise<void> {
  if (!isTauri()) {
    cookies.update((list) => list.filter((c) => c.id !== id));
    return;
  }
  await tauriDeleteCookie(id);
  cookies.set(await getCookies());
}

/**
 * Clears all cookies for a specific domain, or clears the entire Cookie Jar when `domain` is omitted.
 * @param {string | null} [domain] - Optional domain filter.
 * @returns {Promise<void>}
 */
export async function clearCookieJar(domain?: string | null): Promise<void> {
  if (!isTauri()) {
    if (!domain) {
      cookies.set([]);
    } else {
      const target = domain.trim().replace(/^\.+/, '').toLowerCase();
      cookies.update((list) => list.filter((c) => c.domain !== target));
    }
    return;
  }
  await tauriClearCookies(domain ?? null);
  cookies.set(await getCookies());
}

/**
 * Persists the currently active request tab to SQLite and refreshes the collections tree.
 * @param {string} [customName] - Optional override for the saved request name.
 * @param {string} [customCollectionId] - Optional override for the target collection ID.
 * @param {boolean} [saveAsNew=false] - When true, creates a new saved request record instead of overwriting `savedRequestId`.
 * @param {string | null} [customFolderId] - Optional override for the target nested folder ID (`null` for collection root).
 * @returns {Promise<void>}
 */
export async function saveActiveTab(
  customName?: string,
  customCollectionId?: string,
  saveAsNew = false,
  customFolderId?: string | null
) {
  const tab = get(activeTab);
  if (!tab || get(isSavingTab)) return;

  const resolvedName = (customName ?? tab.name).trim() || 'Untitled Request';
  isSavingTab.set(true);

  try {
    if (!isTauri()) {
      requestTabs.update((tabs) =>
        tabs.map((t) =>
          t.id === tab.id
            ? {
                ...t,
                collectionId: customCollectionId ?? t.collectionId,
                savedRequestId: saveAsNew
                  ? `local-${Date.now()}`
                  : (t.savedRequestId ?? `local-${Date.now()}`),
                name: resolvedName,
                isDirty: false
              }
            : t
        )
      );
      lastSavedTabId.set(tab.id);
      setTimeout(() => {
        if (get(lastSavedTabId) === tab.id) lastSavedTabId.set(null);
      }, 1500);
      return;
    }

    let targetCollectionId = customCollectionId ?? tab.collectionId;
    if (!targetCollectionId) {
      const cols = get(collections);
      if (cols.length > 0) {
        targetCollectionId = cols[0].id;
      } else {
        const created = await tauriCreateCollection('My Collection');
        targetCollectionId = created.id;
      }
    }

    const targetFolderId =
      customFolderId !== undefined
        ? customFolderId
        : customCollectionId && customCollectionId !== tab.collectionId
          ? null
          : (tab.folderId ?? null);

    const saved = await tauriSaveRequest({
      id: saveAsNew ? '' : (tab.savedRequestId ?? ''),
      collectionId: targetCollectionId,
      folderId: targetFolderId,
      name: resolvedName,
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
      preRequestScript: tab.preRequestScript,
      testScript: tab.testScript,
      settings: tab.settings,
      sortOrder: 0,
      updatedAt: Date.now()
    });

    requestTabs.update((tabs) =>
      tabs.map((t) =>
        t.id === tab.id
          ? {
              ...t,
              collectionId: saved.collectionId,
              folderId: saved.folderId ?? null,
              savedRequestId: saved.id,
              name: saved.name,
              isDirty: false
            }
          : t
      )
    );

    collections.set(await getCollections());
    lastSavedTabId.set(tab.id);
    setTimeout(() => {
      if (get(lastSavedTabId) === tab.id) lastSavedTabId.set(null);
    }, 1500);
  } finally {
    isSavingTab.set(false);
  }
}

/**
 * Opens the Collections sidebar drawer and marks the collection search input to receive focus.
 * @returns {void}
 */
export function focusCollectionsSearch(): void {
  sidebarTab.set('collections');
  sidebarDrawerOpen.set(true);
  collectionSearchFocusPending.set(true);
}

/**
 * Initiates saving the active request tab, opening the Save Request dialog for new unsaved tabs.
 * @returns {Promise<void>}
 */
export async function requestSaveActiveTab(): Promise<void> {
  const tab = get(activeTab);
  if (!tab || get(isSavingTab)) return;

  if (!tab.savedRequestId) {
    saveModalMode.set('save');
    saveModalOpen.set(true);
    return;
  }

  await saveActiveTab();
}

/**
 * Opens the Save Request dialog in "Save As" mode so the active request can be saved as a new copy.
 * @returns {void}
 */
export function openSaveAsModal(): void {
  const tab = get(activeTab);
  if (!tab || get(isSavingTab)) return;
  saveModalMode.set('save-as');
  saveModalOpen.set(true);
}

/**
 * Creates a new collection in SQLite and reloads the collections store.
 * @param {string} name - Display name for the new collection.
 * @returns {Promise<CollectionWithRequests | null>} Created collection record, or `null` if empty.
 */
export async function createNewCollection(name: string): Promise<CollectionWithRequests | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;

  if (!isTauri()) {
    const localCol: CollectionWithRequests = {
      id: `local-col-${Date.now()}`,
      name: trimmed,
      sortOrder: get(collections).length,
      createdAt: Date.now(),
      requests: []
    };
    collections.update((cols) => [...cols, localCol]);
    return localCol;
  }

  const created = await tauriCreateCollection(trimmed);
  collections.set(await getCollections());
  return created;
}

/**
 * Imports a parsed collection and all of its requests into SQLite (or local store in browser mode).
 * @param {ImportedCollectionData} data - Normalized collection name and request drafts to import.
 * @returns {Promise<CollectionWithRequests>} Newly created collection containing the saved requests.
 */
export async function importCollectionData(
  data: ImportedCollectionData
): Promise<CollectionWithRequests> {
  const colName = data.name.trim() || 'Imported Collection';
  const importedFolders = data.folders ?? [];

  if (!isTauri()) {
    const colId = `local-col-${Date.now()}`;
    const folderIdMap = new Map<string, string>();
    const localFolders: FolderItem[] = importedFolders.map((f, idx) => {
      const realId = `local-fld-${Date.now()}-${idx}`;
      folderIdMap.set(f.tempId, realId);
      return {
        id: realId,
        collectionId: colId,
        parentId: f.parentTempId ? (folderIdMap.get(f.parentTempId) ?? null) : null,
        name: f.name,
        sortOrder: f.sortOrder,
        createdAt: Date.now()
      };
    });
    const savedRequests: RequestItem[] = data.requests.map((req, idx) => {
      const { folderTempId, ...rest } = req;
      return {
        ...rest,
        id: `local-req-${Date.now()}-${idx}`,
        collectionId: colId,
        folderId: folderTempId ? (folderIdMap.get(folderTempId) ?? null) : null,
        updatedAt: Date.now()
      };
    });
    const localCol: CollectionWithRequests = {
      id: colId,
      name: colName,
      sortOrder: get(collections).length,
      createdAt: Date.now(),
      folders: localFolders,
      requests: savedRequests
    };
    collections.update((cols) => [...cols, localCol]);
    return localCol;
  }

  const created = await tauriCreateCollection(colName);
  const folderIdMap = new Map<string, string>();

  for (const folder of importedFolders) {
    const parentRealId = folder.parentTempId
      ? (folderIdMap.get(folder.parentTempId) ?? null)
      : null;
    const savedFolder = await tauriCreateFolder(created.id, parentRealId, folder.name);
    folderIdMap.set(folder.tempId, savedFolder.id);
  }

  const savedRequests: RequestItem[] = [];
  for (let i = 0; i < data.requests.length; i++) {
    const { folderTempId, ...rest } = data.requests[i];
    const saved = await tauriSaveRequest({
      ...rest,
      id: '',
      collectionId: created.id,
      folderId: folderTempId ? (folderIdMap.get(folderTempId) ?? null) : null,
      sortOrder: i,
      updatedAt: Date.now()
    });
    savedRequests.push(saved);
  }

  const allCols = await getCollections();
  collections.set(allCols);
  return allCols.find((c) => c.id === created.id) ?? { ...created, requests: savedRequests };
}

/**
 * Creates a nested folder inside a collection (or subfolder) and refreshes the collections store.
 * @param {string} collectionId - Owning collection ID.
 * @param {string | null} parentId - Optional parent folder ID (`null` for collection root).
 * @param {string} name - Folder display name.
 * @returns {Promise<FolderItem | null>} Created folder record, or `null` when name is blank.
 */
export async function createNewFolder(
  collectionId: string,
  parentId: string | null,
  name: string
): Promise<FolderItem | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;

  if (!isTauri()) {
    const localFolder: FolderItem = {
      id: `local-fld-${Date.now()}`,
      collectionId,
      parentId,
      name: trimmed,
      sortOrder: 0,
      createdAt: Date.now()
    };
    collections.update((cols) =>
      cols.map((col) =>
        col.id === collectionId
          ? { ...col, folders: [...(col.folders ?? []), localFolder] }
          : col
      )
    );
    return localFolder;
  }

  const created = await tauriCreateFolder(collectionId, parentId, trimmed);
  collections.set(await getCollections());
  return created;
}

/**
 * Renames a nested folder in the store and SQLite.
 * @param {string} id - Folder ID to rename.
 * @param {string} name - New display name for the folder.
 * @returns {Promise<void>}
 */
export async function renameFolderItem(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;

  collections.update((cols) =>
    cols.map((col) => ({
      ...col,
      folders: (col.folders ?? []).map((f) => (f.id === id ? { ...f, name: trimmed } : f))
    }))
  );

  if (!isTauri()) return;
  await tauriRenameFolder(id, trimmed);
  collections.set(await getCollections());
}

/**
 * Deletes a nested folder and detaches any open tabs whose saved requests lived inside it.
 * @param {string} id - Folder ID to delete.
 * @returns {Promise<void>}
 */
export async function removeFolderItem(id: string): Promise<void> {
  const removedFolderIds = new Set<string>([id]);
  const currentCols = get(collections);
  for (const col of currentCols) {
    const folders = col.folders ?? [];
    let added = true;
    while (added) {
      added = false;
      for (const f of folders) {
        if (f.parentId && removedFolderIds.has(f.parentId) && !removedFolderIds.has(f.id)) {
          removedFolderIds.add(f.id);
          added = true;
        }
      }
    }
  }

  const removedReqIds = new Set(
    currentCols
      .flatMap((c) => c.requests)
      .filter((r) => r.folderId && removedFolderIds.has(r.folderId))
      .map((r) => r.id)
  );

  collections.update((cols) =>
    cols.map((col) => ({
      ...col,
      folders: (col.folders ?? []).filter((f) => !removedFolderIds.has(f.id)),
      requests: col.requests.filter((r) => !removedReqIds.has(r.id))
    }))
  );
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.savedRequestId && removedReqIds.has(t.savedRequestId)
        ? { ...t, folderId: null, savedRequestId: null, isDirty: true }
        : t
    )
  );

  if (!isTauri()) return;
  await tauriDeleteFolder(id);
  collections.set(await getCollections());
}

/**
 * Renames a collection in the store and SQLite.
 * @param {string} id - Collection ID to rename.
 * @param {string} name - New display name for the collection.
 * @returns {Promise<void>}
 */
export async function renameCollectionItem(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;

  collections.update((cols) =>
    cols.map((col) => (col.id === id ? { ...col, name: trimmed } : col))
  );

  if (!isTauri()) return;
  await tauriRenameCollection(id, trimmed);
  collections.set(await getCollections());
}

/**
 * Deletes a collection from SQLite and detaches any open tabs pointing to its saved requests.
 * @param {string} id - Collection ID to delete.
 * @returns {Promise<void>}
 */
export async function removeCollectionItem(id: string): Promise<void> {
  collections.update((cols) => cols.filter((col) => col.id !== id));
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.collectionId === id
        ? { ...t, collectionId: null, savedRequestId: null, isDirty: true }
        : t
    )
  );

  if (!isTauri()) return;
  await tauriDeleteCollection(id);
  collections.set(await getCollections());
}

/**
 * Renames a saved request in SQLite, updates the collections tree, and syncs open tabs.
 * @param {string} id - Saved request ID to rename.
 * @param {string} name - New display name for the request.
 * @returns {Promise<void>}
 */
export async function renameSavedRequest(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;

  collections.update((cols) =>
    cols.map((col) => ({
      ...col,
      requests: col.requests.map((r) => (r.id === id ? { ...r, name: trimmed } : r))
    }))
  );
  requestTabs.update((tabs) =>
    tabs.map((t) => (t.savedRequestId === id ? { ...t, name: trimmed } : t))
  );

  if (!isTauri()) return;
  await tauriRenameRequest(id, trimmed);
  collections.set(await getCollections());
}

/**
 * Duplicates a saved request within the same collection and opens it in a new tab.
 * @param {RequestItem} req - Source request item to duplicate.
 * @returns {Promise<void>}
 */
export async function duplicateSavedRequest(req: RequestItem): Promise<void> {
  const copyName = `${req.name} (Copy)`;

  if (!isTauri()) {
    const localCopy: RequestItem = {
      ...req,
      id: `local-req-${Date.now()}`,
      name: copyName,
      updatedAt: Date.now()
    };
    collections.update((cols) =>
      cols.map((col) =>
        col.id === req.collectionId
          ? { ...col, requests: [...col.requests, localCopy] }
          : col
      )
    );
    openRequestInTab(localCopy);
    return;
  }

  const saved = await tauriSaveRequest({
    ...req,
    id: '',
    name: copyName,
    updatedAt: Date.now()
  });
  collections.set(await getCollections());
  openRequestInTab(saved);
}

/**
 * Deletes a saved request from SQLite and detaches any open tab referencing it.
 * @param {string} id - Saved request ID to delete.
 * @returns {Promise<void>}
 */
export async function removeSavedRequest(id: string): Promise<void> {
  collections.update((cols) =>
    cols.map((col) => ({
      ...col,
      requests: col.requests.filter((r) => r.id !== id)
    }))
  );
  requestTabs.update((tabs) =>
    tabs.map((t) =>
      t.savedRequestId === id ? { ...t, savedRequestId: null, isDirty: true } : t
    )
  );

  if (!isTauri()) return;
  await tauriDeleteRequest(id);
  collections.set(await getCollections());
}

const envSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
let globalsSaveTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Flushes any debounced environment and global variable edits to SQLite immediately.
 * @returns {Promise<void>}
 */
export async function flushPendingEnvironmentSaves(): Promise<void> {
  const hasPendingGlobals = globalsSaveTimer !== null;
  if (globalsSaveTimer) {
    clearTimeout(globalsSaveTimer);
    globalsSaveTimer = null;
  }

  const pendingIds = [...envSaveTimers.keys()];
  for (const id of pendingIds) {
    const timer = envSaveTimers.get(id);
    if (timer) clearTimeout(timer);
    envSaveTimers.delete(id);
  }

  if (!isTauri()) return;
  const currentEnvs = get(environments);
  const ops: Array<Promise<unknown>> = pendingIds.map((id) => {
    const env = currentEnvs.find((e) => e.id === id);
    return env ? tauriSaveEnvironment(env) : Promise.resolve(null);
  });
  if (hasPendingGlobals) {
    ops.push(tauriSaveGlobalVariables(get(globalVariables)));
  }
  await Promise.all(ops);
}

/**
 * Updates workspace global variables synchronously in the store and schedules encrypted persistence.
 * @param {(vars: EnvironmentVar[]) => EnvironmentVar[]} updater - Transform function for global variables.
 * @param {boolean} [immediate=false] - Whether to persist immediately without debouncing.
 * @returns {Promise<void>}
 */
export async function mutateGlobalVariables(
  updater: (vars: EnvironmentVar[]) => EnvironmentVar[],
  immediate = false
): Promise<void> {
  let updatedVars: EnvironmentVar[] = [];
  globalVariables.update((current) => {
    updatedVars = updater(current);
    return updatedVars;
  });

  if (!isTauri()) return;
  if (globalsSaveTimer) {
    clearTimeout(globalsSaveTimer);
    globalsSaveTimer = null;
  }

  if (immediate) {
    await tauriSaveGlobalVariables(updatedVars);
    return;
  }

  globalsSaveTimer = setTimeout(async () => {
    globalsSaveTimer = null;
    await tauriSaveGlobalVariables(get(globalVariables));
  }, 250);
}

/**
 * Imports a parsed environment (Postman Environment or TireqX Environment JSON) as a new environment
 * and opens it in the editor.
 * @param {ImportedEnvironmentData} data - Normalized imported environment name and variables.
 * @param {boolean} [setActive=false] - Whether to activate the imported environment immediately.
 * @returns {Promise<EnvironmentItem>} Created environment record.
 */
export async function importEnvironmentData(
  data: ImportedEnvironmentData,
  setActive = false
): Promise<EnvironmentItem> {
  const name = data.name.trim() || 'Imported Environment';
  const variables = data.variables.map((v, idx) => ({
    id: v.id || `env-imp-${Date.now()}-${idx}`,
    enabled: v.enabled !== false,
    key: v.key,
    value: v.value,
    secret: Boolean(v.secret)
  }));

  if (!isTauri()) {
    const localEnv: EnvironmentItem = {
      id: `local-env-${Date.now()}`,
      name,
      variables,
      isActive: setActive,
      updatedAt: Date.now()
    };
    environments.update((list) => [
      ...(setActive ? list.map((e) => ({ ...e, isActive: false })) : list),
      localEnv
    ]);
    if (setActive) activeEnvironmentId.set(localEnv.id);
    settingsOpen.set(false);
    editingGlobals.set(false);
    editingEnvironmentId.set(localEnv.id);
    return localEnv;
  }

  const saved = await tauriSaveEnvironment({
    id: '',
    name,
    variables,
    isActive: setActive,
    updatedAt: Date.now()
  });
  if (setActive) activeEnvironmentId.set(saved.id);
  settingsOpen.set(false);
  editingGlobals.set(false);
  editingEnvironmentId.set(saved.id);
  environments.set(await getEnvironments());
  return saved;
}

/**
 * Imports variables into workspace Global Variables (merging by key or replacing all existing globals).
 * @param {EnvironmentVar[]} incoming - Parsed variables to import into global scope.
 * @param {'merge' | 'replace'} [mode='merge'] - Whether to merge by variable key or replace existing globals.
 * @returns {Promise<void>}
 */
export async function importGlobalVariablesData(
  incoming: EnvironmentVar[],
  mode: 'merge' | 'replace' = 'merge'
): Promise<void> {
  const normalized = incoming.map((v, idx) => ({
    id: v.id || `glb-imp-${Date.now()}-${idx}`,
    enabled: v.enabled !== false,
    key: v.key,
    value: v.value,
    secret: Boolean(v.secret)
  }));

  await mutateGlobalVariables((existing) => {
    if (mode === 'replace') return normalized;
    const merged = existing.map((item) => ({ ...item }));
    const indexByKey = new Map<string, number>();
    merged.forEach((item, idx) => {
      const k = item.key.trim();
      if (k) indexByKey.set(k, idx);
    });
    for (const item of normalized) {
      const k = item.key.trim();
      if (k && indexByKey.has(k)) {
        merged[indexByKey.get(k)!] = {
          ...merged[indexByKey.get(k)!],
          value: item.value,
          enabled: item.enabled,
          secret: item.secret
        };
      } else {
        merged.push(item);
      }
    }
    return merged;
  }, true);

  settingsOpen.set(false);
  editingEnvironmentId.set(null);
  editingGlobals.set(true);
}

/**
 * Sets the active environment in both store state and SQLite.
 * @param {string | null} id - Target environment ID or `null` to deactivate.
 * @returns {Promise<void>}
 */
export async function selectEnvironment(id: string | null) {
  activeEnvironmentId.set(id);
  environments.update((list) =>
    list.map((e) => ({ ...e, isActive: id !== null && e.id === id }))
  );
  if (!isTauri()) return;
  await tauriSetActiveEnvironment(id);
  environments.set(await getEnvironments());
}

/**
 * Creates a new environment pre-populated with a starter `baseUrl` variable, activates it, and opens it in the editor.
 * @param {string} name - Name for the new environment.
 * @returns {Promise<EnvironmentItem | null>} Newly created environment record, or `null` if empty.
 */
export async function createNewEnvironment(name: string): Promise<EnvironmentItem | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;

  const starterVars: EnvironmentVar[] = [
    { id: String(Date.now()), enabled: true, key: 'baseUrl', value: 'https://api.example.com' }
  ];

  if (!isTauri()) {
    const localEnv: EnvironmentItem = {
      id: `local-env-${Date.now()}`,
      name: trimmed,
      variables: starterVars,
      isActive: true,
      updatedAt: Date.now()
    };
    environments.update((list) => [
      ...list.map((e) => ({ ...e, isActive: false })),
      localEnv
    ]);
    activeEnvironmentId.set(localEnv.id);
    settingsOpen.set(false);
    editingGlobals.set(false);
    editingEnvironmentId.set(localEnv.id);
    return localEnv;
  }

  const saved = await tauriSaveEnvironment({
    id: '',
    name: trimmed,
    variables: starterVars,
    isActive: true,
    updatedAt: Date.now()
  });
  activeEnvironmentId.set(saved.id);
  settingsOpen.set(false);
  editingGlobals.set(false);
  editingEnvironmentId.set(saved.id);
  environments.set(await getEnvironments());
  return saved;
}

/**
 * Renames an existing environment in the store and SQLite.
 * @param {string} id - Environment ID to rename.
 * @param {string} name - New display name for the environment.
 * @returns {Promise<void>}
 */
export async function renameEnvironmentItem(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;

  let updatedEnv: EnvironmentItem | null = null;
  environments.update((list) =>
    list.map((e) => {
      if (e.id !== id) return e;
      updatedEnv = { ...e, name: trimmed, updatedAt: Date.now() };
      return updatedEnv;
    })
  );

  if (!updatedEnv || !isTauri()) return;
  const existingTimer = envSaveTimers.get(id);
  if (existingTimer) {
    clearTimeout(existingTimer);
    envSaveTimers.delete(id);
  }
  await tauriSaveEnvironment(updatedEnv);
  environments.set(await getEnvironments());
}

/**
 * Updates an environment's variables synchronously in the store and schedules SQLite persistence.
 * @param {string} envId - Target environment ID.
 * @param {(vars: EnvironmentVar[]) => EnvironmentVar[]} updater - Transform function for the environment's variables.
 * @param {boolean} [immediate=false] - Whether to persist to SQLite immediately without debouncing.
 * @returns {Promise<void>}
 */
export async function mutateEnvironmentVariables(
  envId: string,
  updater: (vars: EnvironmentVar[]) => EnvironmentVar[],
  immediate = false
): Promise<void> {
  let updatedEnv: EnvironmentItem | null = null;
  environments.update((list) =>
    list.map((e) => {
      if (e.id !== envId) return e;
      updatedEnv = { ...e, variables: updater(e.variables), updatedAt: Date.now() };
      return updatedEnv;
    })
  );

  if (!updatedEnv || !isTauri()) return;

  const existingTimer = envSaveTimers.get(envId);
  if (existingTimer) clearTimeout(existingTimer);

  if (immediate) {
    envSaveTimers.delete(envId);
    await tauriSaveEnvironment(updatedEnv);
    return;
  }

  const timer = setTimeout(async () => {
    envSaveTimers.delete(envId);
    const latest = get(environments).find((e) => e.id === envId);
    if (latest) {
      await tauriSaveEnvironment(latest);
    }
  }, 250);
  envSaveTimers.set(envId, timer);
}

/**
 * Saves modifications to an existing environment immediately and refreshes the environments store.
 * @param {EnvironmentItem} env - Updated environment object.
 * @returns {Promise<void>}
 */
export async function saveEnvironmentItem(env: EnvironmentItem) {
  environments.update((list) => list.map((e) => (e.id === env.id ? env : e)));
  if (!isTauri()) return;
  const existingTimer = envSaveTimers.get(env.id);
  if (existingTimer) {
    clearTimeout(existingTimer);
    envSaveTimers.delete(env.id);
  }
  await tauriSaveEnvironment(env);
  environments.set(await getEnvironments());
}

/**
 * Deletes an environment by ID and clears active selection if it was active.
 * @param {string} id - Environment ID to delete.
 * @returns {Promise<void>}
 */
export async function removeEnvironment(id: string) {
  const existingTimer = envSaveTimers.get(id);
  if (existingTimer) {
    clearTimeout(existingTimer);
    envSaveTimers.delete(id);
  }
  environments.update((list) => list.filter((e) => e.id !== id));
  if (get(activeEnvironmentId) === id) {
    activeEnvironmentId.set(null);
  }
  if (get(editingEnvironmentId) === id) {
    editingEnvironmentId.set(null);
  }
  if (!isTauri()) return;
  await tauriDeleteEnvironment(id);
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
