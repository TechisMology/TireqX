<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import {
    activeEnvironment,
    activeTab,
    runActivePreRequestScript,
    updateActiveTab
  } from '$lib/stores/requests';
  import { PRE_REQUEST_SNIPPETS, type ScriptLogEntry } from '$lib/utils/preRequestScript';
  import {
    applyScriptHint,
    getScriptHints,
    validateJsSyntax,
    type ScriptHintContext,
    type ScriptHintItem,
    type ScriptHintKind
  } from '$lib/utils/scriptHints';
  import { getTextareaCaretCoords } from '$lib/utils/caretPosition';

  const kindLabelMap: Record<ScriptHintKind, string> = {
    object: 'obj',
    method: 'fn',
    property: 'prp',
    env: 'env',
    variable: 'var',
    keyword: 'kw'
  };

  const kindClassMap: Record<ScriptHintKind, string> = {
    object: 'hint-kind-object',
    method: 'hint-kind-method',
    property: 'hint-kind-property',
    env: 'hint-kind-env',
    variable: 'hint-kind-variable',
    keyword: 'hint-kind-keyword'
  };

  let textareaEl: HTMLTextAreaElement | undefined;
  let gutterEl: HTMLDivElement | undefined;
  let hintListEl: HTMLDivElement | undefined;
  let snippetsOpen = false;
  let running = false;
  let lastDurationMs: number | null = null;

  let hintCtx: ScriptHintContext | null = null;
  let activeHintIndex = 0;
  let hintTop = 0;
  let hintLeft = 0;

  $: scriptValue = $activeTab?.preRequestScript ?? '';
  $: logs = ($activeTab?.preRequestLogs ?? []) as ScriptLogEntry[];
  $: scriptError = $activeTab?.preRequestError ?? null;
  $: envVars = $activeEnvironment?.variables ?? [];
  $: lineCount = Math.max(1, scriptValue.split('\n').length);
  $: syntaxStatus = validateJsSyntax(scriptValue);
  $: activeHintItem = hintCtx ? (hintCtx.items[activeHintIndex] ?? null) : null;

  /**
   * Computes viewport-clamped coordinates right beneath the active textarea caret.
   * @returns {void}
   */
  function updateHintMenuPosition(): void {
    if (!textareaEl) return;
    const pos = textareaEl.selectionStart ?? textareaEl.value.length;
    const coords = getTextareaCaretCoords(textareaEl, pos);
    const menuWidth = 310;
    const menuHeight = 250;

    const spaceBelow = window.innerHeight - (coords.top + coords.lineHeight);
    const openAbove = spaceBelow < menuHeight && coords.top > menuHeight;

    hintTop = openAbove
      ? Math.max(8, coords.top - menuHeight - 4)
      : coords.top + coords.lineHeight + 4;
    hintLeft = Math.max(8, Math.min(coords.left, window.innerWidth - menuWidth - 8));
  }

  /**
   * Refreshes JavaScript IntelliSense suggestions at the current caret offset.
   * @param {boolean} [explicit=false] - Whether manually triggered via `Ctrl+Space`.
   * @returns {void}
   */
  function refreshHints(explicit = false): void {
    if (!textareaEl) {
      hintCtx = null;
      return;
    }
    const cursorPos = textareaEl.selectionStart ?? textareaEl.value.length;
    const nextCtx = getScriptHints(textareaEl.value, cursorPos, envVars, explicit);
    hintCtx = nextCtx;
    activeHintIndex = 0;

    if (nextCtx) {
      updateHintMenuPosition();
    }
  }

  /**
   * Inserts the chosen JavaScript hint into the editor and positions the caret accurately.
   * @param {ScriptHintItem} item - Selected autocomplete suggestion.
   * @returns {Promise<void>}
   */
  async function selectHint(item: ScriptHintItem): Promise<void> {
    if (!hintCtx || !textareaEl) return;
    const result = applyScriptHint(textareaEl.value, hintCtx, item);
    hintCtx = null;
    updateActiveTab({ preRequestScript: result.nextValue });

    await tick();
    textareaEl.focus();
    textareaEl.setSelectionRange(result.nextCursor, result.nextCursor);

    // Seamlessly chain into environment/header key hints when cursor lands inside quotes
    if (item.insertText.includes('""')) {
      refreshHints(false);
    }
  }

  /**
   * Scrolls the highlighted suggestion item into view within the floating hint list.
   * @returns {void}
   */
  function scrollActiveHintIntoView(): void {
    const el = hintListEl?.querySelector(`[data-hint-idx="${activeHintIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }

  /**
   * Synchronizes the line-number gutter scroll offset with the code textarea.
   * @returns {void}
   */
  function handleEditorScroll(): void {
    if (gutterEl && textareaEl) {
      gutterEl.scrollTop = textareaEl.scrollTop;
    }
    if (hintCtx) {
      updateHintMenuPosition();
    }
  }

  /**
   * Updates the active tab script value and refreshes IntelliSense hints on every keystroke.
   * @param {Event} e - Native input event from the script textarea.
   * @returns {void}
   */
  function handleEditorInput(e: Event): void {
    const el = e.currentTarget as HTMLTextAreaElement;
    updateActiveTab({ preRequestScript: el.value });
    refreshHints(false);
  }

  /**
   * Appends a predefined JavaScript snippet into the active tab's pre-request script.
   * @param {string} code - Snippet source code to insert.
   * @returns {Promise<void>}
   */
  async function insertSnippet(code: string): Promise<void> {
    snippetsOpen = false;
    hintCtx = null;
    const current = scriptValue;
    const separator = current.trim().length > 0 ? (current.endsWith('\n') ? '' : '\n') : '';
    const next = `${current}${separator}${code}\n`;
    updateActiveTab({ preRequestScript: next });

    await tick();
    if (textareaEl) {
      textareaEl.focus();
      textareaEl.setSelectionRange(next.length, next.length);
    }
  }

  /**
   * Handles IntelliSense navigation (`Ctrl+Space`, arrows, Enter/Tab, Esc) and 2-space Tab indentation.
   * @param {KeyboardEvent} e - Keydown event fired by the script textarea.
   * @returns {Promise<void>}
   */
  async function handleEditorKeydown(e: KeyboardEvent): Promise<void> {
    if (!textareaEl) return;

    if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
      e.preventDefault();
      refreshHints(true);
      return;
    }

    if (hintCtx && hintCtx.items.length > 0) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        hintCtx = null;
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeHintIndex = (activeHintIndex + 1) % hintCtx.items.length;
        await tick();
        scrollActiveHintIntoView();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeHintIndex = (activeHintIndex - 1 + hintCtx.items.length) % hintCtx.items.length;
        await tick();
        scrollActiveHintIntoView();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = hintCtx.items[activeHintIndex];
        if (chosen) {
          await selectHint(chosen);
        }
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const start = textareaEl.selectionStart;
      const end = textareaEl.selectionEnd;
      const next = `${scriptValue.slice(0, start)}  ${scriptValue.slice(end)}`;
      updateActiveTab({ preRequestScript: next });

      await tick();
      textareaEl.setSelectionRange(start + 2, start + 2);
    }
  }

  /**
   * Refreshes hints when moving the caret horizontally with navigation keys.
   * @param {KeyboardEvent} e - Keyup event fired by the script textarea.
   * @returns {void}
   */
  function handleEditorKeyup(e: KeyboardEvent): void {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      refreshHints(false);
    }
  }

  /**
   * Executes the current pre-request script standalone to inspect logs and variable changes.
   * @returns {Promise<void>}
   */
  async function handleRunScript(): Promise<void> {
    if (running || !scriptValue.trim()) return;
    hintCtx = null;
    running = true;
    try {
      const result = await runActivePreRequestScript();
      lastDurationMs = result ? result.durationMs : null;
    } finally {
      running = false;
    }
  }

  /**
   * Clears captured console output and error state on the active tab without marking it dirty.
   * @returns {void}
   */
  function clearLogs(): void {
    lastDurationMs = null;
    updateActiveTab({ preRequestLogs: [], preRequestError: null }, false);
  }

  /**
   * Formats a log entry timestamp into a concise local time string.
   * @param {number} ts - UNIX millisecond timestamp.
   * @returns {string} Local time formatted as `HH:MM:SS`.
   */
  function formatLogTime(ts: number): string {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }
</script>

<div class="flex flex-wrap items-center justify-between gap-2 mb-3">
  <div class="flex items-center gap-2">
    <span class="font-semibold text-text-main text-[13px]">Pre-request Script</span>
    <span class="kbd-badge">JS</span>
    {#if scriptValue.trim() && !syntaxStatus.ok}
      <span
        class="text-[11px] font-mono text-red-500 truncate max-w-[260px]"
        title={syntaxStatus.message}
      >
        Syntax Error: {syntaxStatus.message}
      </span>
    {/if}
  </div>

  <div class="flex items-center gap-1.5">
    <Dropdown bind:open={snippetsOpen} align="right" menuClass="min-w-[190px]">
      <button
        slot="trigger"
        type="button"
        on:click={() => (snippetsOpen = !snippetsOpen)}
        class="btn-chip py-0.5 text-[11px] text-text-secondary hover:text-text-main"
      >
        <Icon name="code" size={12} />
        <span>Snippets</span>
        <Icon name="chevron-down" size={12} className="transition-transform {snippetsOpen ? 'rotate-180' : ''}" />
      </button>

      {#each PRE_REQUEST_SNIPPETS as snippet (snippet.id)}
        <button
          type="button"
          role="menuitem"
          on:click={() => void insertSnippet(snippet.code)}
          class="dropdown-item justify-start"
        >
          <span>{snippet.label}</span>
        </button>
      {/each}
    </Dropdown>

    <button
      type="button"
      on:click={() => void handleRunScript()}
      disabled={running || !scriptValue.trim() || !syntaxStatus.ok}
      title="Test script without sending HTTP request"
      class="btn-chip py-0.5 text-[11px] disabled:opacity-50"
    >
      <Icon name="play" size={11} className="text-primary" />
      <span>{running ? 'Running...' : 'Run Script'}</span>
    </button>

    {#if scriptValue.trim()}
      <button
        type="button"
        on:click={() => {
          hintCtx = null;
          updateActiveTab({ preRequestScript: '' });
        }}
        title="Clear script"
        class="btn-chip py-0.5 text-[11px] text-text-secondary hover:text-red-500"
      >
        <span>Clear</span>
      </button>
    {/if}
  </div>
</div>

<div class="code-editor-wrap h-48">
  <div bind:this={gutterEl} class="code-editor-gutter" aria-hidden="true">
    {#each Array(lineCount) as _, idx}
      <div>{idx + 1}</div>
    {/each}
  </div>

  <textarea
    bind:this={textareaEl}
    value={scriptValue}
    on:input={handleEditorInput}
    on:keydown={(e) => void handleEditorKeydown(e)}
    on:keyup={handleEditorKeyup}
    on:scroll={handleEditorScroll}
    on:click={() => refreshHints(false)}
    on:blur={() => (hintCtx = null)}
    spellcheck="false"
    autocomplete="off"
    autocapitalize="off"
    placeholder={'// Runs before the request is sent (supports async/await)\n// tq.env.set("timestamp", String(Date.now()));\n// tq.vars.set("nonce", crypto.randomUUID());\n// tq.request.headers.upsert({ key: "X-Request-Id", value: crypto.randomUUID() });'}
    class="code-editor-textarea"
  ></textarea>
</div>

<div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
  <span>
    Available API:
    <code class="font-mono text-text-secondary">tq.env</code>,
    <code class="font-mono text-text-secondary">tq.vars</code>,
    <code class="font-mono text-text-secondary">tq.request.headers</code>,
    <code class="font-mono text-text-secondary">tq.request.params</code>,
    <code class="font-mono text-text-secondary">console</code>
    (Postman compatible: <code class="font-mono text-text-secondary">pm</code>)
  </span>
  <span class="flex items-center gap-1 shrink-0">
    <span>Hints:</span>
    <span class="kbd-badge">Ctrl+Space</span>
  </span>
</div>

{#if hintCtx && hintCtx.items.length > 0}
  <div
    class="var-suggest-menu w-[310px] max-h-none overflow-hidden"
    role="listbox"
    aria-label="JavaScript code suggestions"
    style="top: {hintTop}px; left: {hintLeft}px;"
  >
    <div class="var-suggest-header">
      <span>{hintCtx.scopeTitle}</span>
      <span>Tab / Enter</span>
    </div>

    <div bind:this={hintListEl} class="max-h-[170px] overflow-y-auto flex flex-col gap-0.5">
      {#each hintCtx.items as item, idx (item.kind + ':' + item.label)}
        <button
          type="button"
          role="option"
          data-hint-idx={idx}
          aria-selected={idx === activeHintIndex}
          on:mouseenter={() => (activeHintIndex = idx)}
          on:mousedown|preventDefault={() => void selectHint(item)}
          class="var-suggest-item {idx === activeHintIndex ? 'var-suggest-item-active' : ''}"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="hint-kind-badge {kindClassMap[item.kind]}">
              {kindLabelMap[item.kind]}
            </span>
            <span class="font-mono font-medium text-text-main truncate">{item.label}</span>
          </div>
          <span class="var-suggest-val max-w-[140px]">{item.detail}</span>
        </button>
      {/each}
    </div>

    {#if activeHintItem}
      <div class="mt-0.5 px-2.5 py-1.5 border-t border-border/70 bg-bg-main/60 rounded-b-md">
        <div class="text-[11px] text-text-secondary leading-snug">
          {activeHintItem.description}
        </div>
      </div>
    {/if}
  </div>
{/if}

{#if logs.length > 0 || scriptError}
  <div class="mt-3 kv-table-wrap">
    <div class="flex items-center justify-between px-3 py-1.5 bg-bg-main border-b border-border text-[11px]">
      <div class="flex items-center gap-2">
        <span class="font-semibold text-text-secondary uppercase tracking-wider">Script Output</span>
        {#if lastDurationMs !== null}
          <span class="text-text-muted font-mono">{lastDurationMs} ms</span>
        {/if}
      </div>
      <button
        type="button"
        on:click={clearLogs}
        class="text-text-muted hover:text-text-main cursor-pointer transition-colors"
      >
        Clear
      </button>
    </div>

    <div class="max-h-32 overflow-y-auto p-2.5 font-mono text-[12px] space-y-1 select-text">
      {#each logs as entry}
        <div class="flex items-start gap-2">
          <span class="text-[10px] text-text-muted shrink-0 pt-0.5">{formatLogTime(entry.timestamp)}</span>
          <span
            class="break-all whitespace-pre-wrap {entry.level === 'error'
              ? 'text-red-500'
              : entry.level === 'warn'
                ? 'text-amber-600'
                : 'text-text-main'}"
          >
            {entry.message}
          </span>
        </div>
      {/each}
    </div>
  </div>
{/if}
