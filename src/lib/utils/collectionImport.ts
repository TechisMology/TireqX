import type {
  AuthConfig,
  BodyType,
  FormDataRow,
  KeyValueRow,
  RequestItem,
  RequestSettings
} from '$lib/services/tauri';
import {
  defaultAuthConfig,
  defaultRequestSettings,
  HTTP_METHODS,
  type HttpMethod
} from '$lib/stores/requests';
import { stripQueryFromUrl, syncParamsFromUrl } from '$lib/utils/url';

export interface ImportedFolderDraft {
  tempId: string;
  parentTempId: string | null;
  name: string;
  sortOrder: number;
}

export type ImportedRequestDraft = Omit<RequestItem, 'id' | 'collectionId' | 'updatedAt'> & {
  folderTempId?: string | null;
};

export interface ImportedCollectionData {
  name: string;
  formatLabel: 'Postman v2.1' | 'TireqX JSON';
  folders: ImportedFolderDraft[];
  requests: ImportedRequestDraft[];
}

/**
 * Generates a unique local identifier for imported table rows.
 * @returns {string} Generated row ID string.
 */
function makeRowId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Normalizes an arbitrary method string into a supported `HttpMethod`.
 * @param {unknown} method - Raw method value from imported JSON.
 * @returns {HttpMethod} Valid uppercase HTTP method, defaulting to `'GET'`.
 */
function normalizeImportedMethod(method: unknown): HttpMethod {
  const upper = typeof method === 'string' ? method.trim().toUpperCase() : 'GET';
  if (upper === 'DEL') return 'DELETE';
  if ((HTTP_METHODS as string[]).includes(upper)) return upper as HttpMethod;
  return 'GET';
}

/**
 * Normalizes a body type string into a supported `BodyType`.
 * @param {unknown} bodyType - Raw body type string.
 * @returns {BodyType} Valid body type, defaulting to `'none'`.
 */
function normalizeImportedBodyType(bodyType: unknown): BodyType {
  const valid: BodyType[] = ['none', 'json', 'form-data', 'x-www-form-urlencoded', 'raw', 'binary'];
  if (typeof bodyType === 'string' && (valid as string[]).includes(bodyType)) {
    return bodyType as BodyType;
  }
  return 'none';
}

/**
 * Normalizes an array of key-value objects into `KeyValueRow[]` with fresh IDs.
 * @param {unknown} input - Raw rows array from TireqX JSON.
 * @returns {KeyValueRow[]} Sanitized key-value rows.
 */
function normalizeKeyValueRows(input: unknown): KeyValueRow[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((r): r is Record<string, unknown> => r !== null && typeof r === 'object')
    .map((r) => ({
      id: makeRowId(),
      enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
      key: typeof r.key === 'string' ? r.key : '',
      value: typeof r.value === 'string' ? r.value : '',
      description: typeof r.description === 'string' ? r.description : ''
    }));
}

/**
 * Normalizes an array of form-data objects into `FormDataRow[]` with fresh IDs.
 * @param {unknown} input - Raw form-data rows from TireqX JSON.
 * @returns {FormDataRow[]} Sanitized form-data rows.
 */
function normalizeFormDataRows(input: unknown): FormDataRow[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((r): r is Record<string, unknown> => r !== null && typeof r === 'object')
    .map((r) => ({
      id: makeRowId(),
      enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
      key: typeof r.key === 'string' ? r.key : '',
      fieldType: r.fieldType === 'file' ? 'file' : 'text',
      value: typeof r.value === 'string' ? r.value : '',
      fileName: typeof r.fileName === 'string' ? r.fileName : '',
      mimeType: typeof r.mimeType === 'string' ? r.mimeType : '',
      fileSize: typeof r.fileSize === 'number' ? r.fileSize : 0,
      fileBase64: typeof r.fileBase64 === 'string' ? r.fileBase64 : '',
      description: typeof r.description === 'string' ? r.description : ''
    }));
}

/**
 * Extracts a key-value string map from Postman's `[{ key, value }]` auth attribute array.
 * @param {unknown} list - Postman auth attribute array.
 * @returns {Record<string, string>} Lookup map of auth attribute keys to string values.
 */
