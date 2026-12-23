<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import JsCodeEditor from '$lib/components/ui/JsCodeEditor.svelte';
  import {
    activeEnvironment,
    activeTab,
    runActiveTestScript,
    updateActiveTab
  } from '$lib/stores/requests';
  import type { ScriptLogEntry } from '$lib/utils/preRequestScript';
  import { TEST_SNIPPETS, type TestAssertionResult } from '$lib/utils/testScript';
  import { validateJsSyntax } from '$lib/utils/scriptHints';

  let editorRef: JsCodeEditor | undefined;
  let snippetsOpen = false;
  let running = false;
  let lastDurationMs: number | null = null;

  $: scriptValue = $activeTab?.testScript ?? '';
  $: hasResponse = Boolean($activeTab?.response);
  $: testResults = ($activeTab?.testResults ?? []) as TestAssertionResult[];
  $: logs = ($activeTab?.testLogs ?? []) as ScriptLogEntry[];
  $: testError = $activeTab?.testError ?? null;
  $: envVars = $activeEnvironment?.variables ?? [];
  $: syntaxStatus = validateJsSyntax(scriptValue);
  $: passedCount = testResults.filter((r) => r.passed).length;
  $: failedCount = testResults.length - passedCount;

  /**
   * Appends a predefined JavaScript test assertion snippet into the active tab's test script.
   * @param {string} code - Snippet source code to insert.
   * @returns {Promise<void>}
   */
  async function insertSnippet(code: string): Promise<void> {
    snippetsOpen = false;
    const current = scriptValue;
    const separator = current.trim().length > 0 ? (current.endsWith('\n') ? '' : '\n\n') : '';
    const next = `${current}${separator}${code}\n`;
    updateActiveTab({ testScript: next });
    await editorRef?.focusAt(next.length);
  }

  /**
   * Re-runs the active tab's test script against the latest HTTP response without resending the request.
   * @returns {Promise<void>}
   */
  async function handleRunTests(): Promise<void> {
    if (running || !scriptValue.trim() || !hasResponse) return;
    editorRef?.dismissHints();
    running = true;
    try {
      const result = await runActiveTestScript();
      lastDurationMs = result ? result.durationMs : null;
    } finally {
      running = false;
    }
  }

  /**
   * Clears the active tab's test script content.
   * @returns {void}
   */
  function clearScript(): void {
    editorRef?.dismissHints();
    updateActiveTab({ testScript: '' });
  }

  /**
   * Clears test assertion results, console logs, and script errors without marking the tab dirty.
   * @returns {void}
   */
  function clearOutput(): void {
    lastDurationMs = null;
    updateActiveTab({ testResults: [], testLogs: [], testError: null }, false);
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
    <span class="font-semibold text-text-main text-[13px]">Tests</span>
    <span class="kbd-badge">JS</span>
    {#if scriptValue.trim() && !syntaxStatus.ok}
      <span
        class="text-[11px] font-mono text-red-500 truncate max-w-[260px]"
        title={syntaxStatus.message}
      >
        Syntax Error: {syntaxStatus.message}
      </span>
    {:else if testResults.length > 0}
      <span
        class="text-[11px] font-mono font-semibold {failedCount === 0
          ? 'text-emerald-600'
          : 'text-red-500'}"
      >
        {passedCount}/{testResults.length} passed
      </span>
    {/if}
  </div>

  <div class="flex items-center gap-1.5">
    <Dropdown bind:open={snippetsOpen} align="right" menuClass="min-w-[210px]">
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

      {#each TEST_SNIPPETS as snippet (snippet.id)}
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
      on:click={() => void handleRunTests()}
      disabled={running || !hasResponse || !scriptValue.trim() || !syntaxStatus.ok}
      title={hasResponse
        ? 'Run tests against the latest response'
        : 'Send the request first to run tests against its response'}
      class="btn-chip py-0.5 text-[11px] disabled:opacity-50"
    >
      <Icon name="play" size={11} className="text-primary" />
      <span>{running ? 'Running...' : 'Run Tests'}</span>
    </button>

    {#if scriptValue.trim()}
      <button
        type="button"
        on:click={clearScript}
        title="Clear test script"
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
  mode="test"
  {envVars}
  onChange={(next) => updateActiveTab({ testScript: next })}
  placeholder={'// Runs automatically after a response is received (supports async/await)\n// tq.test("Status code is 200", () => {\n//   tq.response.to.have.status(200);\n// });\n// tq.test("Response time < 500ms", () => {\n//   tq.expect(tq.response.responseTime).to.be.below(500);\n// });'}
/>

<div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
  <span>
    Available API:
    <code class="font-mono text-text-secondary">tq.test</code>,
    <code class="font-mono text-text-secondary">tq.expect</code>,
    <code class="font-mono text-text-secondary">tq.response</code>,
    <code class="font-mono text-text-secondary">tq.env</code>,
    <code class="font-mono text-text-secondary">tq.vars</code>,
    <code class="font-mono text-text-secondary">console</code>
    (Postman compatible: <code class="font-mono text-text-secondary">pm</code>)
  </span>
  <span class="flex items-center gap-1 shrink-0">
    <span>Hints:</span>
    <span class="kbd-badge">Ctrl+Space</span>
  </span>
</div>

{#if testResults.length > 0 || logs.length > 0 || testError}
  <div class="mt-3 kv-table-wrap">
    <div class="flex items-center justify-between px-3 py-1.5 bg-bg-main border-b border-border text-[11px]">
      <div class="flex items-center gap-2">
        <span class="font-semibold text-text-secondary uppercase tracking-wider">Test Output</span>
        {#if testResults.length > 0}
          <span class="font-mono {failedCount === 0 ? 'text-emerald-600' : 'text-red-500'}">
            {passedCount} passed · {failedCount} failed
          </span>
        {/if}
        {#if lastDurationMs !== null}
          <span class="text-text-muted font-mono">{lastDurationMs} ms</span>
        {/if}
      </div>
      <button
        type="button"
        on:click={clearOutput}
        class="text-text-muted hover:text-text-main cursor-pointer transition-colors"
      >
        Clear
      </button>
    </div>

    <div class="max-h-40 overflow-y-auto p-2.5 space-y-1.5 select-text">
      {#if testError}
        <p class="font-mono text-[12px] text-red-500 whitespace-pre-wrap break-words">
          {testError}
        </p>
      {/if}

      {#each testResults as result}
        <div class="flex items-start gap-2 text-[12px]">
          <span
            class="shrink-0 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded {result.passed
              ? 'bg-emerald-500/15 text-emerald-600'
              : 'bg-red-500/15 text-red-500'}"
          >
            {result.passed ? 'PASS' : 'FAIL'}
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium text-text-main break-words">{result.name}</span>
              <span class="text-[10px] font-mono text-text-muted shrink-0">{result.durationMs} ms</span>
            </div>
            {#if result.error}
              <div class="font-mono text-[11px] text-red-500 mt-0.5 break-words">{result.error}</div>
            {/if}
          </div>
        </div>
      {/each}

      {#if logs.length > 0}
        <div class="pt-1.5 border-t border-border/60 font-mono text-[12px] space-y-1">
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
      {/if}
    </div>
  </div>
{/if}
