import type { EnvironmentVar } from '$lib/services/tauri';

export type ScriptHintKind = 'object' | 'method' | 'property' | 'variable' | 'keyword' | 'env';

export interface ScriptHintItem {
  label: string;
  insertText: string;
  /** Caret offset relative to the start of `insertText`. Defaults to `insertText.length`. */
  cursorOffset?: number;
  kind: ScriptHintKind;
  detail: string;
  description: string;
}

export interface ScriptHintContext {
  start: number;
  end: number;
  query: string;
  scopeTitle: string;
  items: ScriptHintItem[];
}

export interface ScriptHintApplyResult {
  nextValue: string;
  nextCursor: number;
}

export type ScriptSyntaxCheckResult = { ok: true } | { ok: false; message: string };

const ENV_METHODS: ScriptHintItem[] = [
  {
    label: 'get',
    insertText: 'get("")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string) => string | undefined',
    description: 'Read a variable from the active environment.'
  },
  {
    label: 'set',
    insertText: 'set("", "")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string, value: unknown) => void',
    description: 'Create or update a variable in the active environment.'
  },
  {
    label: 'unset',
    insertText: 'unset("")',
    cursorOffset: 7,
    kind: 'method',
    detail: '(key: string) => void',
    description: 'Remove a variable from the active environment.'
  },
  {
    label: 'has',
    insertText: 'has("")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string) => boolean',
    description: 'Check if a variable exists in the active environment.'
  },
  {
    label: 'toObject',
    insertText: 'toObject()',
    kind: 'method',
    detail: '() => Record<string, string>',
    description: 'Return all active environment variables as a plain object.'
  }
];

const VARS_METHODS: ScriptHintItem[] = [
  {
    label: 'get',
    insertText: 'get("")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string) => string | undefined',
    description: 'Read a temporary request variable (falls back to active env).'
  },
  {
    label: 'set',
    insertText: 'set("", "")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string, value: unknown) => void',
    description: 'Set a temporary variable for this request only.'
  },
  {
    label: 'unset',
    insertText: 'unset("")',
    cursorOffset: 7,
    kind: 'method',
    detail: '(key: string) => void',
    description: 'Delete a temporary request variable.'
  },
  {
    label: 'toObject',
    insertText: 'toObject()',
    kind: 'method',
    detail: '() => Record<string, string>',
    description: 'Return merged environment and temporary variables.'
  }
];

const REQUEST_MEMBERS: ScriptHintItem[] = [
  {
    label: 'headers',
    insertText: 'headers',
    kind: 'object',
    detail: 'RequestHeaders',
    description: 'Read or mutate outgoing HTTP request headers.'
  },
  {
    label: 'params',
    insertText: 'params',
    kind: 'object',
    detail: 'RequestParams',
    description: 'Read or mutate outgoing URL query parameters.'
  },
  {
    label: 'url',
    insertText: 'url',
    kind: 'property',
    detail: 'string',
    description: 'Base request URL (read/write).'
  },
  {
    label: 'method',
    insertText: 'method',
    kind: 'property',
    detail: 'string',
    description: 'HTTP method of the current request (e.g. "GET", "POST").'
  }
];

const REQUEST_HEADERS_METHODS: ScriptHintItem[] = [
  {
    label: 'upsert',
    insertText: 'upsert({ key: "", value: "" })',
    cursorOffset: 15,
    kind: 'method',
    detail: '({ key, value }) => void',
    description: 'Update an existing header or add it if missing.'
  },
  {
    label: 'add',
    insertText: 'add({ key: "", value: "" })',
    cursorOffset: 12,
    kind: 'method',
    detail: '({ key, value }) => void',
    description: 'Append a new request header.'
  },
  {
    label: 'get',
    insertText: 'get("")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string) => string | undefined',
    description: 'Get an enabled header value (case-insensitive).'
  },
  {
    label: 'has',
    insertText: 'has("")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string) => boolean',
    description: 'Check whether a request header is set.'
  },
  {
    label: 'remove',
    insertText: 'remove("")',
    cursorOffset: 8,
    kind: 'method',
    detail: '(key: string) => void',
    description: 'Remove all matching headers (case-insensitive).'
  }
];

