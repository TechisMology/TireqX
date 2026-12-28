<script context="module" lang="ts">
  import type { EnvironmentVar } from '$lib/services/tauri';

  export interface ExportEnvironmentTarget {
    id?: string;
    name: string;
    variables: EnvironmentVar[];
  }
</script>

<script lang="ts">
  import Modal from '$lib/components/ui/Modal.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { isTauri, saveExportFile } from '$lib/services/tauri';
  import { showToast } from '$lib/stores/toast';
  import {
    buildEnvironmentExportFileName,
    serializeEnvironmentExport,
    type EnvironmentExportFormat
  } from '$lib/utils/environmentTransfer';

  export let open = false;
  export let target: ExportEnvironmentTarget | null = null;

  let format: EnvironmentExportFormat = 'tireqx-env';
  let includeSecrets = false;
  let copied = false;
  let saving = false;
  let saveError: string | null = null;
  let lastTargetKey: string | null = null;

  $: targetKey = target ? `${target.id ?? ''}:${target.name}` : null;

  $: if (open && target && targetKey !== lastTargetKey) {
    lastTargetKey = targetKey;
    includeSecrets = false;
    saveError = null;
    copied = false;
  }

  $: if (!open) {
    lastTargetKey = null;
  }

  $: nonEmptyVars = (target?.variables ?? []).filter((v) => v.key.trim() !== '' || v.value !== '');
  $: secretCount = nonEmptyVars.filter((v) => v.secret).length;
  $: fileName = target ? buildEnvironmentExportFileName(target.name, format) : 'environment.json';
  $: exportJson = target
    ? serializeEnvironmentExport(target, format, { includeSecrets })
    : '';

  /**
   * Switches the active environment export schema format and clears prior errors.
   * @param {EnvironmentExportFormat} next - Target export schema format.
   * @returns {void}
   */
  function selectFormat(next: EnvironmentExportFormat): void {
    format = next;
    saveError = null;
  }

  /**
   * Copies the serialized environment JSON to the system clipboard.
   * @returns {Promise<void>}
   */
  async function handleCopy(): Promise<void> {
    if (!exportJson) return;
    await navigator.clipboard.writeText(exportJson);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  /**
   * Saves the exported environment JSON file to Downloads (or triggers browser download) and notifies the user.
   * @returns {Promise<void>}
   */
  async function handleSaveFile(): Promise<void> {
    if (!target || !exportJson || saving) return;
    saving = true;
    saveError = null;

    try {
      let savedLocation: string;
      if (isTauri()) {
        savedLocation = await saveExportFile(fileName, exportJson);
      } else {
        const blob = new Blob([exportJson], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
        savedLocation = fileName;
      }

      open = false;
      showToast({
        title: `Exported "${target.name}"`,
        message: savedLocation,
        variant: 'success'
      });
    } catch (err) {
      saveError = err instanceof Error ? err.message : String(err);
    } finally {
      saving = false;
    }
  }
</script>

<Modal bind:open title="Export Environment" maxWidthClass="max-w-lg">
  {#if target}
    <div class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-[13px] font-semibold text-text-main truncate">{target.name}</div>
          <div class="text-[11px] text-text-muted">
            {nonEmptyVars.length} variable{nonEmptyVars.length === 1 ? '' : 's'}
            {#if secretCount > 0}
              · {secretCount} secret{secretCount === 1 ? '' : 's'}
            {/if}
          </div>
        </div>

        <div class="segmented-group">
          <button
            type="button"
            on:click={() => selectFormat('tireqx-env')}
            class="segmented-btn {format === 'tireqx-env' ? 'segmented-btn-active' : ''}"
          >
            TireqX JSON
          </button>
          <button
            type="button"
            on:click={() => selectFormat('postman-env')}
            class="segmented-btn {format === 'postman-env' ? 'segmented-btn-active' : ''}"
          >
            Postman Env
          </button>
        </div>
      </div>

      {#if secretCount > 0}
        <div class="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-border bg-bg-main">
          <div class="min-w-0">
            <div class="text-[12px] font-medium text-text-main flex items-center gap-1.5">
              <Icon name="lock" size={12} className="text-text-secondary shrink-0" />
              <span>Include secret values</span>
            </div>
            <p class="text-[11px] mt-0.5 {includeSecrets ? 'text-amber-600' : 'text-text-muted'}">
              {#if includeSecrets}
                Secret values will be written in plain text inside the exported JSON.
              {:else}
                {secretCount} secret variable{secretCount === 1 ? '' : 's'} will be exported with empty values for safe sharing.
              {/if}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={includeSecrets}
            aria-label="Include secret values in export"
            on:click={() => (includeSecrets = !includeSecrets)}
            class="toggle-switch {includeSecrets ? 'toggle-switch-on' : ''}"
          >
            <span class="toggle-thumb {includeSecrets ? 'toggle-thumb-on' : ''}"></span>
          </button>
        </div>
      {/if}

      <div class="text-[11px] font-mono text-text-muted truncate">
        File: <span class="text-text-secondary">{fileName}</span>
      </div>

      <pre class="max-h-60 overflow-auto rounded-lg border border-border bg-bg-main p-3 font-mono text-[11px] leading-relaxed text-text-main select-text">{exportJson}</pre>

      {#if saveError}
        <p class="font-mono text-[12px] text-red-500 break-words">{saveError}</p>
      {/if}
    </div>
  {/if}

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (open = false)}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Close
    </button>
    <button
      type="button"
      on:click={() => void handleCopy()}
      disabled={!exportJson}
      class="btn-chip py-1.5 px-3"
    >
      <Icon
        name={copied ? 'check' : 'copy'}
        size={13}
        className={copied ? 'text-emerald-600' : 'text-text-secondary'}
      />
      <span>{copied ? 'Copied' : 'Copy JSON'}</span>
    </button>
    <button
      type="button"
      on:click={() => void handleSaveFile()}
      disabled={saving || !exportJson}
      class="btn-primary text-[12px] py-1.5 px-4 disabled:opacity-60"
    >
      <Icon name="save" size={13} />
      <span>{saving ? 'Saving...' : 'Save to Downloads'}</span>
    </button>
  </svelte:fragment>
</Modal>
