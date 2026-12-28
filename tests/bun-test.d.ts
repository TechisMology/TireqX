declare module 'bun:test' {
  interface AsyncMatchers {
    toBe(expected: unknown): Promise<void>;
    toEqual(expected: unknown): Promise<void>;
    toBeNull(): Promise<void>;
    toContain(expected: unknown): Promise<void>;
    toThrow(expected?: string | RegExp): Promise<void>;
  }

  interface Matchers<T> {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toBeNull(): void;
    toContain(expected: unknown): void;
    toHaveLength(length: number): void;
    toBeGreaterThan(n: number): void;
    toBeLessThan(n: number): void;
    toThrow(expected?: string | RegExp): void;
    not: Matchers<T>;
    resolves: AsyncMatchers;
    rejects: AsyncMatchers;
  }

  export function describe(label: string, fn: () => void): void;
  export function test(label: string, fn: () => void | Promise<void>): void;
  export function expect<T>(actual: T): Matchers<T>;
  export namespace expect {
    function objectContaining(expected: Record<string, unknown>): unknown;
  }
}

declare module 'bun' {
  export interface BunPlugin {
    name: string;
    setup(build: {
      onLoad(
        options: { filter: RegExp },
        callback: (args: { path: string }) => Promise<{ contents: string; loader: string }>
      ): void;
    }): void;
  }

  export function plugin(p: BunPlugin): void;
}

declare namespace Bun {
  class Transpiler {
    constructor(options?: { loader?: string });
    transformSync(code: string): string;
  }

  function file(path: string): {
    text(): Promise<string>;
  };
}