const REQUEST_PARAMS_METHODS: ScriptHintItem[] = [
  {
    label: 'set',
    insertText: 'set("", "")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string, value: unknown) => void',
    description: 'Set or update a query parameter.'
  },
  {
    label: 'get',
    insertText: 'get("")',
    cursorOffset: 5,
    kind: 'method',
    detail: '(key: string) => string | undefined',
    description: 'Read an enabled query parameter value.'
  },
  {
    label: 'remove',
    insertText: 'remove("")',
    cursorOffset: 8,
    kind: 'method',
    detail: '(key: string) => void',
    description: 'Remove a query parameter by key.'
  }
];

const TQ_ROOT_MEMBERS: ScriptHintItem[] = [
  {
    label: 'env',
    insertText: 'env',
    kind: 'object',
    detail: 'EnvironmentAPI',
    description: 'Read or persist variables on the active environment.'
  },
  {
    label: 'vars',
    insertText: 'vars',
    kind: 'object',
    detail: 'VariablesAPI',
    description: 'Set temporary request-scoped variables for {{var}}.'
  },
  {
    label: 'request',
    insertText: 'request',
    kind: 'object',
    detail: 'RequestAPI',
    description: 'Inspect or modify URL, headers, and query params.'
  },
  {
    label: 'environment',
    insertText: 'environment',
    kind: 'object',
    detail: 'EnvironmentAPI (alias)',
    description: 'Postman-compatible alias for tq.env.'
  },
  {
    label: 'variables',
    insertText: 'variables',
    kind: 'object',
    detail: 'VariablesAPI (alias)',
    description: 'Postman-compatible alias for tq.vars.'
  }
];

