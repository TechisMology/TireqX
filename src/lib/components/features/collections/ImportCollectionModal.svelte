<script lang="ts">
  import Modal from '$lib/components/ui/Modal.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import type { CollectionWithRequests } from '$lib/services/tauri';
  import { importCollectionData, openCurlInNewTab } from '$lib/stores/requests';
  import { showToast } from '$lib/stores/toast';
  import {
    parseCollectionImport,
    type ImportedCollectionData
  } from '$lib/utils/collectionImport';
  import { isCurlCommand, parseCurlCommand, type ParsedCurlRequest } from '$lib/utils/curlImport';

  export let open = false;
  export let onImported: ((col: CollectionWithRequests) => void) | undefined = undefined;

  let mode: 'file' | 'paste' | 'curl' = 'file';
  let fileInputEl: HTMLInputElement | undefined;
  let selectedFileName = '';
  let rawJson = '';
  let rawCurl = '';
  let collectionName = '';
  let parsed: ImportedCollectionData | null = null;
  let parsedCurl: ParsedCurlRequest | null = null;
  let parseError: string | null = null;
  let importing = false;

  $: if (!open) {
    selectedFileName = '';
    rawJson = '';
    rawCurl = '';
    collectionName = '';
    parsed = null;
    parsedCurl = null;
    parseError = null;
    mode = 'file';
  }

  /**
   * Parses a pasted cURL command into a live preview.
   * @param {string} text - Raw cURL command string.
   * @returns {void}
   */
  function applyRawCurl(text: string): void {
    rawCurl = text;
    if (!text.trim()) {
      parsedCurl = null;
      parseError = null;
      return;
    }

    try {
      parsedCurl = parseCurlCommand(text);
      parseError = null;
    } catch (err) {
      parsedCurl = null;
      parseError = err instanceof Error ? err.message : String(err);
    }
  }

  /**
   * Opens the parsed cURL command directly in a new workspace request tab.
   * @returns {void}
   */
  function handleOpenCurlTab(): void {
    if (!parsedCurl) return;
    openCurlInNewTab(parsedCurl);
    const label = `${parsedCurl.method} ${parsedCurl.url}`;
    open = false;
    showToast({
      title: 'Imported cURL to new tab',
      message: label,
      variant: 'success'
    });
  }

  /**
   * Parses raw JSON text into a collection preview and sets default collection name.
   * @param {string} text - Raw JSON string from file or paste input.
   * @returns {void}
   */
  function applyRawJson(text: string): void {
    rawJson = text;
    if (!text.trim()) {
      parsed = null;
      parseError = null;
      collectionName = '';
      return;
    }

    // Automatically switch to cURL mode if user pastes a cURL command into Paste JSON.
    if (isCurlCommand(text)) {
      mode = 'curl';
      parsed = null;
      applyRawCurl(text);
      return;
    }

    try {
      const result = parseCollectionImport(text);
      parsed = result;
      collectionName = result.name;
      parseError = null;
    } catch (err) {
      parsed = null;
      parseError = err instanceof Error ? err.message : String(err);
    }
  }

  /**
   * Reads a selected `.json` file into memory and parses it for import preview.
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
   * Persists the parsed collection and requests, closes the modal, and shows a success toast.
   * @returns {Promise<void>}
   */
  async function handleImport(): Promise<void> {
    if (!parsed || importing) return;
    importing = true;
    parseError = null;

    try {
      const created = await importCollectionData({
        ...parsed,
        name: collectionName.trim() || parsed.name
      });
      open = false;
      onImported?.(created);
      showToast({
        title: `Imported "${created.name}"`,
        message: `${created.requests.length} request${created.requests.length === 1 ? '' : 's'} (${parsed.formatLabel})`,
        variant: 'success'
      });
    } catch (err) {
      parseError = err instanceof Error ? err.message : String(err);
    } finally {
      importing = false;
    }
  }
</script>

