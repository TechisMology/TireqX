<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import TabBar, { type TabItem } from '$lib/components/ui/TabBar.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import JsonViewer from '$lib/components/ui/JsonViewer.svelte';
  import { activeTab } from '$lib/stores/requests';
  import { appSettings } from '$lib/stores/settings';
  import { flattenJsonLines, parseJsonSafe } from '$lib/utils/json';
  import {
    formatBytes,
    getResponseSizeSummary,
    parseCookiesFromHeaders
  } from '$lib/utils/response';
  import {
    collectEnclosingCollapsedPaths,
    findLineMatches,
    formatJsonLineText,
    splitLineSegments
  } from '$lib/utils/responseSearch';

  let activeSection = 'response';
  let activeFormat: 'pretty' | 'raw' = $appSettings.defaultResponseFormat;
  let wrapLines = $appSettings.wrapResponseLines;
  let lastDefaultFormat = $appSettings.defaultResponseFormat;
  let lastDefaultWrap = $appSettings.wrapResponseLines;
  let copied = false;
  let collapsedPaths: Set<string> = new Set();
  let jsonViewerRef: JsonViewer | undefined;
  let responseViewportEl: HTMLDivElement | undefined;
  let lastResponseRef: unknown = null;

  let searchOpen = false;
  let searchQuery = '';
  let searchCaseSensitive = false;
  let activeMatchIndex = 0;
  let searchInputEl: HTMLInputElement | undefined;

  $: if ($appSettings.defaultResponseFormat !== lastDefaultFormat) {
    lastDefaultFormat = $appSettings.defaultResponseFormat;
    activeFormat = $appSettings.defaultResponseFormat;
  }

  $: if ($appSettings.wrapResponseLines !== lastDefaultWrap) {
    lastDefaultWrap = $appSettings.wrapResponseLines;
    wrapLines = $appSettings.wrapResponseLines;
  }

  $: res = $activeTab?.response ?? null;
  $: isSending = $activeTab?.isSending ?? false;
  $: reqError = $activeTab?.error ?? null;
  $: testResults = $activeTab?.testResults ?? [];
  $: testLogs = $activeTab?.testLogs ?? [];
  $: testError = $activeTab?.testError ?? null;
  $: passedTestsCount = testResults.filter((r) => r.passed).length;
  $: failedTestsCount = testResults.length - passedTestsCount;
  $: testResultsBadge =
    testResults.length > 0
      ? `${passedTestsCount}/${testResults.length}`
      : testError
        ? 'ERR'
        : undefined;
  $: testResultsBadgeClass =
    testError || failedTestsCount > 0
      ? '!bg-red-500/15 !text-red-500 font-semibold'
      : testResults.length > 0
        ? '!bg-[#DCFCE7] !text-[#166534] font-semibold'
        : undefined;
  $: parsedJson = res ? parseJsonSafe(res.body) : ({ ok: false } as const);
  $: isJson = parsedJson.ok;
  $: cookies = res ? parseCookiesFromHeaders(res.headers) : [];
  $: sizeSummary = res ? getResponseSizeSummary(res) : null;
  $: timing = res?.timing ?? (res ? { ttfbMs: res.durationMs, downloadMs: 0, totalMs: res.durationMs } : null);
  $: totalDurationMs = timing ? Math.max(timing.totalMs, res?.durationMs ?? 0) : 0;
  $: ttfbPct = totalDurationMs > 0 && timing ? Math.round((timing.ttfbMs / totalDurationMs) * 100) : 100;
  $: downloadPct = totalDurationMs > 0 && timing ? Math.max(0, 100 - ttfbPct) : 0;

  $: if (res !== lastResponseRef) {
    lastResponseRef = res;
    collapsedPaths = new Set();
    activeMatchIndex = 0;
  }

  $: jsonLines = activeFormat === 'pretty' && parsedJson.ok ? flattenJsonLines(parsedJson.value) : [];
  $: searchableLines =
    activeFormat === 'pretty' && parsedJson.ok
      ? jsonLines.map(formatJsonLineText)
      : bodyLines;
  $: searchResult =
    searchOpen && searchQuery
      ? findLineMatches(searchableLines, searchQuery, searchCaseSensitive)
      : { matches: [], byLine: new Map(), truncated: false };
  $: totalMatches = searchResult.matches.length;
  $: if (totalMatches === 0) {
    activeMatchIndex = 0;
  } else if (activeMatchIndex >= totalMatches) {
    activeMatchIndex = 0;
  }
  $: effectiveActiveMatchIndex = totalMatches > 0 ? activeMatchIndex : -1;

  /**
   * Opens the response search bar, switches to the Response tab if needed, and focuses the input.
   * @returns {Promise<void>}
   */
  async function openResponseSearch(): Promise<void> {
    if (!res || isSending) return;
    if (activeSection !== 'response') {
      activeSection = 'response';
    }
    searchOpen = true;
    await tick();
    searchInputEl?.focus();
    searchInputEl?.select();
  }

  /**
   * Closes the response search bar and clears highlights.
   * @returns {void}
   */
  function closeResponseSearch(): void {
    searchOpen = false;
  }

  /**
   * Expands any collapsed JSON containers hiding the active match and scrolls it into view.
   * @param {number} matchIdx - Zero-based index into `searchResult.matches`.
   * @returns {Promise<void>}
   */
  async function revealMatchAt(matchIdx: number): Promise<void> {
    const match = searchResult.matches[matchIdx];
    if (!match) return;

    if (activeFormat === 'pretty' && parsedJson.ok && collapsedPaths.size > 0) {
      const toExpand = collectEnclosingCollapsedPaths(jsonLines, match.lineIndex, collapsedPaths);
      if (toExpand.length > 0) {
        const next = new Set(collapsedPaths);
        for (const p of toExpand) next.delete(p);
        collapsedPaths = next;
      }
    }

    await tick();
    const activeEl = responseViewportEl?.querySelector('[data-active-match="true"]');
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
  }

  /**
   * Moves the active search cursor forward or backward with wrap-around navigation.
   * @param {1 | -1} delta - Direction to step (`1` for next, `-1` for previous).
   * @returns {void}
   */
  function stepSearchMatch(delta: 1 | -1): void {
    if (totalMatches === 0) return;
    activeMatchIndex = (activeMatchIndex + delta + totalMatches) % totalMatches;
    void revealMatchAt(activeMatchIndex);
  }

  /**
   * Updates the search query, resets to the first match, and scrolls it into view.
   * @param {string} nextQuery - Updated search input value.
   * @returns {void}
   */
  function handleSearchInput(nextQuery: string): void {
    searchQuery = nextQuery;
    activeMatchIndex = 0;
    if (nextQuery) {
      void tick().then(() => revealMatchAt(0));
    }
  }

  /**
   * Toggles case-sensitive matching and re-focuses the first match.
   * @returns {void}
   */
  function toggleCaseSensitive(): void {
    searchCaseSensitive = !searchCaseSensitive;
    activeMatchIndex = 0;
    if (searchQuery) {
      void tick().then(() => revealMatchAt(0));
    }
  }

  /**
   * Handles Enter, Shift+Enter, and Escape shortcuts inside the response search input.
   * @param {KeyboardEvent} e - Keydown event on the search input.
   * @returns {void}
   */
  function handleSearchKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      stepSearchMatch(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeResponseSearch();
    }
  }

  /**
   * Intercepts response viewer keyboard shortcuts (`Ctrl/Cmd+F` search, `Ctrl/Cmd+Shift+]` expand all,
   * `Ctrl/Cmd+Shift+[` collapse all, and `Esc` to close search).
   * @param {KeyboardEvent} e - Global window keydown event.
   * @returns {void}
   */
  function handleWindowKeydown(e: KeyboardEvent): void {
    const mod = e.ctrlKey || e.metaKey;

    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
      if (!res || isSending) return;
      e.preventDefault();
      void openResponseSearch();
      return;
    }

    if (mod && e.shiftKey && !e.altKey) {
      if (!res || isSending || activeSection !== 'response' || activeFormat !== 'pretty' || !isJson) {
        return;
      }
      if (e.code === 'BracketRight' || e.key === ']' || e.key === '}') {
        e.preventDefault();
        jsonViewerRef?.expandAll();
        return;
      }
      if (e.code === 'BracketLeft' || e.key === '[' || e.key === '{') {
        e.preventDefault();
        jsonViewerRef?.collapseAll();
        return;
      }
    }

    if (e.key === 'Escape' && searchOpen && document.activeElement !== searchInputEl) {
      closeResponseSearch();
    }
  }

  $: tabs = [
    { id: 'response', label: 'Response' },
    {
      id: 'headers',
      label: 'Headers',
      badge: res ? res.headers.length : undefined,
      badgeClass: '!bg-[#DCFCE7] !text-[#166534] font-semibold'
    },
    {
      id: 'cookies',
      label: 'Cookies',
      badge: cookies.length > 0 ? cookies.length : undefined
    },
    { id: 'timeline', label: 'Timeline' },
    {
      id: 'tests',
      label: 'Test Results',
      badge: testResultsBadge,
      badgeClass: testResultsBadgeClass
    }
  ] as TabItem[];

  /**
   * Formats the response body according to the selected view mode (`pretty` or `raw`).
   * @param {string} body - Raw response body text.
   * @param {'pretty' | 'raw'} format - Active display format mode.
   * @param {ReturnType<typeof parseJsonSafe>} parsed - Pre-parsed JSON result for pretty-printing.
   * @returns {string} Formatted text used for raw rendering and clipboard copy.
   */
  function getDisplayBody(
    body: string,
    format: 'pretty' | 'raw',
    parsed: ReturnType<typeof parseJsonSafe>
  ): string {
    if (format === 'pretty' && parsed.ok) {
      return parsed.formatted;
    }
    return body;
  }

  $: formattedBody = res ? getDisplayBody(res.body, activeFormat, parsedJson) : '';
  $: bodyLines = formattedBody ? formattedBody.split('\n') : [];
  $: statusColor = !res
    ? 'text-text-muted'
    : res.status < 300
      ? 'text-emerald-600'
      : res.status < 400
        ? 'text-amber-600'
        : 'text-red-500';

  /**
   * Copies the formatted or raw response body to the system clipboard.
   * @returns {Promise<void>}
   */
  async function copyResponse(): Promise<void> {
    if (!formattedBody) return;
    await navigator.clipboard.writeText(formattedBody);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
  /**
   * Formats a test console log timestamp into a concise `HH:MM:SS` string.
   * @param {number} ts - UNIX millisecond timestamp.
   * @returns {string} Formatted local time string.
   */
  function formatLogTime(ts: number): string {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }
</script>

<svelte:window on:keydown={handleWindowKeydown} />

<div class="h-[42%] min-h-[220px] bg-bg-surface border-t border-border flex flex-col select-none">
  <TabBar {tabs} bind:activeTab={activeSection} className="!z-10">
    <svelte:fragment slot="actions">
      {#if reqError && !isSending}
        <span class="text-[12px] font-semibold text-red-500">Request Failed</span>
      {:else if res && sizeSummary && !isSending}
        <div class="flex items-center gap-2.5 text-[12px] overflow-hidden">
          <span class="font-bold {statusColor}">{res.status} {res.statusText}</span>
          <span class="w-[1px] h-3 bg-border"></span>
          <span
            class="text-text-secondary font-medium"
            title={timing
              ? `Wait (TTFB): ${timing.ttfbMs} ms · Download: ${timing.downloadMs} ms`
              : `${res.durationMs} ms`}
          >
            {res.durationMs} ms
          </span>
          <span class="w-[1px] h-3 bg-border"></span>
          <span
            class="text-text-secondary font-medium"
            title={`Body: ${formatBytes(sizeSummary.bodyBytes)} · Headers: ${formatBytes(sizeSummary.headerBytes)}`}
          >
            {formatBytes(sizeSummary.totalBytes)}
          </span>
          <IconButton
            icon={copied ? 'check' : 'copy'}
            size={14}
            on:click={copyResponse}
            title="Copy Response"
            className="ml-1"
          />
        </div>
      {/if}
    </svelte:fragment>
  </TabBar>

  {#if isSending}
    <div class="flex-1 flex flex-col items-center justify-center gap-2 text-text-muted text-[13px]">
      <span>Sending request...</span>
    </div>
  {:else if reqError}
    <div class="flex-1 p-4 overflow-auto select-text">
      <p class="font-mono text-[13px] leading-relaxed text-red-500 whitespace-pre-wrap break-words">
        {reqError}
      </p>
    </div>
  {:else if !res}
    <EmptyState icon="send" message="Click Send to execute the request and inspect the response." />
  {:else if activeSection === 'headers'}
    <div class="flex-1 overflow-auto p-3">
      <div class="kv-table-wrap">
        <table class="w-full border-collapse text-[12px]">
          <thead>
            <tr class="kv-thead-row">
              <th class="w-1/3 text-left py-2 px-3">HEADER</th>
              <th class="text-left py-2 px-3">VALUE</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border font-mono">
            {#each res.headers as h}
              <tr class="kv-row">
                <td class="py-1.5 px-3 font-medium text-text-main">{h.key}</td>
                <td class="py-1.5 px-3 text-text-secondary break-all">{h.value}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {:else if activeSection === 'cookies'}
    {#if cookies.length === 0}
      <EmptyState icon="box" message="No cookies were returned in the Set-Cookie headers." />
    {:else}
      <div class="flex-1 overflow-auto p-3">
        <div class="kv-table-wrap">
          <table class="w-full border-collapse text-[12px]">
            <thead>
              <tr class="kv-thead-row">
                <th class="text-left py-2 px-3">NAME</th>
                <th class="text-left py-2 px-3">VALUE</th>
                <th class="text-left py-2 px-3">DOMAIN</th>
                <th class="text-left py-2 px-3">PATH</th>
                <th class="text-left py-2 px-3">EXPIRES</th>
                <th class="text-left py-2 px-3">FLAGS</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border font-mono">
              {#each cookies as cookie}
                <tr class="kv-row">
                  <td class="py-1.5 px-3 font-medium text-text-main whitespace-nowrap">{cookie.name}</td>
                  <td class="py-1.5 px-3 text-text-secondary break-all max-w-[220px]">{cookie.value}</td>
                  <td class="py-1.5 px-3 text-text-secondary whitespace-nowrap">{cookie.domain || '-'}</td>
                  <td class="py-1.5 px-3 text-text-secondary whitespace-nowrap">{cookie.path}</td>
                  <td class="py-1.5 px-3 text-text-secondary whitespace-nowrap">{cookie.expires}</td>
                  <td class="py-1.5 px-3 whitespace-nowrap">
                    <div class="flex items-center gap-1 flex-wrap">
                      {#if cookie.httpOnly}
                        <span class="kbd-badge">HttpOnly</span>
                      {/if}
                      {#if cookie.secure}
                        <span class="kbd-badge">Secure</span>
                      {/if}
                      {#if cookie.sameSite}
                        <span class="kbd-badge">SameSite={cookie.sameSite}</span>
                      {/if}
                      {#if !cookie.httpOnly && !cookie.secure && !cookie.sameSite}
                        <span class="text-text-muted">-</span>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    {/if}
  {:else if activeSection === 'timeline'}
    <div class="flex-1 overflow-auto p-4 space-y-4 bg-bg-main select-text">
      {#if timing}
        <div class="config-card space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-[13px] font-semibold text-text-main">Request Timing</span>
            <span class="font-mono text-[12px] font-semibold text-primary">
              Total: {totalDurationMs} ms
            </span>
          </div>

          <div class="w-full h-2.5 rounded-full overflow-hidden bg-bg-surface-subtle flex">
            <div
              class="h-full bg-primary transition-all"
              style="width: {ttfbPct}%;"
              title="Waiting (TTFB): {timing.ttfbMs} ms"
            ></div>
            {#if timing.downloadMs > 0}
              <div
                class="h-full bg-emerald-500 transition-all"
                style="width: {downloadPct}%;"
                title="Content Download: {timing.downloadMs} ms"
              ></div>
            {/if}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
            <div class="flex items-center justify-between px-3 py-2 rounded-md bg-bg-main border border-border">
              <div class="flex items-center gap-2 text-text-secondary">
                <span class="w-2 h-2 rounded-full bg-primary shrink-0"></span>
                <span>Server Wait (TTFB)</span>
              </div>
              <span class="font-mono font-semibold text-text-main">{timing.ttfbMs} ms</span>
            </div>

            <div class="flex items-center justify-between px-3 py-2 rounded-md bg-bg-main border border-border">
              <div class="flex items-center gap-2 text-text-secondary">
                <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                <span>Content Download</span>
              </div>
              <span class="font-mono font-semibold text-text-main">{timing.downloadMs} ms</span>
            </div>

            <div class="flex items-center justify-between px-3 py-2 rounded-md bg-bg-main border border-border">
              <span class="text-text-secondary">Total Duration</span>
              <span class="font-mono font-semibold text-text-main">{totalDurationMs} ms</span>
            </div>
          </div>
        </div>
      {/if}

      {#if sizeSummary}
        <div class="kv-table-wrap">
          <table class="w-full border-collapse text-[12px]">
            <thead>
              <tr class="kv-thead-row">
                <th class="w-1/3 text-left py-2 px-3">RESPONSE METRIC</th>
                <th class="text-left py-2 px-3">DETAIL</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border font-mono">
              <tr class="kv-row">
                <td class="py-1.5 px-3 font-medium text-text-main">Final URL</td>
                <td class="py-1.5 px-3 text-text-secondary break-all">
                  {res.finalUrl || $activeTab?.url || '-'}
                </td>
              </tr>
              <tr class="kv-row">
                <td class="py-1.5 px-3 font-medium text-text-main">Status</td>
                <td class="py-1.5 px-3 font-semibold {statusColor}">{res.status} {res.statusText}</td>
              </tr>
              <tr class="kv-row">
                <td class="py-1.5 px-3 font-medium text-text-main">Body Size</td>
                <td class="py-1.5 px-3 text-text-secondary">
                  {formatBytes(sizeSummary.bodyBytes)} ({sizeSummary.bodyBytes} B)
                </td>
              </tr>
              <tr class="kv-row">
                <td class="py-1.5 px-3 font-medium text-text-main">Headers Size</td>
                <td class="py-1.5 px-3 text-text-secondary">
                  {formatBytes(sizeSummary.headerBytes)} ({sizeSummary.headerBytes} B · {res.headers.length} headers)
                </td>
              </tr>
              <tr class="kv-row">
                <td class="py-1.5 px-3 font-medium text-text-main">Total Response Size</td>
                <td class="py-1.5 px-3 text-text-main font-semibold">
                  {formatBytes(sizeSummary.totalBytes)} ({sizeSummary.totalBytes} B)
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      {/if}
    </div>
  {:else if activeSection === 'tests'}
    {#if testResults.length === 0 && testLogs.length === 0 && !testError}
      <EmptyState
        icon="code"
        message="No test results yet. Add assertions in the Tests tab and send the request."
      />
    {:else}
      <div class="flex-1 overflow-auto p-3 space-y-3 bg-bg-main select-text">
        {#if testError}
          <p class="font-mono text-[12px] leading-relaxed text-red-500 whitespace-pre-wrap break-words">
            {testError}
          </p>
        {/if}

        {#if testResults.length > 0}
          <div class="flex items-center justify-between px-1 text-[12px]">
            <div class="flex items-center gap-3">
              <span class="font-semibold text-text-main">
                Assertions ({testResults.length})
              </span>
              <span class="font-mono text-emerald-600 font-medium">{passedTestsCount} passed</span>
              {#if failedTestsCount > 0}
                <span class="font-mono text-red-500 font-medium">{failedTestsCount} failed</span>
              {/if}
            </div>
          </div>

          <div class="kv-table-wrap divide-y divide-border">
            {#each testResults as result}
              <div class="px-3 py-2.5 flex items-start gap-2.5 text-[12px] kv-row">
                <span
                  class="shrink-0 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded mt-0.5 {result.passed
                    ? 'bg-emerald-500/15 text-emerald-600'
                    : 'bg-red-500/15 text-red-500'}"
                >
                  {result.passed ? 'PASS' : 'FAIL'}
                </span>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-medium text-text-main break-words">{result.name}</span>
                    <span class="text-[11px] font-mono text-text-muted shrink-0">
                      {result.durationMs} ms
                    </span>
                  </div>
                  {#if result.error}
                    <div class="font-mono text-[11px] text-red-500 mt-1 break-words">
                      {result.error}
                    </div>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}

        {#if testLogs.length > 0}
          <div class="kv-table-wrap">
            <div class="px-3 py-1.5 bg-bg-main border-b border-border text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
              Console Output
            </div>
            <div class="p-2.5 font-mono text-[12px] space-y-1">
              {#each testLogs as entry}
                <div class="flex items-start gap-2">
                  <span class="text-[10px] text-text-muted shrink-0 pt-0.5">
                    {formatLogTime(entry.timestamp)}
                  </span>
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
      </div>
    {/if}
  {:else if activeSection === 'response'}
    <!-- Response Format Toolbar -->
    <div class="flex items-center justify-between px-4 py-1.5 border-b border-border bg-bg-surface-subtle/30 shrink-0">
      <div class="flex items-center gap-2">
        <div class="segmented-group">
          {#each ['pretty', 'raw'] as fmt}
            <button
              type="button"
              on:click={() => (activeFormat = fmt as 'pretty' | 'raw')}
              class="segmented-btn capitalize {activeFormat === fmt ? 'segmented-btn-active' : ''}"
            >
              {fmt}
            </button>
          {/each}
        </div>

        {#if activeFormat === 'pretty' && isJson}
          <span class="kbd-badge text-[10px]">JSON</span>
        {/if}
      </div>

      <div class="flex items-center gap-1.5">
        {#if activeFormat === 'pretty' && isJson}
          <IconButton
            icon="chevrons-up-down"
            size={14}
            variant="outline"
            on:click={() => jsonViewerRef?.expandAll()}
            title="Expand All (Ctrl+Shift+])"
          />
          <IconButton
            icon="chevrons-down-up"
            size={14}
            variant="outline"
            on:click={() => jsonViewerRef?.collapseAll()}
            title="Collapse All (Ctrl+Shift+[)"
          />
        {/if}

        <IconButton
          icon="search"
          size={14}
          variant="outline"
          on:click={() => (searchOpen ? closeResponseSearch() : void openResponseSearch())}
          title="Find in Response (Ctrl+F)"
          className={searchOpen ? 'text-primary border-primary' : ''}
        />

        <IconButton
          icon="wrap"
          size={14}
          variant="outline"
          on:click={() => (wrapLines = !wrapLines)}
          title="Toggle line wrap"
          className={wrapLines ? 'text-primary border-primary' : ''}
        />
      </div>
    </div>

    {#if searchOpen}
      <div class="flex flex-wrap items-center gap-2 px-4 py-1.5 border-b border-border bg-bg-main/80 shrink-0">
        <div class="input-box flex-1 min-w-[180px] max-w-sm py-1 px-2">
          <Icon name="search" size={13} className="text-text-muted shrink-0" />
          <input
            bind:this={searchInputEl}
            type="text"
            value={searchQuery}
            on:input={(e) => handleSearchInput(e.currentTarget.value)}
            on:keydown={handleSearchKeydown}
            placeholder="Find in response..."
            aria-label="Find in response"
            class="input-base w-full text-[12px] font-mono"
          />
          {#if searchQuery}
            <button
              type="button"
              on:click={() => handleSearchInput('')}
              aria-label="Clear search"
              class="text-text-muted hover:text-text-main cursor-pointer shrink-0"
            >
              <Icon name="x" size={12} />
            </button>
          {/if}
        </div>

        <button
          type="button"
          on:click={toggleCaseSensitive}
          title="Match case"
          aria-pressed={searchCaseSensitive}
          class="btn-chip py-0.5 px-2 font-mono text-[11px] {searchCaseSensitive
            ? 'border-primary/50 bg-primary-subtle text-primary'
            : 'text-text-secondary'}"
        >
          Aa
        </button>

        <span class="text-[11px] font-mono min-w-[64px] text-center {searchQuery && totalMatches === 0 ? 'text-red-500' : 'text-text-muted'}">
          {#if !searchQuery}
            0 / 0
          {:else if totalMatches === 0}
            No matches
          {:else}
            {activeMatchIndex + 1} / {totalMatches}{searchResult.truncated ? '+' : ''}
          {/if}
        </span>

        <div class="flex items-center gap-1">
          <IconButton
            icon="chevron-up"
            size={13}
            variant="outline"
            on:click={() => stepSearchMatch(-1)}
            title="Previous match (Shift+Enter)"
            disabled={totalMatches === 0}
          />
          <IconButton
            icon="chevron-down"
            size={13}
            variant="outline"
            on:click={() => stepSearchMatch(1)}
            title="Next match (Enter)"
            disabled={totalMatches === 0}
          />
          <IconButton
            icon="x"
            size={13}
            on:click={closeResponseSearch}
            title="Close search (Esc)"
          />
        </div>
      </div>
    {/if}

    <!-- Response Viewer -->
    <div bind:this={responseViewportEl} class="flex-1 flex flex-col min-h-0">
      {#if activeFormat === 'pretty' && parsedJson.ok}
        <JsonViewer
          bind:this={jsonViewerRef}
          bind:collapsedPaths
          value={parsedJson.value}
          lines={jsonLines}
          matchesByLine={searchResult.byLine}
          activeMatchIndex={effectiveActiveMatchIndex}
          fontSize={$appSettings.editorFontSize}
          {wrapLines}
        />
      {:else}
        <div
          class="flex-1 overflow-auto p-3 leading-relaxed font-mono select-text bg-bg-surface"
          style="font-size: {$appSettings.editorFontSize}px;"
        >
          {#each bodyLines as line, idx}
            {@const lineMatches = searchResult.byLine.get(idx)}
            <div class="flex gap-4" data-line-index={idx}>
              <span class="w-8 shrink-0 text-right text-text-muted select-none">{idx + 1}</span>
              <span class="text-text-main {wrapLines ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'}">
                {#each splitLineSegments(line, lineMatches, effectiveActiveMatchIndex, 0) as seg}
                  {#if seg.isMatch}<mark class={seg.isActive ? 'search-match-active' : 'search-match'} data-active-match={seg.isActive ? 'true' : undefined}>{seg.text}</mark>{:else}{seg.text}{/if}
                {/each}
              </span>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>