const MEMBER_CATALOG: Record<string, ScriptHintItem[]> = {
  tq: TQ_ROOT_MEMBERS,
  pm: TQ_ROOT_MEMBERS,
  'tq.env': ENV_METHODS,
  'tq.environment': ENV_METHODS,
  'pm.env': ENV_METHODS,
  'pm.environment': ENV_METHODS,
  'tq.vars': VARS_METHODS,
  'tq.variables': VARS_METHODS,
  'pm.vars': VARS_METHODS,
  'pm.variables': VARS_METHODS,
  'tq.request': REQUEST_MEMBERS,
  'pm.request': REQUEST_MEMBERS,
  'tq.request.headers': REQUEST_HEADERS_METHODS,
  'pm.request.headers': REQUEST_HEADERS_METHODS,
  'tq.request.params': REQUEST_PARAMS_METHODS,
  'pm.request.params': REQUEST_PARAMS_METHODS,
  console: [
    {
      label: 'log',
      insertText: 'log()',
      cursorOffset: 4,
      kind: 'method',
      detail: '(...args: unknown[]) => void',
      description: 'Write a message to Script Output.'
    },
    {
      label: 'warn',
      insertText: 'warn()',
      cursorOffset: 5,
      kind: 'method',
      detail: '(...args: unknown[]) => void',
      description: 'Write a warning line to Script Output.'
    },
    {
      label: 'error',
      insertText: 'error()',
      cursorOffset: 6,
      kind: 'method',
      detail: '(...args: unknown[]) => void',
      description: 'Write an error line to Script Output.'
    }
  ],
  crypto: [
    {
      label: 'randomUUID',
      insertText: 'randomUUID()',
      kind: 'method',
      detail: '() => string',
      description: 'Generate a cryptographically secure v4 UUID.'
    },
    {
      label: 'subtle',
      insertText: 'subtle',
      kind: 'object',
      detail: 'SubtleCrypto',
      description: 'Web Crypto API for hashing (SHA-256) and HMAC signing.'
    },
    {
      label: 'getRandomValues',
      insertText: 'getRandomValues()',
      cursorOffset: 16,
      kind: 'method',
      detail: '(typedArray) => typedArray',
      description: 'Fill a TypedArray with random bytes.'
    }
  ],
  'crypto.subtle': [
    {
      label: 'digest',
      insertText: 'digest("SHA-256", )',
      cursorOffset: 18,
      kind: 'method',
      detail: '(algorithm, data) => Promise<ArrayBuffer>',
      description: 'Compute a cryptographic hash digest.'
    },
    {
      label: 'importKey',
      insertText: 'importKey()',
      cursorOffset: 10,
      kind: 'method',
      detail: '(format, keyData, algo, extractable, usages) => Promise<CryptoKey>',
      description: 'Import a raw key for HMAC or encryption.'
    },
    {
      label: 'sign',
      insertText: 'sign()',
      cursorOffset: 5,
      kind: 'method',
      detail: '(algorithm, key, data) => Promise<ArrayBuffer>',
      description: 'Generate a cryptographic signature.'
    }
  ],
  JSON: [
    {
      label: 'stringify',
      insertText: 'stringify()',
      cursorOffset: 10,
      kind: 'method',
      detail: '(value, replacer?, space?) => string',
      description: 'Serialize a JavaScript value to a JSON string.'
    },
    {
      label: 'parse',
      insertText: 'parse()',
      cursorOffset: 6,
      kind: 'method',
      detail: '(text: string) => unknown',
      description: 'Parse a JSON string into a JavaScript value.'
    }
  ],
  Date: [
    {
      label: 'now',
      insertText: 'now()',
      kind: 'method',
      detail: '() => number',
      description: 'Current UNIX timestamp in milliseconds.'
    },
    {
      label: 'parse',
      insertText: 'parse("")',
      cursorOffset: 7,
      kind: 'method',
      detail: '(dateString: string) => number',
      description: 'Parse a date string to milliseconds.'
    }
  ],
  Math: [
    {
      label: 'floor',
      insertText: 'floor()',
      cursorOffset: 6,
      kind: 'method',
      detail: '(x: number) => number',
      description: 'Round down to the nearest integer.'
    },
    {
      label: 'ceil',
      insertText: 'ceil()',
      cursorOffset: 5,
      kind: 'method',
      detail: '(x: number) => number',
      description: 'Round up to the nearest integer.'
    },
    {
      label: 'round',
      insertText: 'round()',
      cursorOffset: 6,
      kind: 'method',
      detail: '(x: number) => number',
      description: 'Round to the nearest integer.'
    },
    {
      label: 'random',
      insertText: 'random()',
      kind: 'method',
      detail: '() => number',
      description: 'Pseudo-random floating-point number in [0, 1).'
    }
  ],
  Object: [
    {
      label: 'keys',
      insertText: 'keys()',
      cursorOffset: 5,
      kind: 'method',
      detail: '(obj) => string[]',
      description: 'Return an array of own enumerable property names.'
    },
    {
      label: 'values',
      insertText: 'values()',
      cursorOffset: 7,
      kind: 'method',
      detail: '(obj) => unknown[]',
      description: 'Return an array of own enumerable property values.'
    },
    {
      label: 'entries',
      insertText: 'entries()',
      cursorOffset: 8,
      kind: 'method',
      detail: '(obj) => [string, unknown][]',
      description: 'Return an array of [key, value] pairs.'
    }
  ],
  Array: [
    {
      label: 'from',
      insertText: 'from()',
      cursorOffset: 5,
      kind: 'method',
      detail: '(iterable) => unknown[]',
      description: 'Create an array from an iterable or array-like object.'
    },
    {
      label: 'isArray',
      insertText: 'isArray()',
      cursorOffset: 8,
      kind: 'method',
      detail: '(value) => boolean',
      description: 'Check if a value is an Array.'
    }
  ],
  Promise: [
    {
      label: 'all',
      insertText: 'all([])',
      cursorOffset: 5,
      kind: 'method',
      detail: '(promises) => Promise<unknown[]>',
      description: 'Wait for all promises to resolve.'
    },
    {
      label: 'resolve',
      insertText: 'resolve()',
      cursorOffset: 8,
      kind: 'method',
      detail: '(value) => Promise<T>',
      description: 'Return a resolved Promise.'
    }
  ]
};

