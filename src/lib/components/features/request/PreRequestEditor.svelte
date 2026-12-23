<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import JsCodeEditor from '$lib/components/ui/JsCodeEditor.svelte';
  import {
    activeEnvironment,
    activeTab,
    runActivePreRequestScript,
    updateActiveTab
  } from '$lib/stores/requests';
  import { PRE_REQUEST_SNIPPETS, type ScriptLogEntry } from '$lib/utils/preRequestScript';
  import { validateJsSyntax } from '$lib/utils/scriptHints';

  let editorRef: JsCodeEditor | undefined;
  let snippetsOpen = false;
  let running = false;
  let lastDurationMs: number | null = null;

  $: scriptValue = $activeTab?.preRequestScript ?? '';
  $: logs = ($activeTab?.preRequestLogs ?? []) as ScriptLogEntry[];
  $: scriptError = $activeTab?.preRequestError ?? null;
  $: envVars = $activeEnvironment?.variables ?? [];
  $: syntaxStatus = validateJsSyntax(scriptValue);

  /**
   * Appends a predefined JavaScript snippet into the active tab's pre-request script.
   * @param {string} code - Snippet source code to insert.
   * @returns {Promise<void>}
   */
  async function insertSnippet(code: string): Promise<void> {
    snippetsOpen = false;
    const current = scriptValue;
    const separator = current.trim().length > 0 ? (current.endsWith('\n') ? '' : '\n') : '';
    const next = `${current}${separator}${code}\n`;
    updateActiveTab({ preRequestScript: next });
    await editorRef?.focusAt(next.length);
  }

  /**
   * Executes the current pre-request script standalone to inspect logs and variable changes.
   * @returns {Promise<void>}
   */
  async function handleRunScript(): Promise<void> {
    if (running || !scriptValue.trim()) return;
    editorRef?.dismissHints();
    running = true;
    try {
      const result = await runActivePreRequestScript();
      lastDurationMs = result ? result.durationMs : null;
    } finally {
      running = false;
    }
  }

  /**
   * Clears the active tab's pre-request script text.
   * @returns {void}
   */
  function clearScript(): void {
    editorRef?.dismissHints();
    updateActiveTab({ preRequestScript: '' });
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
        on:click={clearScript}
        title="Clear script"
        class="btn-chip py-0.5 text-[11px] text-text-secondary hover:text-red-500"
      >
        <span>Clear</span>
      </button>
    {/if}
  </div>
</div>

<JsCodeEditor
  bind:this={editorRef}
  value={scriptValue}
  mode="pre-request"
  {envVars}
  onChange={(next) => updateActiveTab({ preRequestScript: next })}
  placeholder={'// Runs before the request is sent (supports async/await)\n// tq.env.set("timestamp", String(Date.now()));\n// tq.vars.set("nonce", crypto.randomUUID());\n// tq.request.headers.upsert({ key: "X-Request-Id", value: crypto.randomUUID() });'}
/>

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
