declare module 'bun:test' {
  interface Matchers<T> {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toBeNull(): void;
    toContain(expected: unknown): void;
    toHaveLength(length: number): void;
    toBeGreaterThan(n: number): void;
    toBeLessThan(n: number): void;
    not: Matchers<T>;
  }

  export function describe(label: string, fn: () => void): void;
  export function test(label: string, fn: () => void | Promise<void>): void;
  export function expect<T>(actual: T): Matchers<T>;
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