const GLOBAL_HINTS: ScriptHintItem[] = [
  {
    label: 'tq',
    insertText: 'tq',
    kind: 'object',
    detail: 'TireqX API',
    description: 'Primary TireqX script API (env, vars, request).'
  },
  {
    label: 'pm',
    insertText: 'pm',
    kind: 'object',
    detail: 'Postman Alias',
    description: 'Postman-compatible alias for tq.'
  },
  {
    label: 'console',
    insertText: 'console',
    kind: 'object',
    detail: 'Console',
    description: 'Log messages to Script Output (log, warn, error).'
  },
  {
    label: 'crypto',
    insertText: 'crypto',
    kind: 'object',
    detail: 'Crypto',
    description: 'Generate UUIDs or compute SHA-256 / HMAC signatures.'
  },
  {
    label: 'Date',
    insertText: 'Date',
    kind: 'object',
    detail: 'DateConstructor',
    description: 'Work with dates and UNIX timestamps.'
  },
  {
    label: 'JSON',
    insertText: 'JSON',
    kind: 'object',
    detail: 'JSON',
    description: 'Parse or stringify JSON strings.'
  },
  {
    label: 'Math',
    insertText: 'Math',
    kind: 'object',
    detail: 'Math',
    description: 'Mathematical helpers (floor, round, random).'
  },
  {
    label: 'btoa',
    insertText: 'btoa("")',
    cursorOffset: 6,
    kind: 'method',
    detail: '(data: string) => string',
    description: 'Encode an ASCII string to Base64.'
  },
  {
    label: 'atob',
    insertText: 'atob("")',
    cursorOffset: 6,
    kind: 'method',
    detail: '(encoded: string) => string',
    description: 'Decode a Base64 string.'
  },
  {
    label: 'encodeURIComponent',
    insertText: 'encodeURIComponent()',
    cursorOffset: 19,
    kind: 'method',
    detail: '(uriComponent: string) => string',
    description: 'Percent-encode a URL query component.'
  },
  {
    label: 'TextEncoder',
    insertText: 'TextEncoder',
    kind: 'object',
    detail: 'new TextEncoder()',
    description: 'Encode UTF-8 text into Uint8Array bytes.'
  },
  {
    label: 'String',
    insertText: 'String()',
    cursorOffset: 7,
    kind: 'method',
    detail: '(value: unknown) => string',
    description: 'Convert a value to a string.'
  },
  {
    label: 'Number',
    insertText: 'Number()',
    cursorOffset: 7,
    kind: 'method',
    detail: '(value: unknown) => number',
    description: 'Convert a value to a number.'
  },
  {
    label: 'Object',
    insertText: 'Object',
    kind: 'object',
    detail: 'ObjectConstructor',
    description: 'Object utility methods (keys, values, entries).'
  },
  {
    label: 'Array',
    insertText: 'Array',
    kind: 'object',
    detail: 'ArrayConstructor',
    description: 'Array utility methods (from, isArray).'
  },
  {
    label: 'Promise',
    insertText: 'Promise',
    kind: 'object',
    detail: 'PromiseConstructor',
    description: 'Async Promise helpers.'
  },
  { label: 'const', insertText: 'const ', kind: 'keyword', detail: 'keyword', description: 'Declare a block-scoped constant.' },
  { label: 'let', insertText: 'let ', kind: 'keyword', detail: 'keyword', description: 'Declare a mutable block-scoped variable.' },
  { label: 'await', insertText: 'await ', kind: 'keyword', detail: 'keyword', description: 'Await a Promise (async/await is supported).' },
  { label: 'async', insertText: 'async ', kind: 'keyword', detail: 'keyword', description: 'Define an asynchronous function.' },
  { label: 'function', insertText: 'function ', kind: 'keyword', detail: 'keyword', description: 'Declare a function.' },
  { label: 'if', insertText: 'if () {\n  \n}', cursorOffset: 4, kind: 'keyword', detail: 'keyword', description: 'Conditional branch.' },
  { label: 'try', insertText: 'try {\n  \n} catch (err) {\n  console.error(err);\n}', cursorOffset: 8, kind: 'keyword', detail: 'keyword', description: 'Handle runtime exceptions.' },
  { label: 'return', insertText: 'return ', kind: 'keyword', detail: 'keyword', description: 'Exit script or function early.' }
];

