<script lang="ts">
  import Modal from '$lib/components/ui/Modal.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { importEnvironmentData, importGlobalVariablesData } from '$lib/stores/requests';
  import { showToast } from '$lib/stores/toast';
  import {
    parseEnvironmentImport,
    type ImportedEnvironmentData
  } from '$lib/utils/environmentTransfer';

  export let open = false;

  let mode: 'file' | 'paste' = 'file';
  let destination: 'environment' | 'globals' = 'environment';
  let activateAfterImport = true;
  let fileInputEl: HTMLInputElement | undefined;
  let selectedFileName = '';
  let rawJson = '';
  let envName = '';
  let parsed: ImportedEnvironmentData | null = null;
  let parseError: string | null = null;
  let importing = false;

  $: if (!open) {
    selectedFileName = '';
    rawJson = '';
    envName = '';
    parsed = null;
    parseError = null;
    mode = 'file';
    destination = 'environment';
    activateAfterImport = true;
  }

  /**
   * Parses raw environment JSON text into a live preview and populates default name & target scope.
   * @param {string} text - Raw JSON content from file upload or pasted text.
   * @returns {void}
   */
  function applyRawJson(text: string): void {
    rawJson = text;
    if (!text.trim()) {
      parsed = null;
      parseError = null;
      envName = '';
      return;
    }

    try {
      const result = parseEnvironmentImport(text);
      parsed = result;
      envName = result.name;
      destination = result.sourceScope === 'globals' ? 'globals' : 'environment';
      parseError = null;
    } catch (err) {
      parsed = null;
      parseError = err instanceof Error ? err.message : String(err);
    }
  }

  /**
   * Reads a selected `.json` environment file and passes its text to `applyRawJson`.
   * @param {Event} e - Change event from the hidden file input.
   * @returns {Promise<void>}
   */
  async function handleFileSelect(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    selectedFileName = file.name;
    const text = await file.text();
    applyRawJson(text);
    input.value = '';
  }

  /**
   * Imports the parsed variables either as a new Environment or merged into Global Variables.
   * @returns {Promise<void>}
   */
  async function handleImport(): Promise<void> {
    if (!parsed || importing) return;
    importing = true;
    parseError = null;

    try {
      if (destination === 'globals') {
        await importGlobalVariablesData(parsed.variables, 'merge');
        open = false;
        showToast({
          title: 'Imported into Globals',
          message: `${parsed.variables.length} variable${parsed.variables.length === 1 ? '' : 's'} merged (${parsed.formatLabel})`,
          variant: 'success'
        });
      } else {
        const created = await importEnvironmentData(
          {
            ...parsed,
            name: envName.trim() || parsed.name
          },
          activateAfterImport
        );
        open = false;
        showToast({
          title: `Imported "${created.name}"`,
          message: `${created.variables.length} variable${created.variables.length === 1 ? '' : 's'} (${parsed.formatLabel})`,
          variant: 'success'
        });
      }
    } catch (err) {
      parseError = err instanceof Error ? err.message : String(err);
    } finally {
      importing = false;
    }
  }
</script>

