import type { HttpResponsePayload, KeyValueRow } from '$lib/services/tauri';
import type { ScriptLogEntry } from '$lib/utils/preRequestScript';

export interface TestAssertionResult {
  name: string;
  passed: boolean;
  error: string | null;
  durationMs: number;
}

export interface TestSnippet {
  id: string;
  label: string;
  code: string;
}

export interface TestScriptInput {
  script: string;
  response: HttpResponsePayload;
  request: {
    method: string;
    url: string;
    headers: KeyValueRow[];
    params: KeyValueRow[];
  };
  envVars: Record<string, string>;
}

export interface TestScriptExecutionResult {
  ok: boolean;
  error: string | null;
  results: TestAssertionResult[];
  envUpdates: Record<string, string>;
  envUnsets: string[];
  localVars: Record<string, string>;
  logs: ScriptLogEntry[];
  durationMs: number;
}

export const TEST_SNIPPETS: ReadonlyArray<TestSnippet> = [
  {
    id: 'status-200',
    label: 'Status code is 200',
    code: 'tq.test("Status code is 200", () => {\n  tq.response.to.have.status(200);\n});'
  },
  {
    id: 'response-time',
    label: 'Response time < 500ms',
    code: 'tq.test("Response time is under 500ms", () => {\n  tq.expect(tq.response.responseTime).to.be.below(500);\n});'
  },
  {
    id: 'json-property',
    label: 'JSON property check',
    code: 'tq.test("JSON has expected property", () => {\n  const data = tq.response.json();\n  tq.expect(data).to.have.property("id");\n});'
  },
  {
    id: 'save-token-env',
    label: 'Save JSON field to Env',
    code: 'const data = tq.response.json();\nif (data?.token) {\n  tq.env.set("token", data.token);\n}'
  },
  {
    id: 'content-type',
    label: 'Content-Type is JSON',
    code: 'tq.test("Content-Type is JSON", () => {\n  tq.response.to.have.header("content-type");\n  tq.expect(tq.response.headers.get("content-type")).to.include("application/json");\n});'
  },
  {
    id: 'body-contains',
    label: 'Body contains string',
    code: 'tq.test("Body contains expected text", () => {\n  tq.expect(tq.response.text()).to.include("ok");\n});'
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
 * Formats a JavaScript value into a concise printable representation for assertion error messages.
 * @param {unknown} value - Value to stringify for assertion diagnostics.
 * @returns {string} Human-readable representation.
 */
function formatAssertionValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  try {
    const serialized = JSON.stringify(value);
    if (serialized && serialized.length > 120) {
      return `${serialized.slice(0, 117)}...`;
    }
    return serialized ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * Performs a recursive deep-equality comparison between two JavaScript values.
 * @param {unknown} a - First value to compare.
 * @param {unknown} b - Second value to compare.
 * @returns {boolean} True when both values are structurally equal.
 */
function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, idx) => deepEqual(item, b[idx]));
  }

  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;

  return keysA.every(
    (key) => Object.prototype.hasOwnProperty.call(objB, key) && deepEqual(objA[key], objB[key])
  );
}

/**
 * Resolves a Chai-compatible runtime type name for a value.
 * @param {unknown} value - Runtime value to inspect.
 * @returns {string} Lowercase type descriptor (e.g. `'array'`, `'null'`, `'object'`, `'string'`).
 */
function getRuntimeType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/**
 * Creates a Chai-compatible chainable assertion builder for `tq.expect(actual)` and `pm.expect(actual)`.
 * @param {unknown} actual - Actual value under test.
 * @returns {Record<string, unknown>} Chainable assertion object supporting `.to`, `.be`, `.have`, `.not`, `.deep`, and assertion methods.
 */