function postmanAttrMap(list: unknown): Record<string, string> {
  const map: Record<string, string> = {};
  if (!Array.isArray(list)) return map;
  for (const entry of list) {
    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      if (typeof obj.key === 'string') {
        map[obj.key] = obj.value != null ? String(obj.value) : '';
      }
    }
  }
  return map;
}

/**
 * Converts a Postman v2.1 auth block into a TireqX `AuthConfig`.
 * @param {unknown} authObj - Raw Postman `request.auth` object.
 * @returns {AuthConfig} Normalized authorization config.
 */
function fromPostmanAuth(authObj: unknown): AuthConfig {
  if (!authObj || typeof authObj !== 'object') return defaultAuthConfig();
  const auth = authObj as Record<string, unknown>;

  switch (auth.type) {
    case 'bearer': {
      const attrs = postmanAttrMap(auth.bearer);
      return defaultAuthConfig({ authType: 'bearer', token: attrs.token ?? '' });
    }
    case 'basic': {
      const attrs = postmanAttrMap(auth.basic);
      return defaultAuthConfig({
        authType: 'basic',
        username: attrs.username ?? '',
        password: attrs.password ?? ''
      });
    }
    case 'apikey': {
      const attrs = postmanAttrMap(auth.apikey);
      return defaultAuthConfig({
        authType: 'api-key',
        apiKeyName: attrs.key ?? '',
        apiKeyValue: attrs.value ?? '',
        apiKeyIn: attrs.in === 'query' ? 'query' : 'header'
      });
    }
    default:
      return defaultAuthConfig();
  }
}

/**
 * Resolves a Postman `request.url` (string or structured object) into base URL and query parameters.
 * @param {unknown} rawUrl - Raw Postman URL string or URL descriptor object.
 * @returns {{ url: string; params: KeyValueRow[] }} Normalized URL string and query parameter rows.
 */
function fromPostmanUrl(rawUrl: unknown): { url: string; params: KeyValueRow[] } {
  if (typeof rawUrl === 'string') {
    return {
      url: rawUrl,
      params: syncParamsFromUrl(rawUrl, []).filter((p) => p.key.trim() !== '')
    };
  }

  if (!rawUrl || typeof rawUrl !== 'object') {
    return { url: '', params: [] };
  }

  const u = rawUrl as Record<string, unknown>;
  let urlStr = typeof u.raw === 'string' ? u.raw : '';

  if (!urlStr) {
    const protocol = typeof u.protocol === 'string' ? `${u.protocol}://` : 'http://';
    const host = Array.isArray(u.host)
      ? u.host.map(String).join('.')
      : typeof u.host === 'string'
        ? u.host
        : '';
    const path = Array.isArray(u.path)
      ? u.path.map(String).join('/')
      : typeof u.path === 'string'
        ? u.path
        : '';
    if (host) {
      urlStr = `${protocol}${host}${path ? `/${path.replace(/^\/+/, '')}` : ''}`;
    }
  }

  if (Array.isArray(u.query)) {
    const params: KeyValueRow[] = u.query
      .filter((q): q is Record<string, unknown> => q !== null && typeof q === 'object')
      .map((q) => ({
        id: makeRowId(),
        enabled: q.disabled !== true,
        key: typeof q.key === 'string' ? q.key : '',
        value: typeof q.value === 'string' ? q.value : '',
        description: typeof q.description === 'string' ? q.description : ''
      }))
      .filter((p) => p.key.trim() !== '' || p.value.trim() !== '');

    return { url: urlStr || stripQueryFromUrl(urlStr), params };
  }

  return {
    url: urlStr,
    params: syncParamsFromUrl(urlStr, []).filter((p) => p.key.trim() !== '')
  };
}

/**
 * Maps a Postman `request.body` block into TireqX body fields.
 * @param {unknown} bodyObj - Raw Postman `request.body` object.
 * @param {KeyValueRow[]} headers - Parsed request headers for JSON Content-Type detection.
 * @returns {Pick<ImportedRequestDraft, 'bodyType' | 'bodyContent' | 'rawContentType' | 'formData' | 'urlEncoded' | 'binaryFile'>} TireqX body fields.
 */
