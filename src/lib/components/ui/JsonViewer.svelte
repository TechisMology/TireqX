<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import { flattenJsonLines, type JsonLine, type JsonValueType } from '$lib/utils/json';
  import { splitLineSegments, type SearchMatch } from '$lib/utils/responseSearch';

  export let value: unknown;
  export let lines: JsonLine[] | null = null;
  export let wrapLines: boolean = false;
  export let fontSize: number = 13;
  export let collapsedPaths: Set<string> = new Set();
  export let matchesByLine: Map<number, SearchMatch[]> = new Map();
  export let activeMatchIndex: number = -1;

  interface VisibleJsonLine extends JsonLine {
    isCollapsed: boolean;
  }

  const valueClassMap: Record<JsonValueType, string> = {
    string: 'json-string',
    number: 'json-number',
    boolean: 'json-boolean',
    null: 'json-null'
  };

  $: allLines = lines ?? flattenJsonLines(value);
  $: visibleLines = buildVisibleLines(allLines, collapsedPaths);

  /**
   * Filters flattened JSON lines by skipping descendants of collapsed object/array paths.
   * @param {JsonLine[]} sourceLines - Complete flattened JSON line array.
   * @param {Set<string>} collapsed - Set of currently collapsed JSON paths.
   * @returns {VisibleJsonLine[]} Lines visible in the current fold state.
   */
  function buildVisibleLines(sourceLines: JsonLine[], collapsed: Set<string>): VisibleJsonLine[] {
    const out: VisibleJsonLine[] = [];
    for (let i = 0; i < sourceLines.length; i++) {
      const line = sourceLines[i];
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
    {@const lineMatches = matchesByLine.get(line.lineNumber - 1)}
    {@const keyText = line.keyName !== undefined ? JSON.stringify(line.keyName) : ''}
    {@const valOffset = line.keyName !== undefined ? keyText.length + 2 : 0}
    <div class="json-line" data-line-index={line.lineNumber - 1}>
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
          <span class="json-key">{#each splitLineSegments(keyText, lineMatches, activeMatchIndex, 0) as seg}{#if seg.isMatch}<mark class={seg.isActive ? 'search-match-active' : 'search-match'} data-active-match={seg.isActive ? 'true' : undefined}>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</span><span class="json-bracket">{#each splitLineSegments(': ', lineMatches, activeMatchIndex, keyText.length) as seg}{#if seg.isMatch}<mark class={seg.isActive ? 'search-match-active' : 'search-match'} data-active-match={seg.isActive ? 'true' : undefined}>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</span>
        {/if}

        {#if line.kind === 'open'}
          <span class="json-bracket">{#each splitLineSegments(line.openBracket ?? '', lineMatches, activeMatchIndex, valOffset) as seg}{#if seg.isMatch}<mark class={seg.isActive ? 'search-match-active' : 'search-match'} data-active-match={seg.isActive ? 'true' : undefined}>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</span>{#if line.isCollapsed}<button
              type="button"
              on:click={() => togglePath(line.path)}
              class="json-summary"
              title="Click to expand"
            >...{line.closeBracket}{line.hasComma ? ',' : ''} // {line.summary}</button>{/if}
        {:else if line.kind === 'empty'}
          {@const emptyText = `${line.openBracket ?? ''}${line.closeBracket ?? ''}${line.hasComma ? ',' : ''}`}
          <span class="json-bracket">{#each splitLineSegments(emptyText, lineMatches, activeMatchIndex, valOffset) as seg}{#if seg.isMatch}<mark class={seg.isActive ? 'search-match-active' : 'search-match'} data-active-match={seg.isActive ? 'true' : undefined}>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</span>
        {:else if line.kind === 'close'}
          {@const closeText = `${line.closeBracket ?? ''}${line.hasComma ? ',' : ''}`}
          <span class="json-bracket">{#each splitLineSegments(closeText, lineMatches, activeMatchIndex, 0) as seg}{#if seg.isMatch}<mark class={seg.isActive ? 'search-match-active' : 'search-match'} data-active-match={seg.isActive ? 'true' : undefined}>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</span>
        {:else if line.valueType}
          {@const primText = line.primitiveText ?? ''}
          <span class={valueClassMap[line.valueType]}>{#each splitLineSegments(primText, lineMatches, activeMatchIndex, valOffset) as seg}{#if seg.isMatch}<mark class={seg.isActive ? 'search-match-active' : 'search-match'} data-active-match={seg.isActive ? 'true' : undefined}>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</span>{#if line.hasComma}<span class="json-bracket">{#each splitLineSegments(',', lineMatches, activeMatchIndex, valOffset + primText.length) as seg}{#if seg.isMatch}<mark class={seg.isActive ? 'search-match-active' : 'search-match'} data-active-match={seg.isActive ? 'true' : undefined}>{seg.text}</mark>{:else}{seg.text}{/if}{/each}</span>{/if}
        {/if}
      </div>
    </div>
  {/each}
</div>
