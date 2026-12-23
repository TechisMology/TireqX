<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import {
    activeTab,
    countActiveRequestSettings,
    resetActiveRequestSettings,
    updateActiveRequestSettings
  } from '$lib/stores/requests';
  import { appSettings } from '$lib/stores/settings';

  const timeoutPresets: ReadonlyArray<{ label: string; value: number }> = [
    { label: '5s', value: 5_000 },
    { label: '15s', value: 15_000 },
    { label: '30s', value: 30_000 },
    { label: '60s', value: 60_000 },
    { label: 'No Limit', value: 0 }
  ];

  $: reqSettings = $activeTab?.settings ?? {};
  $: overrideCount = countActiveRequestSettings(reqSettings);

  $: hasCustomTimeout = reqSettings.timeoutMs !== null && reqSettings.timeoutMs !== undefined;
  $: hasCustomMaxRedirects =
    reqSettings.maxRedirects !== null && reqSettings.maxRedirects !== undefined;
  $: hasCustomUserAgent = reqSettings.userAgent !== null && reqSettings.userAgent !== undefined;
  $: effectiveFollowRedirects = reqSettings.followRedirects ?? $appSettings.followRedirects;

  /**
   * Formats a timeout duration in milliseconds into a concise label (`No Limit`, `30s`, or `500ms`).
   * @param {number} ms - Timeout duration in milliseconds.
   * @returns {string} Human-readable timeout label.
   */
  function formatTimeout(ms: number): string {
    if (ms <= 0) return 'No Limit';
    if (ms % 1000 === 0) return `${ms / 1000}s`;
    return `${ms}ms`;
  }

  /**
   * Resolves a tri-state boolean setting (`null | undefined` = inherit, `true` = on, `false` = off).
   * @param {boolean | null | undefined} val - Per-request boolean override value.
   * @returns {'inherit' | 'on' | 'off'} Active segmented button mode.
   */
  function boolMode(val: boolean | null | undefined): 'inherit' | 'on' | 'off' {
    if (val === true) return 'on';
    if (val === false) return 'off';
    return 'inherit';
  }

  /**
   * Updates a per-request tri-state boolean setting from the segmented selector.
   * @param {'verifySsl' | 'followRedirects' | 'saveHistory'} key - Target boolean setting key.
   * @param {'inherit' | 'on' | 'off'} mode - Chosen override mode.
   * @returns {void}
   */
  function setBoolSetting(
    key: 'verifySsl' | 'followRedirects' | 'saveHistory',
    mode: 'inherit' | 'on' | 'off'
  ): void {
    const nextVal = mode === 'inherit' ? null : mode === 'on';
    updateActiveRequestSettings({ [key]: nextVal });
  }
</script>