function fromPostmanBody(
  bodyObj: unknown,
  headers: KeyValueRow[]
): Pick<
  ImportedRequestDraft,
  'bodyType' | 'bodyContent' | 'rawContentType' | 'formData' | 'urlEncoded' | 'binaryFile'
> {
  const empty = {
    bodyType: 'none',
    bodyContent: '',
    rawContentType: 'text/plain',
    formData: [] as FormDataRow[],
    urlEncoded: [] as KeyValueRow[],
    binaryFile: null
  };

  if (!bodyObj || typeof bodyObj !== 'object') return empty;
  const body = bodyObj as Record<string, unknown>;

  switch (body.mode) {
    case 'raw': {
      const content = typeof body.raw === 'string' ? body.raw : '';
      const lang =
        (body.options as { raw?: { language?: string } } | undefined)?.raw?.language?.toLowerCase() ??
        '';
      const hasJsonHeader = headers.some(
        (h) =>
          h.enabled &&
          h.key.trim().toLowerCase() === 'content-type' &&
          h.value.toLowerCase().includes('json')
      );

      if (lang === 'json' || (!lang && hasJsonHeader)) {
        return { ...empty, bodyType: 'json', bodyContent: content };
      }

      const rawTypeMap: Record<string, string> = {
        xml: 'application/xml',
        html: 'text/html',
        javascript: 'application/javascript'
      };
      return {
        ...empty,
        bodyType: 'raw',
        bodyContent: content,
        rawContentType: rawTypeMap[lang] ?? 'text/plain'
      };
    }
    case 'urlencoded': {
      const list = Array.isArray(body.urlencoded) ? body.urlencoded : [];
      const urlEncoded: KeyValueRow[] = list
        .filter((r): r is Record<string, unknown> => r !== null && typeof r === 'object')
        .map((r) => ({
          id: makeRowId(),
          enabled: r.disabled !== true,
          key: typeof r.key === 'string' ? r.key : '',
          value: typeof r.value === 'string' ? r.value : '',
          description: typeof r.description === 'string' ? r.description : ''
        }));
      return { ...empty, bodyType: 'x-www-form-urlencoded', urlEncoded };
    }
    case 'formdata': {
      const list = Array.isArray(body.formdata) ? body.formdata : [];
      const formData: FormDataRow[] = list
        .filter((r): r is Record<string, unknown> => r !== null && typeof r === 'object')
        .map((r) => ({
          id: makeRowId(),
          enabled: r.disabled !== true,
          key: typeof r.key === 'string' ? r.key : '',
          fieldType: r.type === 'file' ? 'file' : 'text',
          value: typeof r.value === 'string' ? r.value : '',
          fileName: typeof r.src === 'string' ? r.src : '',
          mimeType: '',
          fileSize: 0,
          fileBase64: '',
          description: typeof r.description === 'string' ? r.description : ''
        }));
      return { ...empty, bodyType: 'form-data', formData };
    }
    case 'file': {
      const src = (body.file as { src?: unknown } | undefined)?.src;
      const fileName = typeof src === 'string' ? src : '';
      return {
        ...empty,
        bodyType: 'binary',
        binaryFile: fileName
          ? { fileName, mimeType: 'application/octet-stream', fileSize: 0, fileBase64: '' }
          : null
      };
    }
    default:
      return empty;
  }
}

/**
 * Extracts a JavaScript source string for a specific Postman event listener (`prerequest` or `test`).
 * @param {unknown} events - Raw Postman `item.event` array.
 * @param {'prerequest' | 'test'} listen - Event phase to extract.
 * @returns {string} Joined script source code, or empty string if absent.
 */
function extractPostmanEventScript(events: unknown, listen: 'prerequest' | 'test'): string {
  if (!Array.isArray(events)) return '';
  const match = events.find(
    (ev): ev is Record<string, unknown> =>
      ev !== null && typeof ev === 'object' && (ev as Record<string, unknown>).listen === listen
  );
  const scriptExec = (match?.script as { exec?: unknown } | undefined)?.exec;
  if (Array.isArray(scriptExec)) {
    return scriptExec.map(String).join('\n');
  }
  if (typeof scriptExec === 'string') {
    return scriptExec;
  }
  return '';
}