function createExpect(actual: unknown): Record<string, unknown> {
  let negated = false;
  let isDeep = false;

  /**
   * Evaluates an assertion condition with optional `.not` inversion and throws a descriptive `Error` on failure.
   * @param {boolean} condition - Raw truthiness of the positive assertion.
   * @param {string} positiveMsg - Error message when expecting the condition to be true.
   * @param {string} negativeMsg - Error message when expecting the condition to be false (`.not`).
   * @returns {void}
   */
  function assert(condition: boolean, positiveMsg: string, negativeMsg: string): void {
    const passed = negated ? !condition : condition;
    if (!passed) {
      throw new Error(negated ? negativeMsg : positiveMsg);
    }
  }

  const chain: Record<string, unknown> = {
    equal(expected: unknown) {
      const ok = isDeep ? deepEqual(actual, expected) : Object.is(actual, expected);
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to equal ${formatAssertionValue(expected)}`,
        `expected ${formatAssertionValue(actual)} not to equal ${formatAssertionValue(expected)}`
      );
      return chain;
    },
    eql(expected: unknown) {
      assert(
        deepEqual(actual, expected),
        `expected ${formatAssertionValue(actual)} to deeply equal ${formatAssertionValue(expected)}`,
        `expected ${formatAssertionValue(actual)} not to deeply equal ${formatAssertionValue(expected)}`
      );
      return chain;
    },
    include(expected: unknown) {
      let ok = false;
      if (typeof actual === 'string') {
        ok = actual.includes(String(expected));
      } else if (Array.isArray(actual)) {
        ok = actual.some((item) => (isDeep ? deepEqual(item, expected) : Object.is(item, expected)));
      } else if (actual && typeof actual === 'object' && expected && typeof expected === 'object') {
        const target = actual as Record<string, unknown>;
        const subset = expected as Record<string, unknown>;
        ok = Object.keys(subset).every(
          (k) => k in target && deepEqual(target[k], subset[k])
        );
      } else if (actual && typeof actual === 'object' && typeof expected === 'string') {
        ok = expected in (actual as Record<string, unknown>);
      }
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to include ${formatAssertionValue(expected)}`,
        `expected ${formatAssertionValue(actual)} not to include ${formatAssertionValue(expected)}`
      );
      return chain;
    },
    above(n: number) {
      const ok = typeof actual === 'number' && actual > n;
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to be above ${n}`,
        `expected ${formatAssertionValue(actual)} not to be above ${n}`
      );
      return chain;
    },
    below(n: number) {
      const ok = typeof actual === 'number' && actual < n;
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to be below ${n}`,
        `expected ${formatAssertionValue(actual)} not to be below ${n}`
      );
      return chain;
    },
    least(n: number) {
      const ok = typeof actual === 'number' && actual >= n;
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to be at least ${n}`,
        `expected ${formatAssertionValue(actual)} not to be at least ${n}`
      );
      return chain;
    },
    most(n: number) {
      const ok = typeof actual === 'number' && actual <= n;
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to be at most ${n}`,
        `expected ${formatAssertionValue(actual)} not to be at most ${n}`
      );
      return chain;
    },
    within(start: number, finish: number) {
      const ok = typeof actual === 'number' && actual >= start && actual <= finish;
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to be within ${start}..${finish}`,
        `expected ${formatAssertionValue(actual)} not to be within ${start}..${finish}`
      );
      return chain;
    },
    property(name: string, expectedValue?: unknown) {
      const hasValueArg = arguments.length >= 2;
      const isObj = actual !== null && (typeof actual === 'object' || typeof actual === 'function');
      const hasProp = isObj && name in (actual as Record<string, unknown>);

      if (!hasValueArg) {
        assert(
          hasProp,
          `expected ${formatAssertionValue(actual)} to have property ${JSON.stringify(name)}`,
          `expected ${formatAssertionValue(actual)} not to have property ${JSON.stringify(name)}`
        );
        return chain;
      }

      const propVal = hasProp ? (actual as Record<string, unknown>)[name] : undefined;
      const matches = hasProp && (isDeep ? deepEqual(propVal, expectedValue) : Object.is(propVal, expectedValue));
      assert(
        matches,
        `expected property ${JSON.stringify(name)} (${formatAssertionValue(propVal)}) to equal ${formatAssertionValue(expectedValue)}`,
        `expected property ${JSON.stringify(name)} not to equal ${formatAssertionValue(expectedValue)}`
      );
      return chain;
    },
    lengthOf(expectedLen: number) {
      let actualLen: number | null = null;
      if (typeof actual === 'string' || Array.isArray(actual)) {
        actualLen = actual.length;
      } else if (actual instanceof Set || actual instanceof Map) {
        actualLen = actual.size;
      } else if (actual && typeof actual === 'object' && 'length' in actual) {
        const len = (actual as { length?: unknown }).length;
        if (typeof len === 'number') actualLen = len;
      }
      assert(
        actualLen === expectedLen,
        `expected length ${actualLen ?? 'unknown'} to equal ${expectedLen}`,
        `expected length ${actualLen ?? 'unknown'} not to equal ${expectedLen}`
      );
      return chain;
    },
    a(typeName: string) {
      const actualType = getRuntimeType(actual);
      const expectedType = typeName.trim().toLowerCase();
      assert(
        actualType === expectedType,
        `expected ${formatAssertionValue(actual)} to be a ${expectedType}, but got ${actualType}`,
        `expected ${formatAssertionValue(actual)} not to be a ${expectedType}`
      );
      return chain;
    },
    match(pattern: RegExp) {
      const ok = typeof actual === 'string' && pattern.test(actual);
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to match ${pattern}`,
        `expected ${formatAssertionValue(actual)} not to match ${pattern}`
      );
      return chain;
    },
    oneOf(list: unknown[]) {
      const ok = Array.isArray(list) && list.some((item) => Object.is(item, actual));
      assert(
        ok,
        `expected ${formatAssertionValue(actual)} to be one of ${formatAssertionValue(list)}`,
        `expected ${formatAssertionValue(actual)} not to be one of ${formatAssertionValue(list)}`
      );
      return chain;
    }
  };

  // Standard Chai method aliases
  chain.equals = chain.equal;
  chain.eq = chain.equal;
  chain.includes = chain.include;
  chain.contain = chain.include;
  chain.contains = chain.include;
  chain.gt = chain.above;
  chain.lt = chain.below;
  chain.gte = chain.least;
  chain.lte = chain.most;
  chain.an = chain.a;

  // Chainable language getters
  const passthroughGetters = [
    'to',
    'be',
    'been',
    'is',
    'that',
    'which',
    'and',
    'has',
    'have',
    'with',
    'at',
    'of',
    'same',
    'but',
    'does',
    'still'
  ];
  for (const getter of passthroughGetters) {
    Object.defineProperty(chain, getter, {
      get() {
        return chain;
      }
    });
  }

  Object.defineProperty(chain, 'not', {
    get() {
      negated = !negated;
      return chain;
    }
  });

  Object.defineProperty(chain, 'deep', {
    get() {
      isDeep = true;
      return chain;
    }
  });

  Object.defineProperty(chain, 'ok', {
    get() {
      assert(
        Boolean(actual),
        `expected ${formatAssertionValue(actual)} to be truthy`,
        `expected ${formatAssertionValue(actual)} to be falsy`
      );
      return chain;
    }
  });

  Object.defineProperty(chain, 'true', {
    get() {
      assert(
        actual === true,
        `expected ${formatAssertionValue(actual)} to be true`,
        `expected ${formatAssertionValue(actual)} not to be true`
      );
      return chain;
    }
  });

  Object.defineProperty(chain, 'false', {
    get() {
      assert(
        actual === false,
        `expected ${formatAssertionValue(actual)} to be false`,
        `expected ${formatAssertionValue(actual)} not to be false`
      );
      return chain;
    }
  });

  Object.defineProperty(chain, 'null', {
    get() {
      assert(
        actual === null,
        `expected ${formatAssertionValue(actual)} to be null`,
        `expected ${formatAssertionValue(actual)} not to be null`
      );
      return chain;
    }
  });

  Object.defineProperty(chain, 'undefined', {
    get() {
      assert(
        actual === undefined,
        `expected ${formatAssertionValue(actual)} to be undefined`,
        `expected ${formatAssertionValue(actual)} not to be undefined`
      );
      return chain;
    }
  });

  Object.defineProperty(chain, 'exist', {
    get() {
      assert(
        actual !== null && actual !== undefined,
        `expected ${formatAssertionValue(actual)} to exist`,
        `expected ${formatAssertionValue(actual)} not to exist`
      );
      return chain;
    }
  });

  Object.defineProperty(chain, 'empty', {
    get() {
      let isEmpty = false;
      if (typeof actual === 'string' || Array.isArray(actual)) {
        isEmpty = actual.length === 0;
      } else if (actual instanceof Set || actual instanceof Map) {
        isEmpty = actual.size === 0;
      } else if (actual && typeof actual === 'object') {
        isEmpty = Object.keys(actual as Record<string, unknown>).length === 0;
      }
      assert(
        isEmpty,
        `expected ${formatAssertionValue(actual)} to be empty`,
        `expected ${formatAssertionValue(actual)} not to be empty`
      );
      return chain;
    }
  });

  return chain;
}

