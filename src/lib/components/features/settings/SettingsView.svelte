<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import { getHistory, getStorageInfo, isTauri, type StorageInfo } from '$lib/services/tauri';
  import {
    clearAllHistory,
    closeSettingsView,
    collections,
    environments,
    historyItems
  } from '$lib/stores/requests';
  import {
    APP_VERSION,
    activeSettingsSection,
    appSettings,
    resetSettings,
    updateSettings,
    type SettingsSectionId,
    type ThemePreference
  } from '$lib/stores/settings';
  import { showToast } from '$lib/stores/toast';
  import { formatBytes } from '$lib/utils/response';

  const sectionTitles: Record<SettingsSectionId, { title: string; subtitle: string }> = {
    general: {
      title: 'General & Appearance',
      subtitle: 'Customize application theme and response viewer defaults.'
    },
    request: {
      title: 'Request & HTTP Client',
      subtitle: 'Configure timeout, SSL verification, redirects, User-Agent, and history logging.'
    },
    shortcuts: {
      title: 'Keyboard Shortcuts',
      subtitle: 'Quick keyboard actions available across the TireqX workspace.'
    },
    data: {
      title: 'Data & Storage',
      subtitle: 'Inspect local SQLite storage and manage saved history or app preferences.'
    }
  };

  const timeoutPresets: ReadonlyArray<{ label: string; value: number }> = [
    { label: '5s', value: 5_000 },
    { label: '15s', value: 15_000 },
    { label: '30s', value: 30_000 },
    { label: '60s', value: 60_000 },
    { label: 'No Limit', value: 0 }
  ];

  const fontSizeOptions = [12, 13, 14, 15];
  const historyLimitOptions = [25, 50, 100, 200];

  const shortcutList: ReadonlyArray<{ keys: string[]; action: string; scope: string }> = [
    { keys: ['Ctrl / ⌘', 'S'], action: 'Save active request or environment', scope: 'Global' },
    { keys: ['Ctrl / ⌘', 'K'], action: 'Focus Collections search', scope: 'Global' },
    { keys: ['Enter'], action: 'Send active HTTP request', scope: 'URL Bar' },
    { keys: ['{{'], action: 'Open environment variable suggestions', scope: 'Request Inputs' },
    { keys: ['↑', '↓', 'Tab / Enter'], action: 'Navigate & insert variable suggestion', scope: 'Autocomplete' },
    { keys: ['Esc'], action: 'Close modal, menu, or clear search', scope: 'Global' }
  ];

  let storageInfo: StorageInfo | null = null;
  let clearHistoryModalOpen = false;
  let clearingHistory = false;
  let copiedPath = false;

  $: sectionMeta = sectionTitles[$activeSettingsSection];
  $: totalRequestsCount = $collections.reduce((sum, col) => sum + col.requests.length, 0);

  /**
   * Loads local SQLite database path and file size metadata from Tauri.
   * @returns {Promise<void>}
   */
  async function loadStorageInfo(): Promise<void> {
    storageInfo = await getStorageInfo().catch(() => null);
  }

  onMount(() => {
    void loadStorageInfo();
  });

  $: if ($activeSettingsSection === 'data') {
    void loadStorageInfo();
  }

  /**
   * Resets all settings to defaults and displays a confirmation toast.
   * @returns {void}
   */
  function handleResetDefaults(): void {
    resetSettings();
    showToast({
      title: 'Settings reset to defaults',
      variant: 'info',
      durationMs: 2500
    });
  }

  /**
   * Clears all saved request history from SQLite and refreshes storage stats.
   * @returns {Promise<void>}
   */
  async function handleConfirmClearHistory(): Promise<void> {
    if (clearingHistory) return;
    clearingHistory = true;
    try {
      await clearAllHistory();
      clearHistoryModalOpen = false;
      await loadStorageInfo();
      showToast({
        title: 'Request history cleared',
        variant: 'success',
        durationMs: 2500
      });
    } finally {
      clearingHistory = false;
    }
  }

  /**
   * Updates the maximum number of history records to load and refreshes the history list.
   * @param {number} limit - New history fetch limit.
   * @returns {Promise<void>}
   */
  async function handleHistoryLimitChange(limit: number): Promise<void> {
    updateSettings({ historyLimit: limit });
    if (isTauri()) {
      const hist = await getHistory(limit).catch(() => null);
      if (hist) historyItems.set(hist);
    }
  }

  /**
   * Copies the local SQLite database file path to the system clipboard.
   * @returns {Promise<void>}
   */
  async function copyDbPath(): Promise<void> {
    if (!storageInfo?.dbPath) return;
    await navigator.clipboard.writeText(storageInfo.dbPath);
    copiedPath = true;
    setTimeout(() => (copiedPath = false), 1500);
  }