/**
 * Recursively collects Postman collection folders and requests while preserving multi-level hierarchy.
 * @param {unknown[]} items - Postman `item` array.
 * @param {string | null} parentTempId - Temporary ID of the current parent folder (`null` for root).
 * @param {ImportedFolderDraft[]} foldersOut - Output array collecting nested folder drafts in parent-first order.
 * @param {ImportedRequestDraft[]} requestsOut - Output array collecting converted request drafts.
 * @returns {void}
 */
function collectPostmanItems(
  items: unknown[],
  parentTempId: string | null,
  foldersOut: ImportedFolderDraft[],
  requestsOut: ImportedRequestDraft[]
): void {
  let folderOrder = 0;

  for (const entry of items) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const rawName =
      typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Untitled Request';

    if (Array.isArray(obj.item)) {
      const tempId = `imp-fld-${foldersOut.length + 1}`;
      foldersOut.push({
        tempId,
        parentTempId,
        name: rawName === 'Untitled Request' ? `Folder ${foldersOut.length + 1}` : rawName,
        sortOrder: folderOrder++
      });
      collectPostmanItems(obj.item, tempId, foldersOut, requestsOut);
      continue;
    }

    if (!obj.request || typeof obj.request !== 'object') continue;
    const req = obj.request as Record<string, unknown>;

    const headers: KeyValueRow[] = Array.isArray(req.header)
      ? req.header
          .filter((h): h is Record<string, unknown> => h !== null && typeof h === 'object')
          .map((h) => ({
            id: makeRowId(),
            enabled: h.disabled !== true,
            key: typeof h.key === 'string' ? h.key : '',
            value: typeof h.value === 'string' ? h.value : '',
            description: typeof h.description === 'string' ? h.description : ''
          }))
      : [];

    const { url, params } = fromPostmanUrl(req.url);
    const bodyFields = fromPostmanBody(req.body, headers);

    const preRequestScript = extractPostmanEventScript(obj.event, 'prerequest');
    const testScript = extractPostmanEventScript(obj.event, 'test');

    requestsOut.push({
      name: rawName,
      folderId: null,
      folderTempId: parentTempId,
      method: normalizeImportedMethod(req.method),
      url,
      params,
      headers,
      ...bodyFields,
      auth: fromPostmanAuth(req.auth),
      preRequestScript,
      testScript,
      settings: defaultRequestSettings(),
      sortOrder: requestsOut.length
    });
  }
}

/**
 * Orders imported folders so parents always appear before their children during database insertion.
 * @param {ImportedFolderDraft[]} rawFolders - Unordered folder drafts from TireqX JSON.
 * @returns {ImportedFolderDraft[]} Topologically ordered folder drafts.
 */
function orderFoldersParentFirst(rawFolders: ImportedFolderDraft[]): ImportedFolderDraft[] {
  const remaining = [...rawFolders];
  const placed = new Set<string>();
  const ordered: ImportedFolderDraft[] = [];

  while (remaining.length > 0) {
    let progressed = false;
    for (let i = 0; i < remaining.length; ) {
      const f = remaining[i];
      if (!f.parentTempId || placed.has(f.parentTempId)) {
        ordered.push(f);
        placed.add(f.tempId);
        remaining.splice(i, 1);
        progressed = true;
      } else {
        i++;
      }
    }
    if (!progressed) {
      // Fallback for broken/cyclic parent references: attach remaining folders at root.
      for (const orphan of remaining) {
        ordered.push({ ...orphan, parentTempId: null });
      }
      break;
    }
  }

  return ordered;
}

/**
 * Parses a raw JSON string exported from Postman v2.0/v2.1 or TireqX into importable collection data.
 * @param {string} rawJson - Raw JSON text from file upload or clipboard paste.
 * @returns {ImportedCollectionData} Parsed collection name, detected format, and normalized requests.
 */
