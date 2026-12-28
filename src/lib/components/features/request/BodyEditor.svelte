<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import Select from '$lib/components/ui/Select.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import VariableInput from '$lib/components/ui/VariableInput.svelte';
  import KeyValueTable, { type KeyValueRow } from './KeyValueTable.svelte';
  import FormDataTable from './FormDataTable.svelte';
  import {
    BODY_TYPES,
    RAW_CONTENT_TYPES,
    activeTab,
    emptyFormDataRow,
    updateActiveTab
  } from '$lib/stores/requests';
  import type { BodyType } from '$lib/services/tauri';
  import { formatFileSize, readFileAsBase64 } from '$lib/utils/file';

  let binaryInputEl: HTMLInputElement;
  let jsonError: string | null = null;

  $: bodyType = $activeTab?.bodyType ?? 'none';

  $: {
    if (bodyType === 'json' && ($activeTab?.bodyContent ?? '').trim()) {
      try {
        JSON.parse($activeTab?.bodyContent ?? '');
        jsonError = null;
      } catch (e) {
        jsonError = e instanceof Error ? e.message : 'Invalid JSON';
      }
    } else {
      jsonError = null;
    }
  }

  /**
   * Pretty-prints the current JSON body content with 2-space indentation.
   * @returns {void}
   */
  function formatJsonBody(): void {
    const raw = $activeTab?.bodyContent ?? '';
    if (!raw.trim()) return;
    try {
      const formatted = JSON.stringify(JSON.parse(raw), null, 2);
      updateActiveTab({ bodyContent: formatted });
    } catch {
      // Keep current content if invalid JSON
    }
  }

  /**
   * Appends a new enabled row to the multipart form-data table.
   * @returns {void}
   */
  function addFormDataRow(): void {
    if (!$activeTab) return;
    updateActiveTab({
      formData: [...$activeTab.formData, emptyFormDataRow(true)]
    });
  }

  /**
   * Appends a new enabled key-value row to the URL-encoded form table.
   * @returns {void}
   */
  function addUrlEncodedRow(): void {
    if (!$activeTab) return;
    const next: KeyValueRow[] = [
      ...$activeTab.urlEncoded,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        enabled: true,
        key: '',
        value: '',
        description: ''
      }
    ];
    updateActiveTab({ urlEncoded: next });
  }

  /**
   * Reads the selected binary file into Base64 and stores its metadata on the active tab.
   * @param {Event} e - Change event emitted by the hidden file input.
   * @returns {Promise<void>}
   */
  async function handleBinaryFileSelect(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const fileBase64 = await readFileAsBase64(file);
    updateActiveTab({
      binaryFile: {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        fileBase64
      }
    });
    input.value = '';
  }
</script>

<div class="flex flex-wrap items-center justify-between gap-2 mb-3">
  <div class="flex flex-wrap items-center gap-2">
    <span class="font-semibold text-text-main text-[13px]">Request Body</span>
    <div class="segmented-group ml-1">
      {#each BODY_TYPES as bt}
        <button
          type="button"
          on:click={() => updateActiveTab({ bodyType: bt.id as BodyType })}
          class="segmented-btn {bodyType === bt.id ? 'segmented-btn-active' : ''}"
        >
          {bt.label}
        </button>
      {/each}
    </div>
  </div>

  {#if bodyType === 'json'}
    <div class="flex items-center gap-2">
      {#if jsonError}
        <span class="text-[11px] text-red-500 font-mono truncate max-w-[220px]" title={jsonError}>
          Invalid JSON
        </span>
      {/if}
      <button
        type="button"
        on:click={formatJsonBody}
        disabled={!!jsonError || !($activeTab?.bodyContent ?? '').trim()}
        class="btn-chip py-0.5 text-[11px] disabled:opacity-50"
      >
        <Icon name="code" size={12} className="text-text-secondary" />
        <span>Beautify</span>
      </button>
    </div>
  {:else if bodyType === 'raw'}
    <Select
      value={$activeTab?.rawContentType ?? 'text/plain'}
      options={RAW_CONTENT_TYPES.map((rt) => ({ value: rt.id, label: rt.label }))}
      onChange={(val) => updateActiveTab({ rawContentType: val })}
      size="sm"
      className="!w-auto min-w-[130px]"
    />
  {:else if bodyType === 'form-data'}
    <button
      type="button"
      on:click={addFormDataRow}
      class="btn-chip py-0.5 px-2 text-text-secondary hover:text-text-main"
    >
      <Icon name="plus" size={13} />
      <span>Add Field</span>
    </button>
  {:else if bodyType === 'x-www-form-urlencoded'}
    <button
      type="button"
      on:click={addUrlEncodedRow}
      class="btn-chip py-0.5 px-2 text-text-secondary hover:text-text-main"
    >
      <Icon name="plus" size={13} />
      <span>Add Field</span>
    </button>
  {/if}
</div>

{#if bodyType === 'none'}
  <div class="empty-dashed-box">
    This request does not have a body. Select JSON, form-data, x-www-form-urlencoded, raw, or binary above.
  </div>
{:else if bodyType === 'json' || bodyType === 'raw'}
  <VariableInput
    multiline
    value={$activeTab?.bodyContent ?? ''}
    onInput={(val) => updateActiveTab({ bodyContent: val })}
    placeholder={bodyType === 'json' ? '{\n  "key": "value"\n}' : 'Enter raw request body...'}
    className="w-full h-44 p-3 rounded-lg border border-border bg-bg-surface font-mono text-[13px] text-text-main outline-none focus:border-primary resize-y"
  />
{:else if bodyType === 'form-data'}
  <FormDataTable
    rows={$activeTab?.formData ?? []}
    onChange={(next) => updateActiveTab({ formData: next })}
  />
{:else if bodyType === 'x-www-form-urlencoded'}
  <KeyValueTable
    rows={$activeTab?.urlEncoded ?? []}
    onChange={(next) => updateActiveTab({ urlEncoded: next })}
  />
{:else if bodyType === 'binary'}
  <input
    bind:this={binaryInputEl}
    type="file"
    class="hidden"
    on:change={handleBinaryFileSelect}
  />

  {#if $activeTab?.binaryFile}
    <div class="config-card flex items-center justify-between gap-3">
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-9 h-9 rounded-lg bg-primary-subtle text-primary flex items-center justify-center shrink-0">
          <Icon name="file" size={18} />
        </div>
        <div class="min-w-0">
          <div class="text-[13px] font-medium text-text-main truncate">
            {$activeTab.binaryFile.fileName}
          </div>
          <div class="text-[11px] text-text-muted font-mono">
            {$activeTab.binaryFile.mimeType} · {formatFileSize($activeTab.binaryFile.fileSize)}
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button
          type="button"
          on:click={() => binaryInputEl?.click()}
          class="btn-chip"
        >
          Change File
        </button>
        <IconButton
          icon="trash"
          size={14}
          title="Remove file"
          className="text-text-muted hover:text-red-500"
          on:click={() => updateActiveTab({ binaryFile: null })}
        />
      </div>
    </div>
  {:else}
    <button
      type="button"
      on:click={() => binaryInputEl?.click()}
      class="w-full border border-dashed border-border hover:border-primary rounded-lg p-6 flex flex-col items-center justify-center gap-2 text-text-muted hover:text-text-main bg-bg-surface cursor-pointer transition-colors"
    >
      <Icon name="upload" size={22} className="text-text-secondary" />
      <span class="text-[12px] font-medium">Click to select a binary file to upload</span>
    </button>
  {/if}
{/if}