<Modal bind:open title="Import Environment" maxWidthClass="max-w-lg">
  <div class="space-y-3">
    <div class="flex items-center justify-between gap-2">
      <div class="segmented-group">
        <button
          type="button"
          on:click={() => {
            mode = 'file';
            parseError = null;
          }}
          class="segmented-btn {mode === 'file' ? 'segmented-btn-active' : ''}"
        >
          JSON File
        </button>
        <button
          type="button"
          on:click={() => {
            mode = 'paste';
            parseError = null;
          }}
          class="segmented-btn {mode === 'paste' ? 'segmented-btn-active' : ''}"
        >
          Paste JSON
        </button>
      </div>

      <span class="text-[11px] text-text-muted">Postman Env, Globals, &amp; TireqX JSON</span>
    </div>

    {#if mode === 'file'}
      <input
        bind:this={fileInputEl}
        type="file"
        accept=".json,application/json"
        class="hidden"
        on:change={handleFileSelect}
      />

      <button
        type="button"
        on:click={() => fileInputEl?.click()}
        class="w-full border border-dashed border-border hover:border-primary rounded-lg p-5 flex flex-col items-center justify-center gap-1.5 text-text-muted hover:text-text-main bg-bg-main cursor-pointer transition-colors"
      >
        <Icon name="upload" size={20} className="text-text-secondary" />
        <span class="text-[12px] font-medium text-text-main">
          {selectedFileName || 'Click to choose a .json environment file'}
        </span>
        <span class="text-[11px] text-text-muted">
          Postman Environment / Globals JSON or TireqX Environment JSON
        </span>
      </button>
    {:else}
      <textarea
        value={rawJson}
        on:input={(e) => applyRawJson(e.currentTarget.value)}
        placeholder="Paste Postman Environment JSON or TireqX Environment JSON..."
        class="w-full h-36 p-3 rounded-lg border border-border bg-bg-main font-mono text-[12px] text-text-main outline-none focus:border-primary resize-y"
      ></textarea>
    {/if}

    {#if parseError}
      <p class="font-mono text-[12px] text-red-500 break-words">{parseError}</p>
    {/if}

    {#if parsed}
      <div class="config-card space-y-3 bg-bg-main">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            Import Preview
          </span>
          <span class="kbd-badge">{parsed.formatLabel}</span>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-[12px] font-medium text-text-secondary">Import Into</span>
          <div class="segmented-group">
            <button
              type="button"
              on:click={() => (destination = 'environment')}
              class="segmented-btn {destination === 'environment' ? 'segmented-btn-active' : ''}"
            >
              New Environment
            </button>
            <button
              type="button"
              on:click={() => (destination = 'globals')}
              class="segmented-btn {destination === 'globals' ? 'segmented-btn-active' : ''}"
            >
              Merge into Globals
            </button>
          </div>
        </div>

        {#if destination === 'environment'}
          <div class="flex flex-col gap-1.5">
            <label for="import-env-name" class="text-[12px] font-medium text-text-secondary">
              Environment Name
            </label>
            <div class="input-box">
              <Icon name="box" size={14} className="text-text-muted shrink-0" />
              <input
                id="import-env-name"
                type="text"
                bind:value={envName}
                placeholder="Environment name..."
                class="input-base w-full text-[13px]"
              />
            </div>
          </div>

          <div class="flex items-center justify-between gap-2">
            <span class="text-[12px] text-text-secondary">Set as active environment after import</span>
            <button
              type="button"
              role="switch"
              aria-checked={activateAfterImport}
              aria-label="Set imported environment active"
              on:click={() => (activateAfterImport = !activateAfterImport)}
              class="toggle-switch {activateAfterImport ? 'toggle-switch-on' : ''}"
            >
              <span class="toggle-thumb {activateAfterImport ? 'toggle-thumb-on' : ''}"></span>
            </button>
          </div>
        {/if}

        <div class="space-y-1">
          <div class="text-[11px] text-text-muted">
            {parsed.variables.length} variable{parsed.variables.length === 1 ? '' : 's'}
            {#if parsed.secretCount > 0}
              ({parsed.secretCount} secret{parsed.secretCount === 1 ? '' : 's'})
            {/if}
            will be imported:
          </div>

          {#if parsed.variables.length > 0}
            <div class="max-h-32 overflow-y-auto rounded-md border border-border bg-bg-surface divide-y divide-border/70">
              {#each parsed.variables.slice(0, 6) as item}
                <div class="flex items-center gap-2 px-2.5 py-1.5 text-[12px]">
                  <span class="font-mono font-medium text-text-main truncate">{item.key}</span>
                  {#if item.secret}
                    <span class="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 font-semibold shrink-0">
                      Secret
                    </span>
                  {/if}
                  <span class="font-mono text-[11px] text-text-muted truncate ml-auto">
                    {item.secret ? (item.value ? '••••••••' : '(empty)') : (item.value || '(empty)')}
                  </span>
                </div>
              {/each}
              {#if parsed.variables.length > 6}
                <div class="px-2.5 py-1 text-[11px] text-text-muted text-center">
                  +{parsed.variables.length - 6} more variables
                </div>
              {/if}
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (open = false)}
      disabled={importing}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="button"
      on:click={() => void handleImport()}
      disabled={!parsed || importing}
      class="btn-primary text-[12px] py-1.5 px-4 disabled:opacity-60"
    >
      <Icon name="import" size={13} />
      <span>{importing ? 'Importing...' : 'Import'}</span>
    </button>
  </svelte:fragment>
</Modal>