export function parseCollectionImport(rawJson: string): ImportedCollectionData {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    throw new Error('JSON content cannot be empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Syntax error';
    throw new Error(`Invalid JSON file: ${detail}`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('JSON root must be an object.');
  }

  const root = parsed as Record<string, unknown>;

  if (root.format === 'tireqx-collection' && root.collection && typeof root.collection === 'object') {
    const col = root.collection as Record<string, unknown>;
    const name =
      typeof col.name === 'string' && col.name.trim() ? col.name.trim() : 'Imported Collection';
    const rawFolders = Array.isArray(col.folders) ? col.folders : [];
    const folderDrafts: ImportedFolderDraft[] = orderFoldersParentFirst(
      rawFolders
        .filter((f): f is Record<string, unknown> => f !== null && typeof f === 'object')
        .map((f, idx) => ({
          tempId:
            typeof f.id === 'string' && f.id.trim() ? f.id.trim() : `imp-fld-${idx + 1}`,
          parentTempId:
            typeof f.parentId === 'string' && f.parentId.trim() ? f.parentId.trim() : null,
          name:
            typeof f.name === 'string' && f.name.trim() ? f.name.trim() : `Folder ${idx + 1}`,
          sortOrder: typeof f.sortOrder === 'number' ? f.sortOrder : idx
        }))
    );
    const knownFolderIds = new Set(folderDrafts.map((f) => f.tempId));
    const rawRequests = Array.isArray(col.requests) ? col.requests : [];

    const requests: ImportedRequestDraft[] = rawRequests
      .filter((r): r is Record<string, unknown> => r !== null && typeof r === 'object')
      .map((r, idx) => {
        const rawFolderId =
          typeof r.folderId === 'string' && knownFolderIds.has(r.folderId.trim())
            ? r.folderId.trim()
            : null;
        return {
          name:
            typeof r.name === 'string' && r.name.trim() ? r.name.trim() : `Request ${idx + 1}`,
          folderId: null,
          folderTempId: rawFolderId,
          method: normalizeImportedMethod(r.method),
          url: typeof r.url === 'string' ? r.url : '',
          params: normalizeKeyValueRows(r.params),
          headers: normalizeKeyValueRows(r.headers),
          bodyType: normalizeImportedBodyType(r.bodyType),
          bodyContent: typeof r.bodyContent === 'string' ? r.bodyContent : '',
          rawContentType:
            typeof r.rawContentType === 'string' && r.rawContentType.trim()
              ? r.rawContentType
              : 'text/plain',
          formData: normalizeFormDataRows(r.formData),
          urlEncoded: normalizeKeyValueRows(r.urlEncoded),
          binaryFile:
            r.binaryFile && typeof r.binaryFile === 'object'
              ? {
                  fileName: String((r.binaryFile as Record<string, unknown>).fileName ?? ''),
                  mimeType: String(
                    (r.binaryFile as Record<string, unknown>).mimeType ?? 'application/octet-stream'
                  ),
                  fileSize: Number((r.binaryFile as Record<string, unknown>).fileSize ?? 0),
                  fileBase64: String((r.binaryFile as Record<string, unknown>).fileBase64 ?? '')
                }
              : null,
          auth: defaultAuthConfig(
            r.auth && typeof r.auth === 'object' ? (r.auth as Partial<AuthConfig>) : undefined
          ),
          preRequestScript: typeof r.preRequestScript === 'string' ? r.preRequestScript : '',
          testScript: typeof r.testScript === 'string' ? r.testScript : '',
          settings: defaultRequestSettings(
            r.settings && typeof r.settings === 'object'
              ? (r.settings as Partial<RequestSettings>)
              : undefined
          ),
          sortOrder: typeof r.sortOrder === 'number' ? r.sortOrder : idx
        };
      });

    return { name, formatLabel: 'TireqX JSON', folders: folderDrafts, requests };
  }

  if (Array.isArray(root.item)) {
    const info = root.info as Record<string, unknown> | undefined;
    const name =
      info && typeof info.name === 'string' && info.name.trim()
        ? info.name.trim()
        : 'Imported Collection';
    const folders: ImportedFolderDraft[] = [];
    const requests: ImportedRequestDraft[] = [];
    collectPostmanItems(root.item, null, folders, requests);

    return { name, formatLabel: 'Postman v2.1', folders, requests };
  }

  throw new Error(
    'Unrecognized collection format. Please select a Postman v2.1 or TireqX JSON collection file.'
  );
}
