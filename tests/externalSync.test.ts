import { describe, expect, test } from 'bun:test';
import { createExternalChangeCheck } from '$lib/utils/externalSync';

describe('createExternalChangeCheck', () => {
  test('refreshes once per version change and not on the first check', async () => {
    let version = 5;
    let refreshes = 0;
    const check = createExternalChangeCheck({
      getVersion: async () => version,
      refresh: async () => {
        refreshes++;
        return true;
      }
    });

    await check();
    await check();
    expect(refreshes).toBe(0);
    version = 6;
    await check();
    await check();
    expect(refreshes).toBe(1);
  });

  test('retries postponed and failed refreshes without rejecting', async () => {
    const originalWarn = console.warn;
    let warnings = 0;
    console.warn = () => {
      warnings++;
    };
    let version = 1;
    const outcomes: Array<() => boolean> = [
      () => false,
      () => {
        throw new Error('locked');
      },
      () => true
    ];
    let refreshes = 0;
    const check = createExternalChangeCheck({
      getVersion: async () => version,
      refresh: async () => outcomes[refreshes++]()
    });

    await check();
    version = 2;
    for (let i = 0; i < 5; i++) await check();
    console.warn = originalWarn;
    expect(refreshes).toBe(3);
    expect(warnings).toBe(1);
  });

  test('ignores overlapping checks', async () => {
    let calls = 0;
    let release: (value: number) => void = () => {};
    const check = createExternalChangeCheck({
      getVersion: () => {
        calls++;
        return new Promise((resolve) => (release = resolve));
      },
      refresh: async () => true
    });

    const first = check();
    await check();
    expect(calls).toBe(1);
    release(1);
    await first;
  });
});