const COMMON_HEADERS = [
  'Authorization',
  'Content-Type',
  'Accept',
  'X-API-Key',
  'X-Request-Id',
  'X-Timestamp',
  'X-Signature',
  'User-Agent',
  'Cache-Control'
];

/**
 * Checks whether the caret on the current line is inside a single-line comment or unclosed string literal.
 * @param {string} lineBeforeCursor - Text on the current line up to the caret.
 * @returns {{ inComment: boolean; inString: boolean }} Lexical context flags at the caret.
 */
function inspectLineLexState(lineBeforeCursor: string): { inComment: boolean; inString: boolean } {
  let quote: string | null = null;
  let escaped = false;

  for (let i = 0; i < lineBeforeCursor.length; i++) {
    const ch = lineBeforeCursor[i];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '/' && lineBeforeCursor[i + 1] === '/') {
      return { inComment: true, inString: false };
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    }
  }

  return { inComment: false, inString: quote !== null };
}

/**
 * Extracts locally declared variable identifiers (`const`, `let`, `var`) from the script text.
 * @param {string} script - Full script text.
 * @returns {ScriptHintItem[]} Variable hint entries for user-defined identifiers.
 */
function extractDeclaredVars(script: string): ScriptHintItem[] {
  const seen = new Set<string>();
  const regex = /\b(?:const|let|var)\s+([a-zA-Z_$][\w$]*)/g;
  const items: ScriptHintItem[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(script)) !== null) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      items.push({
        label: name,
        insertText: name,
        kind: 'variable',
        detail: 'local variable',
        description: `Declared in this script.`
      });
    }
  }

  return items;
}

/**
 * Filters and ranks completion items by case-insensitive prefix and substring match.
 * @param {ScriptHintItem[]} items - Candidate completion items.
 * @param {string} query - Partial token typed by the user.
 * @returns {ScriptHintItem[]} Filtered and ranked suggestions.
 */
function filterAndSortHints(items: ScriptHintItem[], query: string): ScriptHintItem[] {
  const q = query.toLowerCase();
  if (!q) return items;

  return items
    .filter((item) => item.label.toLowerCase().includes(q))
    .sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.label.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.label.localeCompare(b.label);
    });
}

/**
 * Computes JavaScript IntelliSense suggestions at the given cursor position in a Pre-request Script.
 * Supports dot-completion (`tq.*`, `pm.*`, `console.*`, JS globals), environment key completion, header key completion, and top-level identifiers.
 * @param {string} script - Full script editor text.
 * @param {number} cursorPos - Current caret offset within `script`.
 * @param {EnvironmentVar[]} envVars - Variables from the currently active environment.
 * @param {boolean} [explicit=false] - Whether triggered explicitly via `Ctrl+Space`.
 * @returns {ScriptHintContext | null} Completion context and candidate list, or `null` if no hint applies.
 */
