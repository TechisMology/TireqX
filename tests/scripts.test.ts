import { describe, expect, test } from 'bun:test';
import { executePreRequestScript } from '$lib/utils/preRequestScript';
import { executeTestScript } from '$lib/utils/testScript';
import { applyScriptHint, getScriptHints, validateJsSyntax } from '$lib/utils/scriptHints';
import type { EnvironmentVar, HttpResponsePayload } from '$lib/services/tauri';

describe('pre-request script runtime (tq & pm)', () => {
  test('mutates env, local vars, headers, params, and captures console logs', async () => {
    const res = await executePreRequestScript({
      script: `
        tq.env.set("token", "abc");
        pm.variables.set("nonce", "42");
        tq.request.headers.upsert({ key: "X-Custom", value: "yes" });
        tq.request.params.set("v", "2");
        console.log("ready", tq.env.get("token"), pm.variables.get("nonce"));
      `,
      method: 'GET',
      url: 'https://api.example.com/items',
      headers: [],
      params: [],
      envVars: { existing: '1' }
    });

    expect(res.ok).toBe(true);
    expect(res.envUpdates).toEqual({ token: 'abc' });
    expect(res.localVars).toEqual({ nonce: '42' });
    expect(res.headers.find((h) => h.key === 'X-Custom')?.value).toBe('yes');
    expect(res.params.find((p) => p.key === 'v')?.value).toBe('2');
    expect(res.logs[0]?.message).toBe('ready abc 42');
  });

  test('returns structured error when script throws', async () => {
    const res = await executePreRequestScript({
      script: 'throw new Error("boom");',
      method: 'GET',
      url: 'https://api.example.com',
      headers: [],
      params: [],
      envVars: {}
    });

    expect(res.ok).toBe(false);
    expect(res.error).toContain('boom');
  });
});

describe('post-response test script runtime (tq.test & tq.expect)', () => {
  const sampleResponse: HttpResponsePayload = {
    status: 200,
    statusText: 'OK',
    headers: [{ key: 'Content-Type', value: 'application/json; charset=utf-8' }],
    body: JSON.stringify({ id: 7, name: 'TireqX', tags: ['api', 'rust'] }),
    durationMs: 120,
    sizeBytes: 64
  };

  test('executes sync & async assertions, records pass/fail, and updates env', async () => {
    const outcome = await executeTestScript({
      script: `
        tq.test("Status is 200 and JSON valid", () => {
          tq.response.to.have.status(200);
          tq.response.to.be.ok;
          tq.response.to.have.header("content-type");
          const data = tq.response.json();
          tq.expect(data).to.have.property("id", 7);
          tq.expect(data.tags).to.be.an("array").and.to.include("rust");
          tq.expect(data.tags).to.deep.equal(["api", "rust"]);
          tq.env.set("lastId", data.id);
        });

        pm.test("Async check under 500ms", async () => {
          await Promise.resolve();
          pm.expect(pm.response.responseTime).to.be.below(500);
        });

        tq.test("Intentional failure", () => {
          tq.expect(tq.response.code).to.equal(201);
        });
      `,
      response: sampleResponse,
      request: { method: 'GET', url: 'https://api.example.com/item/7', headers: [], params: [] },
      envVars: {}
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.results).toHaveLength(3);
    expect(outcome.results[0].passed).toBe(true);
    expect(outcome.results[1].passed).toBe(true);
    expect(outcome.results[2].passed).toBe(false);
    expect(outcome.results[2].error).toContain('201');
    expect(outcome.envUpdates).toEqual({ lastId: '7' });
  });
});

describe('script IntelliSense hints & syntax checker', () => {
  const envVars: EnvironmentVar[] = [
    { id: '1', enabled: true, key: 'api_key', value: 'secret' }
  ];

  test('provides test-mode tq.response and tq.expect chain hints', () => {
    const respHints = getScriptHints('tq.response.', 12, envVars, false, 'test');
    expect(respHints?.items.some((i) => i.label === 'json')).toBe(true);
    expect(respHints?.items.some((i) => i.label === 'code')).toBe(true);

    const expectHints = getScriptHints('tq.expect(tq.response.code).to.', 31, envVars, false, 'test');
    expect(expectHints?.items.some((i) => i.label === 'equal')).toBe(true);
    expect(expectHints?.items.some((i) => i.label === 'below')).toBe(true);
  });

  test('completes active environment keys inside tq.env.get("...")', () => {
    const src = 'tq.env.get("api';
    const ctx = getScriptHints(src, src.length, envVars, false, 'pre-request');
    expect(ctx?.items[0]?.label).toBe('api_key');

    const applied = applyScriptHint(src, ctx!, ctx!.items[0]);
    expect(applied.nextValue).toBe('tq.env.get("api_key');
  });

  test('validateJsSyntax accepts valid async JS and rejects syntax errors', () => {
    expect(validateJsSyntax('const x = await Promise.resolve(1);').ok).toBe(true);
    expect(validateJsSyntax('const x = ;').ok).toBe(false);
  });
});