<div class="flex flex-wrap items-center justify-between gap-2 mb-3">
  <div class="flex items-center gap-2">
    <span class="font-semibold text-text-main text-[13px]">Request Settings</span>
    {#if overrideCount > 0}
      <span class="kbd-badge text-primary border-primary/30 bg-primary-subtle">
        {overrideCount} custom
      </span>
    {:else}
      <span class="text-[11px] text-text-muted">Using global App Settings</span>
    {/if}
  </div>

  <button
    type="button"
    on:click={resetActiveRequestSettings}
    disabled={overrideCount === 0}
    title="Reset all per-request overrides to inherit global App Settings"
    class="btn-chip py-0.5 text-[11px] text-text-secondary hover:text-text-main disabled:opacity-50"
  >
    <Icon name="refresh" size={12} />
    <span>Reset to Defaults</span>
  </button>
</div>

<div class="config-card py-1">
  <!-- Request Timeout -->
  <div class="setting-row">
    <div class="min-w-0 flex-1">
      <div class="text-[13px] font-medium text-text-main">Request Timeout</div>
      <div class="text-[12px] text-text-muted">
        Override the maximum wait time for this request. Set <code class="font-mono">0</code> for no timeout.
      </div>
    </div>

    <div class="flex flex-col items-end gap-1.5">
      <div class="segmented-group">
        <button
          type="button"
          on:click={() => updateActiveRequestSettings({ timeoutMs: null })}
          class="segmented-btn {!hasCustomTimeout ? 'segmented-btn-active' : ''}"
        >
          Inherit ({formatTimeout($appSettings.timeoutMs)})
        </button>
        <button
          type="button"
          on:click={() =>
            updateActiveRequestSettings({
              timeoutMs: hasCustomTimeout ? reqSettings.timeoutMs : $appSettings.timeoutMs
            })}
          class="segmented-btn {hasCustomTimeout ? 'segmented-btn-active' : ''}"
        >
          Custom
        </button>
      </div>

      {#if hasCustomTimeout}
        <div class="flex flex-wrap items-center justify-end gap-1.5">
          <div class="input-box w-32 py-1">
            <input
              type="number"
              min="0"
              max="600000"
              step="1000"
              aria-label="Custom request timeout in milliseconds"
              value={reqSettings.timeoutMs ?? 0}
              on:change={(e) =>
                updateActiveRequestSettings({ timeoutMs: Number(e.currentTarget.value) })}
              class="input-base w-full font-mono text-[12px] text-right"
            />
            <span class="text-[11px] text-text-muted">ms</span>
          </div>
          <div class="flex items-center gap-1">
            {#each timeoutPresets as preset}
              <button
                type="button"
                on:click={() => updateActiveRequestSettings({ timeoutMs: preset.value })}
                class="px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer transition-colors {reqSettings.timeoutMs ===
                preset.value
                  ? 'border-primary bg-primary-subtle text-primary font-semibold'
                  : 'border-border text-text-muted hover:text-text-main'}"
              >
                {preset.label}
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>

  <!-- SSL Verification -->
  <div class="setting-row">
    <div class="min-w-0 flex-1">
      <div class="text-[13px] font-medium text-text-main">SSL Certificate Verification</div>
      <div class="text-[12px] text-text-muted">
        Verify TLS/SSL certificates on HTTPS endpoints. Turn off for local self-signed servers.
      </div>
    </div>

    <div class="segmented-group">
      <button
        type="button"
        on:click={() => setBoolSetting('verifySsl', 'inherit')}
        class="segmented-btn {boolMode(reqSettings.verifySsl) === 'inherit'
          ? 'segmented-btn-active'
          : ''}"
      >
        Inherit ({$appSettings.verifySsl ? 'On' : 'Off'})
      </button>
      <button
        type="button"
        on:click={() => setBoolSetting('verifySsl', 'on')}
        class="segmented-btn {boolMode(reqSettings.verifySsl) === 'on'
          ? 'segmented-btn-active'
          : ''}"
      >
        On
      </button>
      <button
        type="button"
        on:click={() => setBoolSetting('verifySsl', 'off')}
        class="segmented-btn {boolMode(reqSettings.verifySsl) === 'off'
          ? 'segmented-btn-active'
          : ''}"
      >
        Off
      </button>
    </div>
  </div>

  <!-- Follow Redirects -->
  <div class="setting-row">
    <div class="min-w-0 flex-1">
      <div class="text-[13px] font-medium text-text-main">Follow Redirects</div>
      <div class="text-[12px] text-text-muted">
        Automatically follow HTTP 3xx redirect responses for this request.
      </div>
    </div>

    <div class="segmented-group">
      <button
        type="button"
        on:click={() => setBoolSetting('followRedirects', 'inherit')}
        class="segmented-btn {boolMode(reqSettings.followRedirects) === 'inherit'
          ? 'segmented-btn-active'
          : ''}"
      >
        Inherit ({$appSettings.followRedirects ? 'On' : 'Off'})
      </button>
      <button
        type="button"
        on:click={() => setBoolSetting('followRedirects', 'on')}
        class="segmented-btn {boolMode(reqSettings.followRedirects) === 'on'
          ? 'segmented-btn-active'
          : ''}"
      >
        On
      </button>
      <button
        type="button"
        on:click={() => setBoolSetting('followRedirects', 'off')}
        class="segmented-btn {boolMode(reqSettings.followRedirects) === 'off'
          ? 'segmented-btn-active'
          : ''}"
      >
        Off
      </button>
    </div>
  </div>

  <!-- Max Redirects -->
  {#if effectiveFollowRedirects}
    <div class="setting-row">
      <div class="min-w-0 flex-1">
        <div class="text-[13px] font-medium text-text-main">Max Redirects</div>
        <div class="text-[12px] text-text-muted">
          Maximum consecutive redirects allowed for this request (1–50).
        </div>
      </div>

      <div class="flex items-center gap-2">
        <div class="segmented-group">
          <button
            type="button"
            on:click={() => updateActiveRequestSettings({ maxRedirects: null })}
            class="segmented-btn {!hasCustomMaxRedirects ? 'segmented-btn-active' : ''}"
          >
            Inherit ({$appSettings.maxRedirects})
          </button>
          <button
            type="button"
            on:click={() =>
              updateActiveRequestSettings({
                maxRedirects: hasCustomMaxRedirects
                  ? reqSettings.maxRedirects
                  : $appSettings.maxRedirects
              })}
            class="segmented-btn {hasCustomMaxRedirects ? 'segmented-btn-active' : ''}"
          >
            Custom
          </button>
        </div>

        {#if hasCustomMaxRedirects}
          <div class="input-box w-20 py-1">
            <input
              type="number"
              min="1"
              max="50"
              aria-label="Custom max redirects"
              value={reqSettings.maxRedirects ?? $appSettings.maxRedirects}
              on:change={(e) =>
                updateActiveRequestSettings({ maxRedirects: Number(e.currentTarget.value) })}
              class="input-base w-full font-mono text-[12px] text-right"
            />
          </div>
        {/if}
      </div>
    </div>
  {/if}

  <!-- User-Agent -->
  <div class="setting-row">
    <div class="min-w-0 flex-1">
      <div class="text-[13px] font-medium text-text-main">User-Agent</div>
      <div class="text-[12px] text-text-muted">
        {#if hasCustomUserAgent}
          Leave empty to omit the default <code class="font-mono">User-Agent</code> header.
        {:else}
          Inherits global default:
          <code class="font-mono text-text-secondary">{$appSettings.userAgent || '(empty)'}</code>
        {/if}
      </div>
    </div>

    <div class="flex flex-col items-end gap-1.5">
      <div class="segmented-group">
        <button
          type="button"
          on:click={() => updateActiveRequestSettings({ userAgent: null })}
          class="segmented-btn {!hasCustomUserAgent ? 'segmented-btn-active' : ''}"
        >
          Inherit
        </button>
        <button
          type="button"
          on:click={() =>
            updateActiveRequestSettings({
              userAgent: hasCustomUserAgent ? reqSettings.userAgent : $appSettings.userAgent
            })}
          class="segmented-btn {hasCustomUserAgent ? 'segmented-btn-active' : ''}"
        >
          Custom
        </button>
      </div>

      {#if hasCustomUserAgent}
        <div class="input-box w-56 py-1">
          <input
            type="text"
            aria-label="Custom User-Agent header"
            value={reqSettings.userAgent ?? ''}
            on:input={(e) => updateActiveRequestSettings({ userAgent: e.currentTarget.value })}
            placeholder="Custom User-Agent..."
            class="input-base w-full font-mono text-[12px]"
          />
        </div>
      {/if}
    </div>
  </div>

  <!-- Save to History -->
  <div class="setting-row">
    <div class="min-w-0 flex-1">
      <div class="text-[13px] font-medium text-text-main">Save to History</div>
      <div class="text-[12px] text-text-muted">
        Choose whether executions of this request are recorded in local SQLite history.
      </div>
    </div>

    <div class="segmented-group">
      <button
        type="button"
        on:click={() => setBoolSetting('saveHistory', 'inherit')}
        class="segmented-btn {boolMode(reqSettings.saveHistory) === 'inherit'
          ? 'segmented-btn-active'
          : ''}"
      >
        Inherit ({$appSettings.saveHistory ? 'On' : 'Off'})
      </button>
      <button
        type="button"
        on:click={() => setBoolSetting('saveHistory', 'on')}
        class="segmented-btn {boolMode(reqSettings.saveHistory) === 'on'
          ? 'segmented-btn-active'
          : ''}"
      >
        On
      </button>
      <button
        type="button"
        on:click={() => setBoolSetting('saveHistory', 'off')}
        class="segmented-btn {boolMode(reqSettings.saveHistory) === 'off'
          ? 'segmented-btn-active'
          : ''}"
      >
        Off
      </button>
    </div>
  </div>
</div>