export function getScriptHints(
  script: string,
  cursorPos: number,
  envVars: EnvironmentVar[],
  explicit = false
): ScriptHintContext | null {
  const beforeCursor = script.slice(0, cursorPos);
  const lastNewline = beforeCursor.lastIndexOf('\n');
  const lineBeforeCursor = beforeCursor.slice(lastNewline + 1);

  // 1. Environment variable key completion inside tq.env.get("...") / pm.environment.set('...')
  const envKeyMatch = lineBeforeCursor.match(
    /(?:tq|pm)\.(?:env|environment|vars|variables)\.(?:get|set|unset|has)\(\s*(['"])([\w.-]*)$/
  );
  if (envKeyMatch) {
    const query = envKeyMatch[2];
    const enabledEnvItems: ScriptHintItem[] = envVars
      .filter((v) => v.enabled && v.key.trim() !== '')
      .map((v) => ({
        label: v.key.trim(),
        insertText: v.key.trim(),
        kind: 'env',
        detail: v.value || '(empty)',
        description: 'Active environment variable'
      }));
    const items = filterAndSortHints(enabledEnvItems, query);
    if (items.length > 0) {
      return {
        start: cursorPos - query.length,
        end: cursorPos,
        query,
        scopeTitle: 'Environment Keys',
        items
      };
    }
    return null;
  }

  // 2. Common HTTP header key completion inside tq.request.headers.*("...")
  const headerKeyMatch = lineBeforeCursor.match(
    /(?:tq|pm)\.request\.headers\.(?:get|has|remove|add|upsert)\(\s*(?:\{\s*key\s*:\s*)?(['"])([A-Za-z0-9-]*)$/
  );
  if (headerKeyMatch) {
    const query = headerKeyMatch[2];
    const headerItems: ScriptHintItem[] = COMMON_HEADERS.map((name) => ({
      label: name,
      insertText: name,
      kind: 'property',
      detail: 'HTTP Header',
      description: `Standard HTTP header "${name}"`
    }));
    const items = filterAndSortHints(headerItems, query);
    if (items.length > 0) {
      return {
        start: cursorPos - query.length,
        end: cursorPos,
        query,
        scopeTitle: 'Header Names',
        items
      };
    }
    return null;
  }

  // Ignore suggestions inside comments or generic string literals
  const lex = inspectLineLexState(lineBeforeCursor);
  if (lex.inComment || lex.inString) {
    return null;
  }

  // 3. Dot-chain member completion (e.g. tq., tq.env., tq.request.headers., console.)
  const dotMatch = lineBeforeCursor.match(
    /([a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*)\.([a-zA-Z_$][\w$]*)$/
  );
  if (dotMatch) {
    const chain = dotMatch[1];
    const memberQuery = dotMatch[2];
    const catalogItems = MEMBER_CATALOG[chain];
    if (!catalogItems) return null;

    const items = filterAndSortHints(catalogItems, memberQuery);
    if (items.length === 0) return null;

    return {
      start: cursorPos - memberQuery.length,
      end: cursorPos,
      query: memberQuery,
      scopeTitle: chain,
      items
    };
  }

  // 4. Top-level global / keyword / local variable completion
  const identMatch = lineBeforeCursor.match(/(?:^|[^a-zA-Z0-9_$.])([a-zA-Z_$][\w$]*)$/);
  const query = identMatch ? identMatch[1] : '';

  if (!explicit && query.length === 0) {
    return null;
  }

  const localVarItems = extractDeclaredVars(script).filter((v) => v.label !== query);
  const combined = [...GLOBAL_HINTS, ...localVarItems];
  const filtered = filterAndSortHints(combined, query);

  // Hide popup if the user already typed an exact single keyword/object with nothing else matching
  if (!explicit && filtered.length === 1 && filtered[0].label === query) {
    return null;
  }

  if (filtered.length === 0) return null;

  return {
    start: cursorPos - query.length,
    end: cursorPos,
    query,
    scopeTitle: 'JavaScript Hints',
    items: filtered.slice(0, 12)
  };
}

/**
 * Applies a chosen completion item to the script text and computes the next caret position.
 * @param {string} script - Original script text.
 * @param {ScriptHintContext} ctx - Active completion range.
 * @param {ScriptHintItem} item - Selected suggestion item.
 * @returns {ScriptHintApplyResult} Updated script string and target cursor offset.
 */
export function applyScriptHint(
  script: string,
  ctx: ScriptHintContext,
  item: ScriptHintItem
): ScriptHintApplyResult {
  const prefix = script.slice(0, ctx.start);
  const suffix = script.slice(ctx.end);
  const insertOffset = item.cursorOffset ?? item.insertText.length;

  return {
    nextValue: `${prefix}${item.insertText}${suffix}`,
    nextCursor: prefix.length + insertOffset
  };
}

/**
 * Validates JavaScript syntax for a Pre-request Script without executing it.
 * @param {string} script - Raw JavaScript source code.
 * @returns {ScriptSyntaxCheckResult} Validation status with error message when invalid.
 */
export function validateJsSyntax(script: string): ScriptSyntaxCheckResult {
  const trimmed = script.trim();
  if (!trimmed) return { ok: true };

  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      ...args: string[]
    ) => unknown;
    new AsyncFunction('tq', 'pm', 'console', `"use strict";\n${trimmed}`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err)
    };
  }
}
