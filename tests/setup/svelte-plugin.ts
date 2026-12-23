import { plugin } from 'bun';
import { compile, preprocess } from 'svelte/compiler';

const tsTranspiler = new Bun.Transpiler({ loader: 'ts' });

/**
 * Strips TypeScript syntax from `<script lang="ts">` blocks inside `.svelte` files for Bun test compilation.
 * @param {{ content: string; attributes: Record<string, string | boolean> }} input - Preprocessor script block input.
 * @returns {{ code: string } | undefined} Transpiled JavaScript code when `lang="ts"`, otherwise `undefined`.
 */
function stripSvelteTsScript({
  content,
  attributes
}: {
  content: string;
  attributes: Record<string, string | boolean>;
}): { code: string } | undefined {
  if (attributes.lang !== 'ts') return undefined;
  return {
    code: tsTranspiler.transformSync(content)
  };
}

plugin({
  name: 'tireqx-svelte-test-loader',
  setup(build) {
    build.onLoad({ filter: /\.svelte$/ }, async (args) => {
      const source = await Bun.file(args.path).text();
      const preprocessed = await preprocess(
        source,
        [{ script: stripSvelteTsScript }],
        { filename: args.path }
      );
      const compiled = compile(preprocessed.code, {
        filename: args.path,
        generate: 'server'
      });

      return {
        contents: compiled.js.code,
        loader: 'js'
      };
    });
  }
});
