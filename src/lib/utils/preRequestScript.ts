import type { KeyValueRow } from '$lib/services/tauri';

export type ScriptLogLevel = 'log' | 'warn' | 'error';

export interface ScriptLogEntry {
  level: ScriptLogLevel;
  message: string;
  timestamp: number;
}

export interface PreRequestSnippet {
  id: string;
  label: string;
  code: string;
}

export interface PreRequestInput {
  script: string;
  method: string;
  url: string;
  headers: KeyValueRow[];
  params: KeyValueRow[];
  envVars: Record<string, string>;
}

export interface PreRequestExecutionResult {
  ok: boolean;
  error: string | null;
  url: string;
  headers: KeyValueRow[];
  params: KeyValueRow[];
  envUpdates: Record<string, string>;
  envUnsets: string[];
  localVars: Record<string, string>;
  logs: ScriptLogEntry[];
  durationMs: number;
}

export const PRE_REQUEST_SNIPPETS: ReadonlyArray<PreRequestSnippet> = [
  {
    id: 'set-env',
    label: 'Set Env Variable',
    code: 'tq.env.set("timestamp", String(Date.now()));'
  },
  {
    id: 'set-header',
    label: 'Set Request Header',
    code: 'tq.request.headers.upsert({ key: "X-Request-Id", value: crypto.randomUUID() });'
  },
  {
    id: 'set-param',
    label: 'Set Query Param',
    code: 'tq.request.params.set("ts", String(Math.floor(Date.now() / 1000)));'
  },
  {
    id: 'local-var',
    label: 'Temp Variable',
    code: 'tq.vars.set("nonce", Math.random().toString(36).slice(2, 10));'
  },
  {
    id: 'console-log',
    label: 'Console Log',
    code: 'console.log("Sending", tq.request.method, tq.request.url);'
  }
];

/**
 * Formats arbitrary JavaScript arguments into a single readable console log line.
 * @param {unknown[]} args - Arguments passed to `console.log`, `warn`, or `error`.
 * @returns {string} Formatted text line.
 */
function formatLogArgs(args: unknown[]): string {
  return args
    .map((arg) => {
      if (typeof arg === 'string') return arg;
      if (arg instanceof Error) return arg.message;
      try {
        return JSON.stringify(arg);
      } catch {
        return String(arg);
      }
    })
    .join(' ');
}

/**
 * Generates a unique local row ID for headers or query params added by scripts.
 * @returns {string} Unique row ID string.
 */
