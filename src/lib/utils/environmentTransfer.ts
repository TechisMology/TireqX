import type { EnvironmentVar } from '$lib/services/tauri';

export type EnvironmentExportFormat = 'postman-env' | 'tireqx-env';

export interface EnvironmentExportOptions {
  /** When `false` (default), variables marked `secret: true` are exported with empty values. */
  includeSecrets?: boolean;
}

export interface ImportedEnvironmentData {
  name: string;
  formatLabel: string;
  sourceScope: 'environment' | 'globals';
  variables: EnvironmentVar[];
  secretCount: number;
}

interface PostmanEnvironmentValue {
  key?: unknown;
  value?: unknown;
  type?: unknown;
  enabled?: unknown;
}

interface PostmanEnvironmentDocument {
  id?: unknown;
  name?: unknown;
  values?: unknown;
  _postman_variable_scope?: unknown;
}

interface TireqxEnvironmentDocument {
  format?: unknown;
  version?: unknown;
  environment?: {
    name?: unknown;
    variables?: unknown;
  };
}

/**
 * Converts an environment name into a filesystem-safe lowercase filename slug.
 * @param {string} name - Raw environment name.
 * @returns {string} Sanitized slug suitable for export filenames.
 */
function slugifyName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'environment';
}

/**
 * Builds the default export filename for an environment based on its name and target schema.
 * @param {string} name - Environment display name.
 * @param {EnvironmentExportFormat} format - Target export schema format.
 * @returns {string} Suggested `.json` filename.
 */
export function buildEnvironmentExportFileName(
  name: string,
  format: EnvironmentExportFormat
): string {
  const slug = slugifyName(name);
  return format === 'postman-env'
    ? `${slug}.postman_environment.json`
    : `${slug}.tireqx_environment.json`;
}

/**
 * Generates a unique local variable identifier for imported rows.
 * @param {number} index - Zero-based row index.
 * @returns {string} Unique variable ID string.
 */
