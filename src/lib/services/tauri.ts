import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';

export type BodyType =
  | 'none'
  | 'json'
  | 'form-data'
  | 'x-www-form-urlencoded'
  | 'raw'
  | 'binary';

export type AuthType = 'none' | 'bearer' | 'basic' | 'api-key';

export interface AuthConfig {
  authType: AuthType;
  token: string;
  username: string;
  password: string;
  apiKeyName: string;
  apiKeyValue: string;
  apiKeyIn: 'header' | 'query';
}

export interface KeyValueRow {
  id: string;
  enabled: boolean;
  key: string;
  value: string;
  description: string;
}

export interface FormDataRow {
  id: string;
  enabled: boolean;
  key: string;
  fieldType: 'text' | 'file';
  value: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileBase64: string;
  description: string;
}

export interface BinaryFilePayload {
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileBase64: string;
}

export interface RequestSettings {
  timeoutMs?: number | null;
  verifySsl?: boolean | null;
  followRedirects?: boolean | null;
  maxRedirects?: number | null;
  userAgent?: string | null;
  saveHistory?: boolean | null;
}

export interface RequestItem {
  id: string;
  collectionId: string;
  name: string;
  method: string;
  url: string;
  params: KeyValueRow[];
  headers: KeyValueRow[];
  bodyType: string;
  bodyContent: string;
  rawContentType: string;
  formData: FormDataRow[];
  urlEncoded: KeyValueRow[];
  binaryFile: BinaryFilePayload | null;
  auth: AuthConfig;
  preRequestScript?: string;
  testScript?: string;
  settings?: RequestSettings;
  sortOrder: number;
  updatedAt: number;
}

export interface CollectionWithRequests {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: number;
  requests: RequestItem[];
}

export interface EnvironmentVar {
  id: string;
  enabled: boolean;
  key: string;
  value: string;
}

export interface EnvironmentItem {
  id: string;
  name: string;
  variables: EnvironmentVar[];
  isActive: boolean;
  updatedAt: number;
}

export interface HttpRequestPayload {
  method: string;
  url: string;
  params: KeyValueRow[];
  headers: KeyValueRow[];
  bodyType: string;
  bodyContent: string;
  rawContentType: string;
  formData: FormDataRow[];
  urlEncoded: KeyValueRow[];
  binaryFile: BinaryFilePayload | null;
  auth: AuthConfig;
  timeoutMs?: number;
  verifySsl?: boolean;
  followRedirects?: boolean;
  maxRedirects?: number;
  userAgent?: string;
  saveHistory?: boolean;
}

export interface StorageInfo {
  dbPath: string;
  dbSizeBytes: number;
}

export interface HttpHeader {
  key: string;
  value: string;
}

export interface ResponseTiming {
  ttfbMs: number;
  downloadMs: number;
  totalMs: number;
}

export interface HttpResponsePayload {
  status: number;
  statusText: string;
  headers: HttpHeader[];
  body: string;
  durationMs: number;
  sizeBytes: number;
  headerBytes?: number;
  timing?: ResponseTiming | null;
  finalUrl?: string;
}

export interface HistoryItem {
  id: string;
  method: string;
  url: string;
  status: number | null;
  statusText: string | null;
  durationMs: number | null;
  sizeBytes: number | null;
  request: HttpRequestPayload;
  response: HttpResponsePayload | null;
  createdAt: number;
}

/**
 * Checks whether the application is running inside a Tauri desktop runtime.
 * @returns {boolean} True when Tauri internals are present on `window`.
 */
export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Fetches all saved collections along with their nested requests from SQLite.
 * @returns {Promise<CollectionWithRequests[]>} List of collections and requests.
 */
export async function getCollections(): Promise<CollectionWithRequests[]> {
  if (!isTauri()) return [];
  return invoke<CollectionWithRequests[]>('get_collections');
}

export type BridgeEventName = 'external-change' | 'open-request' | 'send-request';

export interface BridgeSendOutcome {
  /** Reason no response was received, or `null` on success. */
  error: string | null;
  response: HttpResponsePayload | null;
  environment: string | null;
  testResults: Array<{ name: string; passed: boolean; error: string | null }>;
  testError: string | null;
}

