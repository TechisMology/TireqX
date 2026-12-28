import type { AuthConfig, CollectionWithRequests, FolderItem, RequestItem } from '$lib/services/tauri';
import { buildUrlWithParams } from '$lib/utils/url';

export type ExportFormat = 'postman-v2.1' | 'tireqx-json';

/**
 * Converts an arbitrary collection name into a filesystem-safe lowercase slug.
 * @param {string} name - Raw collection display name.
 * @returns {string} Sanitized slug suitable for filenames.
 */
export function sanitizeFileName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'collection';
}

/**
 * Generates the default export filename for a collection and format.
 * @param {string} collectionName - Collection display name.
 * @param {ExportFormat} format - Selected export format.
 * @returns {string} Suggested JSON filename with standard extension.
 */
export function buildExportFileName(collectionName: string, format: ExportFormat): string {
  const slug = sanitizeFileName(collectionName);
  return format === 'postman-v2.1'
    ? `${slug}.postman_collection.json`
    : `${slug}.tireqx.json`;
}

/**
 * Maps a TireqX `AuthConfig` object to a Postman Collection v2.1 auth block.
 * @param {AuthConfig} auth - Request authorization configuration.
 * @returns {Record<string, unknown> | undefined} Postman auth object, or `undefined` when auth is `'none'`.
 */
function toPostmanAuth(auth: AuthConfig): Record<string, unknown> | undefined {
  switch (auth.authType) {
    case 'bearer':
      return {
        type: 'bearer',
        bearer: [{ key: 'token', value: auth.token, type: 'string' }]
      };
    case 'basic':
      return {
        type: 'basic',
        basic: [
          { key: 'username', value: auth.username, type: 'string' },
          { key: 'password', value: auth.password, type: 'string' }
        ]
      };
    case 'api-key':
      return {
        type: 'apikey',
        apikey: [
          { key: 'key', value: auth.apiKeyName, type: 'string' },
          { key: 'value', value: auth.apiKeyValue, type: 'string' },
          { key: 'in', value: auth.apiKeyIn, type: 'string' }
        ]
      };
    default:
      return undefined;
  }
}

/**
 * Maps a TireqX `RequestItem` body configuration to a Postman Collection v2.1 body object.
 * @param {RequestItem} req - Saved request item.
 * @returns {Record<string, unknown> | undefined} Postman body payload, or `undefined` for `'none'`.
 */
function toPostmanBody(req: RequestItem): Record<string, unknown> | undefined {
  switch (req.bodyType) {
    case 'json':
      return {
        mode: 'raw',
        raw: req.bodyContent,
        options: { raw: { language: 'json' } }
      };
    case 'raw':
      return {
        mode: 'raw',
        raw: req.bodyContent
      };
    case 'x-www-form-urlencoded':
      return {
        mode: 'urlencoded',
        urlencoded: req.urlEncoded
          .filter((r) => r.key.trim() !== '')
          .map((r) => ({
            key: r.key,
            value: r.value,
            description: r.description || undefined,
            disabled: !r.enabled,
            type: 'text'
          }))
      };
    case 'form-data':
      return {
        mode: 'formdata',
        formdata: req.formData
          .filter((r) => r.key.trim() !== '')
          .map((r) =>
            r.fieldType === 'file'
              ? {
                  key: r.key,
                  src: r.fileName || '',
                  description: r.description || undefined,
                  disabled: !r.enabled,
                  type: 'file'
                }
              : {
                  key: r.key,
                  value: r.value,
                  description: r.description || undefined,
                  disabled: !r.enabled,
                  type: 'text'
                }
          )
      };
    case 'binary':
      return {
        mode: 'file',
        file: { src: req.binaryFile?.fileName ?? '' }
      };
    default:
      return undefined;
  }
}

/**
 * Converts a single TireqX `RequestItem` into a Postman Collection v2.1 item entry.
 * @param {RequestItem} req - Saved request item to transform.
 * @returns {Record<string, unknown>} Postman v2.1 request item object.
 */
function toPostmanItem(req: RequestItem): Record<string, unknown> {
  const rawUrl = buildUrlWithParams(req.url, req.params);
  const query = req.params
    .filter((p) => p.key.trim() !== '')
    .map((p) => ({
      key: p.key,
      value: p.value,
      description: p.description || undefined,
      disabled: !p.enabled
    }));

  const header = req.headers
    .filter((h) => h.key.trim() !== '')
    .map((h) => ({
      key: h.key,
      value: h.value,
      description: h.description || undefined,
      disabled: !h.enabled
    }));

  const requestObj: Record<string, unknown> = {
    method: req.method,
    header,
    url: query.length > 0 ? { raw: rawUrl, query } : { raw: rawUrl }
  };

  const auth = toPostmanAuth(req.auth);
  if (auth) requestObj.auth = auth;

  const body = toPostmanBody(req);
  if (body) requestObj.body = body;

  const item: Record<string, unknown> = {
    name: req.name,
    request: requestObj
  };

  const events: Array<Record<string, unknown>> = [];
  if (req.preRequestScript?.trim()) {
    events.push({
      listen: 'prerequest',
      script: {
        type: 'text/javascript',
        exec: req.preRequestScript.split('\n')
      }
    });
  }
  if (req.testScript?.trim()) {
    events.push({
      listen: 'test',
      script: {
        type: 'text/javascript',
        exec: req.testScript.split('\n')
      }
    });
  }
  if (events.length > 0) {
    item.event = events;
  }

  return item;
}

/**
 * Recursively builds Postman Collection v2.1 `item` entries preserving multi-level folder hierarchy.
 * @param {FolderItem[]} folders - All folders in the collection.
 * @param {RequestItem[]} requests - All requests in the collection.
 * @param {string | null} parentId - Parent folder ID (`null` for collection root).
 * @returns {Array<Record<string, unknown>>} Nested Postman folder & request items.
 */
function buildPostmanTreeItems(
  folders: FolderItem[],
  requests: RequestItem[],
  parentId: string | null
): Array<Record<string, unknown>> {
  const childFolders = folders
    .filter((f) => (f.parentId ?? null) === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);

  const childRequests = requests
    .filter((r) => (r.folderId ?? null) === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.updatedAt - b.updatedAt);

  const folderEntries: Array<Record<string, unknown>> = childFolders.map((folder) => ({
    name: folder.name,
    item: buildPostmanTreeItems(folders, requests, folder.id)
  }));

  return [...folderEntries, ...childRequests.map(toPostmanItem)];
}

/**
 * Serializes a collection and all its requests into formatted JSON in the chosen export format.
 * Preserves multi-level nested folder hierarchies in both Postman v2.1 and TireqX JSON.
 * @param {CollectionWithRequests} collection - Collection with nested folders and requests.
 * @param {ExportFormat} format - Target export schema (`postman-v2.1` or `tireqx-json`).
 * @returns {string} Pretty-printed JSON string ready for saving or copying.
 */
export function serializeCollectionExport(
  collection: CollectionWithRequests,
  format: ExportFormat
): string {
  if (format === 'tireqx-json') {
    return JSON.stringify(
      {
        format: 'tireqx-collection',
        version: 1,
        exportedAt: new Date().toISOString(),
        collection
      },
      null,
      2
    );
  }

  return JSON.stringify(
    {
      info: {
        _postman_id: collection.id,
        name: collection.name,
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
      },
      item: buildPostmanTreeItems(collection.folders ?? [], collection.requests, null)
    },
    null,
    2
  );
}