function makeScriptRowId(): string {
  return `script-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Executes a user-authored JavaScript Pre-request Script with TireqX's `tq` API and Postman-compatible `pm` alias.
 * Supports `async/await`, environment variable mutations, temporary variables, header/param mutations, and captured console logs.
 * @param {PreRequestInput} input - Script source and current request/environment snapshot.
 * @returns {Promise<PreRequestExecutionResult>} Execution outcome with mutated values, logs, and timing.
 */
export async function executePreRequestScript(
  input: PreRequestInput
): Promise<PreRequestExecutionResult> {
  const started = performance.now();
  const logs: ScriptLogEntry[] = [];
  const envMap: Record<string, string> = { ...input.envVars };
  const envUpdates: Record<string, string> = {};
  const envUnsetsSet = new Set<string>();
  const localVars: Record<string, string> = {};

  let headers: KeyValueRow[] = input.headers.map((h) => ({ ...h }));
  let params: KeyValueRow[] = input.params.map((p) => ({ ...p }));

  const trimmedScript = input.script.trim();
  if (!trimmedScript) {
    return {
      ok: true,
      error: null,
      url: input.url,
      headers,
      params,
      envUpdates,
      envUnsets: [],
      localVars,
      logs,
      durationMs: 0
    };
  }

  const requestProxy = {
    method: input.method,
    url: input.url,
    headers: {
      get(key: string): string | undefined {
        const lower = key.trim().toLowerCase();
        return headers.find((h) => h.enabled && h.key.trim().toLowerCase() === lower)?.value;
      },
      has(key: string): boolean {
        const lower = key.trim().toLowerCase();
        return headers.some((h) => h.enabled && h.key.trim().toLowerCase() === lower);
      },
      add(entry: { key: string; value: string } | string, value?: string): void {
        const k = typeof entry === 'string' ? entry : entry.key;
        const v = typeof entry === 'string' ? String(value ?? '') : String(entry.value ?? '');
        if (!k?.trim()) return;
        headers.push({
          id: makeScriptRowId(),
          enabled: true,
          key: k.trim(),
          value: v,
          description: 'Added by pre-request script'
        });
      },
      upsert(entry: { key: string; value: string } | string, value?: string): void {
        const k = typeof entry === 'string' ? entry : entry.key;
        const v = typeof entry === 'string' ? String(value ?? '') : String(entry.value ?? '');
        if (!k?.trim()) return;
        const lower = k.trim().toLowerCase();
        const existing = headers.find((h) => h.key.trim().toLowerCase() === lower);
        if (existing) {
          existing.enabled = true;
          existing.value = v;
        } else {
          headers.push({
            id: makeScriptRowId(),
            enabled: true,
            key: k.trim(),
            value: v,
            description: 'Set by pre-request script'
          });
        }
      },
      remove(key: string): void {
        const lower = key.trim().toLowerCase();
        headers = headers.filter((h) => h.key.trim().toLowerCase() !== lower);
      }
    },
    params: {
      get(key: string): string | undefined {
        const trimmed = key.trim();
        return params.find((p) => p.enabled && p.key.trim() === trimmed)?.value;
      },
      set(key: string, value: unknown): void {
        const trimmed = key.trim();
        if (!trimmed) return;
        const valStr = String(value ?? '');
        const existing = params.find((p) => p.key.trim() === trimmed);
        if (existing) {
          existing.enabled = true;
          existing.value = valStr;
        } else {
          params.push({
            id: makeScriptRowId(),
            enabled: true,
            key: trimmed,
            value: valStr,
            description: 'Set by pre-request script'
          });
        }
      },
      remove(key: string): void {
        const trimmed = key.trim();
        params = params.filter((p) => p.key.trim() !== trimmed);
      }
    }
  };

  const envApi = {
    get(key: string): string | undefined {
      return envMap[key.trim()];
    },
    has(key: string): boolean {
      return key.trim() in envMap;
    },
    set(key: string, value: unknown): void {
      const k = key.trim();
      if (!k) return;
      const v = String(value ?? '');
      envMap[k] = v;
      envUpdates[k] = v;
      envUnsetsSet.delete(k);
    },
    unset(key: string): void {
      const k = key.trim();
      if (!k) return;
      delete envMap[k];
      delete envUpdates[k];
      envUnsetsSet.add(k);
    },
    toObject(): Record<string, string> {
      return { ...envMap };
    }
  };

  const varsApi = {
    get(key: string): string | undefined {
      const k = key.trim();
      return k in localVars ? localVars[k] : envMap[k];
    },
    set(key: string, value: unknown): void {
      const k = key.trim();
      if (!k) return;
      localVars[k] = String(value ?? '');
    },
    unset(key: string): void {
      delete localVars[key.trim()];
    },
    toObject(): Record<string, string> {
      return { ...envMap, ...localVars };
    }
  };

  const scriptConsole = {
    log: (...args: unknown[]) =>
      logs.push({ level: 'log', message: formatLogArgs(args), timestamp: Date.now() }),
    warn: (...args: unknown[]) =>
      logs.push({ level: 'warn', message: formatLogArgs(args), timestamp: Date.now() }),
    error: (...args: unknown[]) =>
      logs.push({ level: 'error', message: formatLogArgs(args), timestamp: Date.now() })
  };

  const tqApi = {
    env: envApi,
    environment: envApi,
    vars: varsApi,
    variables: varsApi,
    request: requestProxy
  };

  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      ...args: string[]
    ) => (...values: unknown[]) => Promise<void>;

    const runner = new AsyncFunction('tq', 'pm', 'console', `"use strict";\n${trimmedScript}`);
    await runner(tqApi, tqApi, scriptConsole);

    return {
      ok: true,
      error: null,
      url: String(requestProxy.url ?? input.url),
      headers,
      params,
      envUpdates,
      envUnsets: [...envUnsetsSet],
      localVars,
      logs,
      durationMs: Math.round(performance.now() - started)
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logs.push({ level: 'error', message, timestamp: Date.now() });
    return {
      ok: false,
      error: `Pre-request script error: ${message}`,
      url: String(requestProxy.url ?? input.url),
      headers,
      params,
      envUpdates,
      envUnsets: [...envUnsetsSet],
      localVars,
      logs,
      durationMs: Math.round(performance.now() - started)
    };
  }
}