</script>

<section class="flex-1 flex flex-col min-h-0 bg-bg-main">
  <!-- Settings Header Bar -->
  <div class="px-5 py-3 bg-bg-surface border-b border-border flex flex-wrap items-center justify-between gap-3 shrink-0">
    <div class="flex items-center gap-2.5 min-w-0">
      <div class="w-8 h-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center shrink-0">
        <Icon name="settings" size={16} />
      </div>
      <div class="min-w-0">
        <h1 class="text-[15px] font-semibold text-text-main truncate">{sectionMeta.title}</h1>
        <p class="text-[11px] text-text-muted truncate">{sectionMeta.subtitle}</p>
      </div>
    </div>

    <div class="flex items-center gap-2 shrink-0">
      <button
        type="button"
        on:click={handleResetDefaults}
        class="btn-chip text-text-secondary hover:text-text-main"
      >
        <Icon name="refresh" size={13} />
        <span>Reset Defaults</span>
      </button>
      <IconButton
        icon="x"
        size={15}
        title="Close Settings"
        on:click={closeSettingsView}
      />
    </div>
  </div>

  <!-- Settings Body -->
  <div class="flex-1 overflow-y-auto p-5">
    <div class="max-w-2xl space-y-4">
      {#if $activeSettingsSection === 'general'}
        <div class="config-card py-1">
          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">Theme</div>
              <div class="text-[12px] text-text-muted">
                Choose Light, Dark, or follow your OS color scheme automatically.
              </div>
            </div>
            <div class="segmented-group">
              {#each ['system', 'light', 'dark'] as mode}
                <button
                  type="button"
                  on:click={() => updateSettings({ theme: mode as ThemePreference })}
                  class="segmented-btn capitalize {$appSettings.theme === mode ? 'segmented-btn-active' : ''}"
                >
                  {mode}
                </button>
              {/each}
            </div>
          </div>

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">Default Response Format</div>
              <div class="text-[12px] text-text-muted">
                Initial view mode when inspecting HTTP response bodies.
              </div>
            </div>
            <div class="segmented-group">
              {#each ['pretty', 'raw'] as fmt}
                <button
                  type="button"
                  on:click={() => updateSettings({ defaultResponseFormat: fmt as 'pretty' | 'raw' })}
                  class="segmented-btn capitalize {$appSettings.defaultResponseFormat === fmt ? 'segmented-btn-active' : ''}"
                >
                  {fmt}
                </button>
              {/each}
            </div>
          </div>

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">Wrap Response Lines</div>
              <div class="text-[12px] text-text-muted">
                Automatically wrap long response lines instead of scrolling horizontally.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={$appSettings.wrapResponseLines}
              aria-label="Wrap response lines"
              on:click={() => updateSettings({ wrapResponseLines: !$appSettings.wrapResponseLines })}
              class="toggle-switch {$appSettings.wrapResponseLines ? 'toggle-switch-on' : ''}"
            >
              <span class="toggle-thumb {$appSettings.wrapResponseLines ? 'toggle-thumb-on' : ''}"></span>
            </button>
          </div>

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">Response Font Size</div>
              <div class="text-[12px] text-text-muted">
                Monospace font size for the JSON and raw response viewer.
              </div>
            </div>
            <div class="segmented-group">
              {#each fontSizeOptions as size}
                <button
                  type="button"
                  on:click={() => updateSettings({ editorFontSize: size })}
                  class="segmented-btn font-mono {$appSettings.editorFontSize === size ? 'segmented-btn-active' : ''}"
                >
                  {size}px
                </button>
              {/each}
            </div>
          </div>
        </div>
      {:else if $activeSettingsSection === 'request'}
        <div class="config-card py-1">
          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <label for="setting-timeout" class="text-[13px] font-medium text-text-main block">
                Request Timeout (ms)
              </label>
              <div class="text-[12px] text-text-muted">
                Abort requests that take longer than this duration. Set <code class="font-mono">0</code> for no timeout.
              </div>
            </div>
            <div class="flex flex-col items-end gap-1.5">
              <div class="input-box w-36 py-1">
                <input
                  id="setting-timeout"
                  type="number"
                  min="0"
                  max="600000"
                  step="1000"
                  value={$appSettings.timeoutMs}
                  on:change={(e) => updateSettings({ timeoutMs: Number(e.currentTarget.value) })}
                  class="input-base w-full font-mono text-[12px] text-right"
                />
                <span class="text-[11px] text-text-muted">ms</span>
              </div>
              <div class="flex items-center gap-1">
                {#each timeoutPresets as preset}
                  <button
                    type="button"
                    on:click={() => updateSettings({ timeoutMs: preset.value })}
                    class="px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer transition-colors {$appSettings.timeoutMs === preset.value ? 'border-primary bg-primary-subtle text-primary font-semibold' : 'border-border text-text-muted hover:text-text-main'}"
                  >
                    {preset.label}
                  </button>
                {/each}
              </div>
            </div>
          </div>

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">SSL Certificate Verification</div>
              <div class="text-[12px] text-text-muted">
                Verify TLS/SSL certificates on HTTPS requests. Disable only for local self-signed servers.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={$appSettings.verifySsl}
              aria-label="Verify SSL certificates"
              on:click={() => updateSettings({ verifySsl: !$appSettings.verifySsl })}
              class="toggle-switch {$appSettings.verifySsl ? 'toggle-switch-on' : ''}"
            >
              <span class="toggle-thumb {$appSettings.verifySsl ? 'toggle-thumb-on' : ''}"></span>
            </button>
          </div>

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">Follow Redirects</div>
              <div class="text-[12px] text-text-muted">
                Automatically follow HTTP 3xx redirect responses.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={$appSettings.followRedirects}
              aria-label="Follow redirects"
              on:click={() => updateSettings({ followRedirects: !$appSettings.followRedirects })}
              class="toggle-switch {$appSettings.followRedirects ? 'toggle-switch-on' : ''}"
            >
              <span class="toggle-thumb {$appSettings.followRedirects ? 'toggle-thumb-on' : ''}"></span>
            </button>
          </div>

          {#if $appSettings.followRedirects}
            <div class="setting-row">
              <div class="min-w-0 flex-1">
                <label for="setting-max-redirects" class="text-[13px] font-medium text-text-main block">
                  Max Redirects
                </label>
                <div class="text-[12px] text-text-muted">
                  Maximum number of consecutive redirects allowed per request (1–50).
                </div>
              </div>
              <div class="input-box w-24 py-1">
                <input
                  id="setting-max-redirects"
                  type="number"
                  min="1"
                  max="50"
                  value={$appSettings.maxRedirects}
                  on:change={(e) => updateSettings({ maxRedirects: Number(e.currentTarget.value) })}
                  class="input-base w-full font-mono text-[12px] text-right"
                />
              </div>
            </div>
          {/if}

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <label for="setting-user-agent" class="text-[13px] font-medium text-text-main block">
                Default User-Agent
              </label>
              <div class="text-[12px] text-text-muted">
                Sent automatically unless overridden by an explicit <code class="font-mono">User-Agent</code> header.
              </div>
            </div>
            <div class="input-box w-56 py-1">
              <input
                id="setting-user-agent"
                type="text"
                value={$appSettings.userAgent}
                on:input={(e) => updateSettings({ userAgent: e.currentTarget.value })}
                placeholder={`TireqX/${APP_VERSION}`}
                class="input-base w-full font-mono text-[12px]"
              />
            </div>
          </div>

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">Save Request History</div>
              <div class="text-[12px] text-text-muted">
                Record sent requests and responses in local SQLite history.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={$appSettings.saveHistory}
              aria-label="Save request history"
              on:click={() => updateSettings({ saveHistory: !$appSettings.saveHistory })}
              class="toggle-switch {$appSettings.saveHistory ? 'toggle-switch-on' : ''}"
            >
              <span class="toggle-thumb {$appSettings.saveHistory ? 'toggle-thumb-on' : ''}"></span>
            </button>
          </div>

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">History Fetch Limit</div>
              <div class="text-[12px] text-text-muted">
                Maximum number of recent history entries displayed in the History panel.
              </div>
            </div>
            <div class="segmented-group">
              {#each historyLimitOptions as limit}
                <button
                  type="button"
                  on:click={() => void handleHistoryLimitChange(limit)}
                  class="segmented-btn font-mono {$appSettings.historyLimit === limit ? 'segmented-btn-active' : ''}"
                >
                  {limit}
                </button>
              {/each}
            </div>
          </div>
        </div>
      {:else if $activeSettingsSection === 'shortcuts'}
        <div class="kv-table-wrap">
          <table class="w-full border-collapse text-[12px]">
            <thead>
              <tr class="kv-thead-row">
                <th class="text-left py-2 px-3">ACTION</th>
                <th class="w-32 text-left py-2 px-3">SCOPE</th>
                <th class="w-44 text-right py-2 px-3">SHORTCUT</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              {#each shortcutList as item}
                <tr class="kv-row">
                  <td class="py-2.5 px-3 text-text-main font-medium">{item.action}</td>
                  <td class="py-2.5 px-3 text-text-muted">{item.scope}</td>
                  <td class="py-2.5 px-3 text-right">
                    <div class="inline-flex items-center gap-1 justify-end">
                      {#each item.keys as key, idx}
                        {#if idx > 0}
                          <span class="text-text-muted text-[10px]">+</span>
                        {/if}
                        <span class="kbd-badge">{key}</span>
                      {/each}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else if $activeSettingsSection === 'data'}
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="config-card py-3">
            <div class="text-[11px] text-text-muted">Collections</div>
            <div class="text-[20px] font-semibold font-mono text-text-main mt-0.5">
              {$collections.length}
            </div>
          </div>
          <div class="config-card py-3">
            <div class="text-[11px] text-text-muted">Saved Requests</div>
            <div class="text-[20px] font-semibold font-mono text-text-main mt-0.5">
              {totalRequestsCount}
            </div>
          </div>
          <div class="config-card py-3">
            <div class="text-[11px] text-text-muted">Environments</div>
            <div class="text-[20px] font-semibold font-mono text-text-main mt-0.5">
              {$environments.length}
            </div>
          </div>
          <div class="config-card py-3">
            <div class="text-[11px] text-text-muted">History Entries</div>
            <div class="text-[20px] font-semibold font-mono text-text-main mt-0.5">
              {$historyItems.length}
            </div>
          </div>
        </div>

        <div class="config-card py-1">
          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">Local SQLite Database</div>
              <div class="text-[11px] font-mono text-text-muted break-all mt-0.5">
                {storageInfo ? storageInfo.dbPath : 'Available in Tauri desktop runtime'}
              </div>
            </div>
            {#if storageInfo}
              <div class="flex items-center gap-2 shrink-0">
                <span class="kbd-badge">{formatBytes(storageInfo.dbSizeBytes)}</span>
                <button
                  type="button"
                  on:click={() => void copyDbPath()}
                  class="btn-chip text-text-secondary hover:text-text-main"
                >
                  <Icon name={copiedPath ? 'check' : 'copy'} size={12} className={copiedPath ? 'text-emerald-600' : ''} />
                  <span>{copiedPath ? 'Copied' : 'Copy Path'}</span>
                </button>
              </div>
            {/if}
          </div>

          <div class="setting-row">
            <div class="min-w-0 flex-1">
              <div class="text-[13px] font-medium text-text-main">Clear Request History</div>
              <div class="text-[12px] text-text-muted">
                Permanently remove all recorded request execution history from SQLite.
              </div>
            </div>
            <button
              type="button"
              disabled={$historyItems.length === 0}
              on:click={() => (clearHistoryModalOpen = true)}
              class="btn-chip text-red-500 border-red-500/30 hover:bg-red-500/10 disabled:opacity-50"
            >
              <Icon name="trash" size={13} />
              <span>Clear History</span>
            </button>
          </div>
        </div>
      {/if}
    </div>
  </div>
</section>

<Modal bind:open={clearHistoryModalOpen} title="Clear Request History">
  <p class="text-[13px] text-text-secondary leading-relaxed">
    Are you sure you want to delete all <span class="font-semibold text-text-main">{$historyItems.length}</span> recorded history entries? This action cannot be undone.
  </p>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (clearHistoryModalOpen = false)}
      disabled={clearingHistory}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="button"
      on:click={() => void handleConfirmClearHistory()}
      disabled={clearingHistory}
      class="bg-red-600 hover:bg-red-700 text-white rounded-lg py-1.5 px-4 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-60"
    >
      {clearingHistory ? 'Clearing...' : 'Clear History'}
    </button>
  </svelte:fragment>
</Modal>
