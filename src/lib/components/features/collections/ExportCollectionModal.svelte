<script lang="ts">
  import Modal from '$lib/components/ui/Modal.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { isTauri, saveExportFile, type CollectionWithRequests } from '$lib/services/tauri';
  import { showToast } from '$lib/stores/toast';
  import {
    buildExportFileName,
    serializeCollectionExport,
    type ExportFormat
  } from '$lib/utils/collectionExport';

  export let open = false;
  export let collection: CollectionWithRequests | null = null;

  let format: ExportFormat = 'postman-v2.1';
  let copied = false;
  let saving = false;
  let saveError: string | null = null;
  let lastCollectionId: string | null = null;

  $: if (open && collection && collection.id !== lastCollectionId) {
    lastCollectionId = collection.id;
    saveError = null;
    copied = false;
  }

  $: if (!open) {
    lastCollectionId = null;
  }

  $: fileName = collection ? buildExportFileName(collection.name, format) : 'collection.json';
  $: exportJson = collection ? serializeCollectionExport(collection, format) : '';

  /**
   * Switches the active export format and clears any previous error message.
   * @param {ExportFormat} next - Target export schema format.
   * @returns {void}
   */
  function selectFormat(next: ExportFormat): void {
    format = next;
    saveError = null;
  }

  /**
   * Copies the generated export JSON to the system clipboard.
   * @returns {Promise<void>}
   */
  async function handleCopy(): Promise<void> {
    if (!exportJson) return;
    await navigator.clipboard.writeText(exportJson);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  /**
   * Saves the exported collection JSON file, closes the modal, and displays a success toast.
   * @returns {Promise<void>}
   */
  async function handleSaveFile(): Promise<void> {
    if (!collection || !exportJson || saving) return;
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
        title: `Exported "${collection.name}"`,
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

<Modal bind:open title="Export Collection" maxWidthClass="max-w-lg">
  {#if collection}
    <div class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-[13px] font-semibold text-text-main truncate">{collection.name}</div>
          <div class="text-[11px] text-text-muted">
            {collection.requests.length} request{collection.requests.length === 1 ? '' : 's'}
          </div>
        </div>

        <div class="segmented-group">
          <button
            type="button"
            on:click={() => selectFormat('postman-v2.1')}
            class="segmented-btn {format === 'postman-v2.1' ? 'segmented-btn-active' : ''}"
          >
            Postman v2.1
          </button>
          <button
            type="button"
            on:click={() => selectFormat('tireqx-json')}
            class="segmented-btn {format === 'tireqx-json' ? 'segmented-btn-active' : ''}"
          >
            TireqX JSON
          </button>
        </div>
      </div>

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
      <Icon name={copied ? 'check' : 'copy'} size={13} className={copied ? 'text-emerald-600' : 'text-text-secondary'} />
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
