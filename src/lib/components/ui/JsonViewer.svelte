<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import { flattenJsonLines, type JsonLine, type JsonValueType } from '$lib/utils/json';

  export let value: unknown;
  export let wrapLines: boolean = false;
  export let fontSize: number = 13;
  export let collapsedPaths: Set<string> = new Set();

  interface VisibleJsonLine extends JsonLine {
    isCollapsed: boolean;
  }

  const valueClassMap: Record<JsonValueType, string> = {
    string: 'json-string',
    number: 'json-number',
    boolean: 'json-boolean',
    null: 'json-null'
  };

  $: allLines = flattenJsonLines(value);
  $: visibleLines = buildVisibleLines(allLines, collapsedPaths);

  /**
   * Filters flattened JSON lines by skipping descendants of collapsed object/array paths.
   * @param {JsonLine[]} lines - Complete flattened JSON line array.
   * @param {Set<string>} collapsed - Set of currently collapsed JSON paths.
   * @returns {VisibleJsonLine[]} Lines visible in the current fold state.
   */
  function buildVisibleLines(lines: JsonLine[], collapsed: Set<string>): VisibleJsonLine[] {
    const out: VisibleJsonLine[] = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.kind === 'open' && collapsed.has(line.path) && line.closeIndex !== undefined) {
        out.push({ ...line, isCollapsed: true });
        i = line.closeIndex;
      } else {
        out.push({ ...line, isCollapsed: false });
      }
    }
    return out;
  }

  /**
   * Toggles the collapsed state of a JSON object or array path.
   * @param {string} path - Target JSON container path.
   * @returns {void}
   */
  function togglePath(path: string): void {
    const next = new Set(collapsedPaths);
    if (next.has(path)) {
      next.delete(path);
    } else {
      next.add(path);
    }
    collapsedPaths = next;
  }

  /**
   * Expands all collapsed JSON objects and arrays in the viewer.
   * @returns {void}
   */
  export function expandAll(): void {
    collapsedPaths = new Set();
  }

  /**
   * Collapses all nested JSON objects and arrays while keeping the root container visible.
   * @returns {void}
   */
  export function collapseAll(): void {
    const nested = allLines
      .filter((l) => l.kind === 'open' && l.depth >= 1)
      .map((l) => l.path);
    if (nested.length > 0) {
      collapsedPaths = new Set(nested);
    } else {
      const root = allLines.find((l) => l.kind === 'open');
      collapsedPaths = root ? new Set([root.path]) : new Set();
    }
  }
</script>

<div class="json-viewer" style="font-size: {fontSize}px;">
  {#each visibleLines as line (line.lineNumber)}
    <div class="json-line">
      <div class="json-gutter">
        <span>{line.lineNumber}</span>
        {#if line.kind === 'open'}
          <button
            type="button"
            on:click={() => togglePath(line.path)}
            class="json-fold-btn"
            aria-label={line.isCollapsed ? 'Expand block' : 'Collapse block'}
            title={line.isCollapsed ? 'Expand' : 'Collapse'}
          >
            <Icon name={line.isCollapsed ? 'chevron-right' : 'chevron-down'} size={12} />
          </button>
        {:else}
          <span class="w-4 shrink-0"></span>
        {/if}
      </div>

      <div
        class="flex-1 min-w-0 {wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'}"
        style="padding-left: {line.depth * 16}px;"
      >
        {#if line.keyName !== undefined}
          <span class="json-key">{JSON.stringify(line.keyName)}</span><span class="json-bracket">: </span>
        {/if}

        {#if line.kind === 'open'}
          <span class="json-bracket">{line.openBracket}</span>{#if line.isCollapsed}<button
              type="button"
              on:click={() => togglePath(line.path)}
              class="json-summary"
              title="Click to expand"
            >...{line.closeBracket}{line.hasComma ? ',' : ''} // {line.summary}</button>{/if}
        {:else if line.kind === 'empty'}
          <span class="json-bracket">{line.openBracket}{line.closeBracket}{line.hasComma ? ',' : ''}</span>
        {:else if line.kind === 'close'}
          <span class="json-bracket">{line.closeBracket}{line.hasComma ? ',' : ''}</span>
        {:else if line.valueType}
          <span class={valueClassMap[line.valueType]}>{line.primitiveText}</span>{#if line.hasComma}<span class="json-bracket">,</span>{/if}
        {/if}
      </div>
    </div>
  {/each}
</div>