/**
 * Returns the outcome of a bridged send to the waiting MCP tool.
 * @param {number} callId - Call ID from the `send-request` event.
 * @param {BridgeSendOutcome} outcome - What the request tab shows after sending.
 * @returns {Promise<void>}
 */
export async function completeBridgeSend(callId: number, outcome: BridgeSendOutcome): Promise<void> {
  return invoke('complete_bridge_send', { callId, outcome });
}

/**
 * Subscribes to an event the backend emits after a bridged MCP tool ran in this app.
 * @param {BridgeEventName} name - Event name.
 * @param {(payload: T) => void} handler - Called with the event payload.
 * @returns {() => void} Function that ends the subscription.
 */
export function onBackendEvent<T>(
  name: BridgeEventName,
  handler: (payload: T) => void
): () => void {
  if (!isTauri()) return () => {};
  const unlisten = listen<T>(name, (event) => handler(event.payload));
  unlisten.catch((err) => console.error(`Failed to subscribe to ${name}:`, err));
  return () => void unlisten.then((stop) => stop()).catch(() => {});
}

/**
 * Creates a new collection in SQLite.
 * @param {string} name - Display name for the new collection.
 * @returns {Promise<CollectionWithRequests>} Newly created collection record.
 */
export async function createCollection(name: string): Promise<CollectionWithRequests> {
  return invoke<CollectionWithRequests>('create_collection', { name });
}

/**
 * Renames a saved collection in SQLite.
 * @param {string} id - Collection ID to rename.
 * @param {string} name - New display name for the collection.
 * @returns {Promise<void>}
 */
export async function renameCollection(id: string, name: string): Promise<void> {
  return invoke('rename_collection', { id, name });
}

/**
 * Deletes a collection and its associated requests by ID.
 * @param {string} id - Collection ID to remove.
 * @returns {Promise<void>}
 */
export async function deleteCollection(id: string): Promise<void> {
  return invoke('delete_collection', { id });
}

/**
 * Inserts or updates a saved request in SQLite.
 * @param {RequestItem} request - Full request configuration to persist.
 * @returns {Promise<RequestItem>} Persisted request item with normalized ID.
 */
export async function saveRequest(request: RequestItem): Promise<RequestItem> {
  return invoke<RequestItem>('save_request', { request });
}

/**
 * Renames a saved request in SQLite.
 * @param {string} id - Request ID to rename.
 * @param {string} name - New display name for the request.
 * @returns {Promise<void>}
 */
export async function renameRequest(id: string, name: string): Promise<void> {
  return invoke('rename_request', { id, name });
}

/**
 * Deletes a saved request from SQLite by ID.
 * @param {string} id - Request ID to delete.
 * @returns {Promise<void>}
 */
export async function deleteRequest(id: string): Promise<void> {
  return invoke('delete_request', { id });
}

/**
 * Retrieves all saved environments and their variables from SQLite.
 * @returns {Promise<EnvironmentItem[]>} List of stored environments.
 */
export async function getEnvironments(): Promise<EnvironmentItem[]> {
  if (!isTauri()) return [];
  return invoke<EnvironmentItem[]>('get_environments');
}

/**
 * Creates or updates an environment and its variables in SQLite.
 * @param {EnvironmentItem} env - Environment item to save.
 * @returns {Promise<EnvironmentItem>} Saved environment item.
 */
export async function saveEnvironment(env: EnvironmentItem): Promise<EnvironmentItem> {
  return invoke<EnvironmentItem>('save_environment', { env });
}

/**
 * Sets the active environment ID in SQLite, or clears it when `null` is passed.
 * @param {string | null} id - Target environment ID, or `null` for no environment.
 * @returns {Promise<void>}
 */
export async function setActiveEnvironment(id: string | null): Promise<void> {
  if (!isTauri()) return;
  return invoke('set_active_environment', { id });
}

/**
 * Deletes an environment from SQLite by ID.
 * @param {string} id - Environment ID to remove.
 * @returns {Promise<void>}
 */
export async function deleteEnvironment(id: string): Promise<void> {
  return invoke('delete_environment', { id });
}