<Modal bind:open title="Import Collection or cURL" maxWidthClass="max-w-lg">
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
        <button
          type="button"
          on:click={() => {
            mode = 'curl';
            parseError = null;
          }}
          class="segmented-btn {mode === 'curl' ? 'segmented-btn-active' : ''}"
        >
          Paste cURL
        </button>
      </div>

      <span class="text-[11px] text-text-muted">Postman v2.1, TireqX, &amp; cURL</span>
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
          {selectedFileName || 'Click to choose a .json collection file'}
        </span>
        <span class="text-[11px] text-text-muted">
          Postman Collection v2.1 or TireqX Export JSON
        </span>
      </button>
    {:else if mode === 'paste'}
      <textarea
        value={rawJson}
        on:input={(e) => applyRawJson(e.currentTarget.value)}
        placeholder="Paste Postman v2.1 JSON, TireqX JSON, or a cURL command..."
        class="w-full h-36 p-3 rounded-lg border border-border bg-bg-main font-mono text-[12px] text-text-main outline-none focus:border-primary resize-y"
      ></textarea>
    {:else}
      <textarea
        value={rawCurl}
        on:input={(e) => applyRawCurl(e.currentTarget.value)}
        placeholder={'curl -X POST "https://api.example.com/v1/orders" -H "Authorization: Bearer token" -d \'{"qty":2}\''}
        class="w-full h-36 p-3 rounded-lg border border-border bg-bg-main font-mono text-[12px] text-text-main outline-none focus:border-primary resize-y"
      ></textarea>
    {/if}

    {#if parseError}
      <p class="font-mono text-[12px] text-red-500 break-words">{parseError}</p>
    {/if}

    {#if mode === 'curl' && parsedCurl}
      <div class="config-card space-y-2.5 bg-bg-main">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            cURL Preview
          </span>
          <span class="kbd-badge">cURL</span>
        </div>

        <div class="flex items-center gap-2 px-2.5 py-2 rounded-md border border-border bg-bg-surface text-[12px]">
          <MethodBadge method={parsedCurl.method} size="xs" fixedWidth />
          <span class="font-mono text-text-main truncate">{parsedCurl.url}</span>
        </div>

        <div class="flex flex-wrap gap-2 text-[11px] text-text-secondary">
          <span class="kbd-badge">{parsedCurl.headers.length} headers</span>
          <span class="kbd-badge">{parsedCurl.params.length} params</span>
          <span class="kbd-badge">Auth: {parsedCurl.auth.authType}</span>
          <span class="kbd-badge">Body: {parsedCurl.bodyType}</span>
        </div>
      </div>
    {/if}

    {#if mode !== 'curl' && parsed}
      <div class="config-card space-y-3 bg-bg-main">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
            Import Preview
          </span>
          <span class="kbd-badge">{parsed.formatLabel}</span>
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="import-col-name" class="text-[12px] font-medium text-text-secondary">
            Collection Name
          </label>
          <div class="input-box">
            <Icon name="folder" size={14} className="text-text-muted shrink-0" />
            <input
              id="import-col-name"
              type="text"
              bind:value={collectionName}
              placeholder="Collection name..."
              class="input-base w-full text-[13px]"
            />
          </div>
        </div>

        <div class="space-y-1">
          <div class="text-[11px] text-text-muted">
            {parsed.requests.length} request{parsed.requests.length === 1 ? '' : 's'} will be imported:
          </div>

          {#if parsed.requests.length > 0}
            <div class="max-h-32 overflow-y-auto rounded-md border border-border bg-bg-surface divide-y divide-border/70">
              {#each parsed.requests.slice(0, 6) as req}
                <div class="flex items-center gap-2 px-2.5 py-1.5 text-[12px]">
                  <MethodBadge method={req.method} size="xs" fixedWidth />
                  <span class="font-medium text-text-main truncate">{req.name}</span>
                  <span class="font-mono text-[11px] text-text-muted truncate ml-auto">
                    {req.url}
                  </span>
                </div>
              {/each}
              {#if parsed.requests.length > 6}
                <div class="px-2.5 py-1 text-[11px] text-text-muted text-center">
                  +{parsed.requests.length - 6} more requests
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
    {#if mode === 'curl'}
      <button
        type="button"
        on:click={handleOpenCurlTab}
        disabled={!parsedCurl}
        class="btn-primary text-[12px] py-1.5 px-4 disabled:opacity-60"
      >
        <Icon name="import" size={13} />
        <span>Open in New Tab</span>
      </button>
    {:else}
      <button
        type="button"
        on:click={() => void handleImport()}
        disabled={!parsed || importing}
        class="btn-primary text-[12px] py-1.5 px-4 disabled:opacity-60"
      >
        <Icon name="import" size={13} />
        <span>{importing ? 'Importing...' : 'Import'}</span>
      </button>
    {/if}
  </svelte:fragment>
</Modal>