function makeImportedVarId(index: number): string {
  return `env-var-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Serializes an environment (or Globals set) into Postman Environment JSON or TireqX Environment JSON.
 * By default (`includeSecrets: false`), variables marked `secret: true` have their values cleared
 * while retaining their keys and secret flag so templates can be safely shared.
 * @param {{ id?: string; name: string; variables: EnvironmentVar[] }} env - Environment data to export.
 * @param {EnvironmentExportFormat} format - Target output format (`'postman-env'` or `'tireqx-env'`).
 * @param {EnvironmentExportOptions} [options] - Optional export flags (such as `includeSecrets`).
 * @returns {string} Pretty-printed JSON string ready for clipboard copy or file download.
 */
export function serializeEnvironmentExport(
  env: { id?: string; name: string; variables: EnvironmentVar[] },
  format: EnvironmentExportFormat,
  options: EnvironmentExportOptions = {}
): string {
  const includeSecrets = options.includeSecrets === true;
  const nonEmptyVars = (env.variables ?? []).filter(
    (v) => v.key.trim() !== '' || v.value !== ''
  );

  if (format === 'postman-env') {
    const payload = {
      id: env.id || `tireqx-env-${slugifyName(env.name)}`,
      name: env.name.trim() || 'Untitled Environment',
      values: nonEmptyVars.map((v) => ({
        key: v.key,
        value: v.secret && !includeSecrets ? '' : v.value,
        type: v.secret ? 'secret' : 'default',
        enabled: v.enabled !== false
      })),
      _postman_variable_scope: 'environment',
      _postman_exported_at: new Date().toISOString(),
      _postman_exported_using: 'TireqX'
    };
    return JSON.stringify(payload, null, 2);
  }

  const payload = {
    format: 'tireqx-environment',
    version: 1,
    exportedAt: new Date().toISOString(),
    environment: {
      name: env.name.trim() || 'Untitled Environment',
      variables: nonEmptyVars.map((v) => ({
        key: v.key,
        value: v.secret && !includeSecrets ? '' : v.value,
        enabled: v.enabled !== false,
        secret: Boolean(v.secret)
      }))
    }
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses a raw JSON string in either Postman Environment/Globals JSON or TireqX Environment JSON format.
 * @param {string} rawJson - Raw JSON text from an uploaded file or pasted clipboard content.
 * @returns {ImportedEnvironmentData} Normalized environment name, variable list, format label, and secret count.
 */
export function parseEnvironmentImport(rawJson: string): ImportedEnvironmentData {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    throw new Error('Environment JSON cannot be empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid JSON syntax: ${msg}`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Environment file must be a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;

  // Guard against users accidentally importing a Postman/TireqX Collection into Environments
  if (
    obj.format === 'tireqx-collection' ||
    (obj.info && typeof obj.info === 'object' && Array.isArray(obj.item))
  ) {
    throw new Error(
      'This file looks like a Collection, not an Environment. Use Collections → Import instead.'
    );
  }

  // 1. TireqX Environment JSON
  if (obj.format === 'tireqx-environment') {
    const doc = obj as TireqxEnvironmentDocument;
    if (!doc.environment || typeof doc.environment !== 'object' || !Array.isArray(doc.environment.variables)) {
      throw new Error('Invalid TireqX environment file: missing "environment.variables" array.');
    }

    const name =
      typeof doc.environment.name === 'string' && doc.environment.name.trim()
        ? doc.environment.name.trim()
        : 'Imported Environment';

    const variables = normalizeVariableEntries(doc.environment.variables);
    return {
      name,
      formatLabel: 'TireqX Environment',
      sourceScope: 'environment',
      variables,
      secretCount: variables.filter((v) => v.secret).length
    };
  }

  // 2. Postman Environment or Postman Globals JSON
  const postmanDoc = obj as PostmanEnvironmentDocument;
  if (Array.isArray(postmanDoc.values)) {
    const scope =
      typeof postmanDoc._postman_variable_scope === 'string'
        ? postmanDoc._postman_variable_scope.toLowerCase()
        : 'environment';

    const isGlobals = scope === 'globals';
    const name =
      typeof postmanDoc.name === 'string' && postmanDoc.name.trim()
        ? postmanDoc.name.trim()
        : isGlobals
          ? 'Imported Globals'
          : 'Imported Environment';

    const variables = normalizePostmanValues(postmanDoc.values as PostmanEnvironmentValue[]);
    return {
      name,
      formatLabel: isGlobals ? 'Postman Globals' : 'Postman Environment',
      sourceScope: isGlobals ? 'globals' : 'environment',
      variables,
      secretCount: variables.filter((v) => v.secret).length
    };
  }

  throw new Error(
    'Unsupported environment format. Expected Postman Environment JSON ("values" array) or TireqX Environment JSON.'
  );
}

/**
 * Normalizes a TireqX environment variable array into strict `EnvironmentVar` items.
 * @param {unknown[]} rawList - Raw variable entries from JSON.
 * @returns {EnvironmentVar[]} Normalized variable rows.
 */
function normalizeVariableEntries(rawList: unknown[]): EnvironmentVar[] {
  const result: EnvironmentVar[] = [];
  rawList.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const key = typeof item.key === 'string' ? item.key : String(item.key ?? '');
    const value =
      typeof item.value === 'string'
        ? item.value
        : item.value === null || item.value === undefined
          ? ''
          : String(item.value);
    if (!key.trim() && !value) return;

    result.push({
      id: makeImportedVarId(idx),
      enabled: item.enabled !== false,
      key,
      value,
      secret: item.secret === true || item.type === 'secret'
    });
  });
  return result;
}

/**
 * Normalizes Postman environment `values` entries into TireqX `EnvironmentVar` items.
 * @param {PostmanEnvironmentValue[]} values - Postman `values` array entries.
 * @returns {EnvironmentVar[]} Normalized variable rows preserving secret flags and enabled states.
 */
function normalizePostmanValues(values: PostmanEnvironmentValue[]): EnvironmentVar[] {
  const result: EnvironmentVar[] = [];
  values.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') return;
    const key = typeof entry.key === 'string' ? entry.key : String(entry.key ?? '');
    const value =
      typeof entry.value === 'string'
        ? entry.value
        : entry.value === null || entry.value === undefined
          ? ''
          : String(entry.value);
    if (!key.trim() && !value) return;

    result.push({
      id: makeImportedVarId(idx),
      enabled: entry.enabled !== false,
      key,
      value,
      secret: typeof entry.type === 'string' && entry.type.toLowerCase() === 'secret'
    });
  });
  return result;
}