/**
 * Executes a user-authored post-response JavaScript Test Script using TireqX's `tq` API and Postman-compatible `pm` alias.
 * Captures `tq.test()` assertion results, environment mutations, and console logs.
 * @param {TestScriptInput} input - Test script source, HTTP response snapshot, request metadata, and environment variables.
 * @returns {Promise<TestScriptExecutionResult>} Test assertion outcomes, env mutations, logs, and execution timing.
 */
export async function executeTestScript(
  input: TestScriptInput
): Promise<TestScriptExecutionResult> {
  const started = performance.now();
  const logs: ScriptLogEntry[] = [];
  const results: TestAssertionResult[] = [];
  const pendingAsyncTests: Promise<void>[] = [];

  const envMap: Record<string, string> = { ...input.envVars };
  const envUpdates: Record<string, string> = {};
  const envUnsetsSet = new Set<string>();
  const localVars: Record<string, string> = {};

  const trimmedScript = input.script.trim();
  if (!trimmedScript) {
    return {
      ok: true,
      error: null,
      results,
      envUpdates,
      envUnsets: [],
      localVars,
      logs,
      durationMs: 0
    };
  }

  let parsedJsonCache: { parsed: boolean; value: unknown } = { parsed: false, value: undefined };

  /**
   * Parses and caches the HTTP response body as JSON.
   * @returns {unknown} Parsed JSON value.
   */
  function getResponseJson(): unknown {
    if (!parsedJsonCache.parsed) {
      parsedJsonCache = {
        parsed: true,
        value: JSON.parse(input.response.body)
      };
    }
    return parsedJsonCache.value;
  }

  const responseHeadersApi = {
    get(key: string): string | undefined {
      const lower = key.trim().toLowerCase();
      return input.response.headers.find((h) => h.key.trim().toLowerCase() === lower)?.value;
    },
    has(key: string): boolean {
      const lower = key.trim().toLowerCase();
      return input.response.headers.some((h) => h.key.trim().toLowerCase() === lower);
    },
    all(): Array<{ key: string; value: string }> {
      return input.response.headers.map((h) => ({ key: h.key, value: h.value }));
    },
    toObject(): Record<string, string> {
      const out: Record<string, string> = {};
      for (const h of input.response.headers) {
        out[h.key] = h.value;
      }
      return out;
    }
  };

  const responseToBe = {};
  Object.defineProperty(responseToBe, 'ok', {
    get() {
      if (input.response.status < 200 || input.response.status >= 300) {
        throw new Error(
          `expected response status to be 2xx (OK), but got ${input.response.status} ${input.response.statusText}`
        );
      }
      return responseToBe;
    }
  });
  Object.defineProperty(responseToBe, 'success', {
    get() {
      if (input.response.status < 200 || input.response.status >= 300) {
        throw new Error(
          `expected response status to be 2xx, but got ${input.response.status}`
        );
      }
      return responseToBe;
    }
  });
  Object.defineProperty(responseToBe, 'error', {
    get() {
      if (input.response.status < 400) {
        throw new Error(
          `expected response status to be 4xx/5xx error, but got ${input.response.status}`
        );
      }
      return responseToBe;
    }
  });

  const responseApi = {
    code: input.response.status,
    statusCode: input.response.status,
    status: input.response.statusText,
    statusText: input.response.statusText,
    responseTime: input.response.durationMs,
    durationMs: input.response.durationMs,
    sizeBytes: input.response.sizeBytes,
    responseSize: input.response.sizeBytes,
    headers: responseHeadersApi,
    text(): string {
      return input.response.body;
    },
    json(): unknown {
      return getResponseJson();
    },
    to: {
      be: responseToBe,
      have: {
        status(expected: number | string): void {
          if (typeof expected === 'number') {
            if (input.response.status !== expected) {
              throw new Error(
                `expected response to have status code ${expected}, but got ${input.response.status}`
              );
            }
          } else {
            const actualText = input.response.statusText.toLowerCase();
            if (actualText !== String(expected).toLowerCase()) {
              throw new Error(
                `expected response to have status "${expected}", but got "${input.response.statusText}"`
              );
            }
          }
        },
        header(name: string, expectedValue?: string): void {
          const val = responseHeadersApi.get(name);
          if (val === undefined) {
            throw new Error(`expected response to have header "${name}"`);
          }
          if (expectedValue !== undefined && val !== expectedValue) {
            throw new Error(
              `expected header "${name}" to equal "${expectedValue}", but got "${val}"`
            );
          }
        },
        jsonBody(expectedKey?: string): void {
          let parsed: unknown;
          try {
            parsed = getResponseJson();
          } catch {
            throw new Error('expected response body to be valid JSON');
          }
          if (expectedKey !== undefined) {
            if (
              !parsed ||
              typeof parsed !== 'object' ||
              !(expectedKey in (parsed as Record<string, unknown>))
            ) {
              throw new Error(`expected JSON response body to have key "${expectedKey}"`);
            }
          }
        }
      }
    }
  };

  const requestApi = {
    method: input.request.method,
    url: input.request.url,
    headers: {
      get(key: string): string | undefined {
        const lower = key.trim().toLowerCase();
        return input.request.headers.find(
          (h) => h.enabled && h.key.trim().toLowerCase() === lower
        )?.value;
      },
      has(key: string): boolean {
        const lower = key.trim().toLowerCase();
        return input.request.headers.some(
          (h) => h.enabled && h.key.trim().toLowerCase() === lower
        );
      }
    },
    params: {
      get(key: string): string | undefined {
        const trimmed = key.trim();
        return input.request.params.find((p) => p.enabled && p.key.trim() === trimmed)?.value;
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

  /**
   * Registers and executes a named test assertion block (`tq.test(name, fn)` / `pm.test(name, fn)`).
   * @param {string} name - Human-readable test assertion label.
   * @param {() => void | Promise<void>} fn - Synchronous or asynchronous assertion callback.
   * @returns {void}
   */
  function runTestBlock(name: string, fn: () => unknown): void {
    const label = String(name || 'Unnamed test');
    const entry: TestAssertionResult = {
      name: label,
      passed: false,
      error: null,
      durationMs: 0
    };
    results.push(entry);

    const testStart = performance.now();
    try {
      const ret = fn();
      if (ret && typeof (ret as Promise<unknown>).then === 'function') {
        const p = (ret as Promise<unknown>)
          .then(() => {
            entry.passed = true;
            entry.durationMs = Math.round(performance.now() - testStart);
          })
          .catch((err) => {
            entry.passed = false;
            entry.error = err instanceof Error ? err.message : String(err);
            entry.durationMs = Math.round(performance.now() - testStart);
          });
        pendingAsyncTests.push(p);
      } else {
        entry.passed = true;
        entry.durationMs = Math.round(performance.now() - testStart);
      }
    } catch (err) {
      entry.passed = false;
      entry.error = err instanceof Error ? err.message : String(err);
      entry.durationMs = Math.round(performance.now() - testStart);
    }
  }

  const scriptConsole = {
    log: (...args: unknown[]) =>
      logs.push({ level: 'log', message: formatLogArgs(args), timestamp: Date.now() }),
    warn: (...args: unknown[]) =>
      logs.push({ level: 'warn', message: formatLogArgs(args), timestamp: Date.now() }),
    error: (...args: unknown[]) =>
      logs.push({ level: 'error', message: formatLogArgs(args), timestamp: Date.now() })
  };

  const tqApi = {
    test: runTestBlock,
    expect: createExpect,
    response: responseApi,
    request: requestApi,
    env: envApi,
    environment: envApi,
    vars: varsApi,
    variables: varsApi
  };

  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
      ...args: string[]
    ) => (...values: unknown[]) => Promise<void>;

    const runner = new AsyncFunction('tq', 'pm', 'console', `"use strict";\n${trimmedScript}`);
    await runner(tqApi, tqApi, scriptConsole);

    if (pendingAsyncTests.length > 0) {
      await Promise.all(pendingAsyncTests);
    }

    return {
      ok: true,
      error: null,
      results,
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
      error: `Test script error: ${message}`,
      results,
      envUpdates,
      envUnsets: [...envUnsetsSet],
      localVars,
      logs,
      durationMs: Math.round(performance.now() - started)
    };
  }
}