/**
 * Fetches recent HTTP request history entries from SQLite.
 * @param {number} [limit=50] - Maximum number of history entries to return.
 * @returns {Promise<HistoryItem[]>} Ordered list of history records (newest first).
 */
export async function getHistory(limit = 50): Promise<HistoryItem[]> {
  if (!isTauri()) return [];
  return invoke<HistoryItem[]>('get_history', { limit });
}

/**
 * Clears all stored HTTP execution history records from SQLite.
 * @returns {Promise<void>}
 */
export async function clearHistory(): Promise<void> {
  if (!isTauri()) return;
  return invoke('clear_history');
}

/**
 * Writes an exported text file into the user's Downloads directory via Tauri.
 * @param {string} fileName - Target file name (e.g. `collection.postman_collection.json`).
 * @param {string} content - Serialized file contents to write.
 * @returns {Promise<string>} Absolute filesystem path of the written file.
 */
export async function saveExportFile(fileName: string, content: string): Promise<string> {
  return invoke<string>('save_export_file', { fileName, content });
}

/**
 * Retrieves local SQLite database path and file size from the Tauri backend.
 * @returns {Promise<StorageInfo | null>} Database path and byte size, or `null` outside Tauri.
 */
export async function getStorageInfo(): Promise<StorageInfo | null> {
  if (!isTauri()) return null;
  return invoke<StorageInfo>('get_storage_info');
}

/**
 * Checks whether the current runtime environment is macOS.
 * @returns {boolean} True when running on macOS.
 */
export function isMacOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|Macintosh|MacIntel/i.test(navigator.platform || navigator.userAgent);
}

/**
 * Updates the desktop application window title (and browser document title outside Tauri).
 * @param {string} title - New window title text.
 * @returns {Promise<void>}
 */
export async function setWindowTitle(title: string): Promise<void> {
  if (typeof document !== 'undefined') {
    document.title = title;
  }
  if (!isTauri()) return;
  try {
    await getCurrentWindow().setTitle(title);
  } catch {
    // Ignore when window handle is unavailable during shutdown/HMR
  }
}

/**
 * Minimizes the current Tauri desktop window.
 * @returns {Promise<void>}
 */
export async function minimizeWindow(): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().minimize();
}

/**
 * Toggles the current Tauri desktop window between maximized and normal size.
 * @returns {Promise<void>}
 */
export async function toggleMaximizeWindow(): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().toggleMaximize();
}

/**
 * Closes the current Tauri desktop window.
 * @returns {Promise<void>}
 */
export async function closeWindow(): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().close();
}

/**
 * Starts native OS window dragging from the custom frameless titlebar.
 * @returns {Promise<void>}
 */
export async function startWindowDragging(): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().startDragging();
}

/**
 * Checks whether the current Tauri desktop window is maximized.
 * @returns {Promise<boolean>} True when the window is currently maximized.
 */
export async function isWindowMaximized(): Promise<boolean> {
  if (!isTauri()) return false;
  try {
    return await getCurrentWindow().isMaximized();
  } catch {
    return false;
  }
}

/**
 * Subscribes to native window resize events so UI controls can stay in sync with maximize state.
 * @param {() => void} callback - Listener invoked whenever the desktop window resizes.
 * @returns {Promise<() => void>} Unlisten cleanup callback.
 */
export async function onWindowResized(callback: () => void): Promise<() => void> {
  if (!isTauri()) return () => {};
  try {
    return await getCurrentWindow().onResized(callback);
  } catch {
    return () => {};
  }
}

/**
 * Executes an HTTP request through the Rust `reqwest` backend and records history.
 * @param {HttpRequestPayload} payload - Request method, URL, params, headers, auth, and body.
 * @returns {Promise<HttpResponsePayload>} Response status, headers, body, timing, and size.
 */
export async function sendHttpRequest(payload: HttpRequestPayload): Promise<HttpResponsePayload> {
  if (!isTauri()) {
    throw new Error('HTTP runner membutuhkan runtime desktop Tauri (`bun run tauri dev`).');
  }
  return invoke<HttpResponsePayload>('send_http_request', { payload });
}
