<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import VariableInput from '$lib/components/ui/VariableInput.svelte';
  import { emptyFormDataRow } from '$lib/stores/requests';
  import type { FormDataRow } from '$lib/services/tauri';
  import { formatFileSize, readFileAsBase64 } from '$lib/utils/file';

  export let rows: FormDataRow[] = [];
  export let onChange: ((rows: FormDataRow[]) => void) | undefined = undefined;

  let fileInputs: Record<string, HTMLInputElement | null> = {};

  function notify(next: FormDataRow[]) {
    const last = next[next.length - 1];
    if (!last || last.key || last.value || last.fileName || last.description) {
      next = [...next, emptyFormDataRow(false)];
    }
    rows = next;
    onChange?.(next);
  }

  function toggleRow(id: string) {
    notify(rows.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  }

  function updateField(id: string, field: 'key' | 'value' | 'description', val: string) {
    notify(
      rows.map((r) =>
        r.id === id
          ? {
              ...r,
              [field]: val,
              enabled: r.key === '' && r.value === '' && val !== '' ? true : r.enabled
            }
          : r
      )
    );
  }

  function changeFieldType(id: string, fieldType: 'text' | 'file') {
    notify(
      rows.map((r) =>
        r.id === id
          ? {
              ...r,
              fieldType,
              enabled: true
            }
          : r
      )
    );
  }

  async function handleFileSelect(id: string, e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const fileBase64 = await readFileAsBase64(file);
    notify(
      rows.map((r) =>
        r.id === id
          ? {
              ...r,
              enabled: true,
              fieldType: 'file',
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
              fileSize: file.size,
              fileBase64
            }
          : r
      )
    );
    input.value = '';
  }

  function clearFile(id: string) {
    notify(
      rows.map((r) =>
        r.id === id
          ? {
              ...r,
              fileName: '',
              mimeType: '',
              fileSize: 0,
              fileBase64: ''
            }
          : r
      )
    );
  }

  function removeRow(id: string) {
    notify(rows.filter((r) => r.id !== id));
  }
</script>

<div class="kv-table-wrap">
  <table class="w-full border-collapse">
    <thead>
      <tr class="kv-thead-row">
        <th class="w-10 text-center py-2 px-2"></th>
        <th class="w-1/4 text-left py-2 px-3">KEY</th>
        <th class="w-24 text-left py-2 px-3">TYPE</th>
        <th class="w-1/3 text-left py-2 px-3">VALUE</th>
        <th class="text-left py-2 px-3">DESCRIPTION</th>
        <th class="w-10 text-center py-2 px-2"></th>
      </tr>
    </thead>
    <tbody class="divide-y divide-border">
      {#each rows as row (row.id)}
        <tr class="kv-row">
          <td class="text-center py-2 px-2">
            <button
              type="button"
              on:click={() => toggleRow(row.id)}
              aria-label="Toggle row"
              class="w-4 h-4 mx-auto border rounded flex items-center justify-center cursor-pointer transition-colors {row.enabled ? 'border-primary bg-primary text-white' : 'border-border-strong'}"
            >
              {#if row.enabled}
                <Icon name="check" size={11} />
              {/if}
            </button>
          </td>

          <td class="py-1 px-3">
            <VariableInput
              value={row.key}
              onInput={(val) => updateField(row.id, 'key', val)}
              placeholder="Field name"
              className="kv-input font-medium font-mono"
            />
          </td>

          <td class="py-1 px-3">
            <select
              value={row.fieldType}
              on:change={(e) => changeFieldType(row.id, e.currentTarget.value as 'text' | 'file')}
              class="bg-bg-surface-subtle border border-border rounded px-1.5 py-0.5 text-[11px] font-medium text-text-main outline-none cursor-pointer"
            >
              <option value="text">Text</option>
              <option value="file">File</option>
            </select>
          </td>

          <td class="py-1 px-3">
            {#if row.fieldType === 'file'}
              <input
                bind:this={fileInputs[row.id]}
                type="file"
                class="hidden"
                on:change={(e) => handleFileSelect(row.id, e)}
              />
              <div class="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  on:click={() => fileInputs[row.id]?.click()}
                  class="flex items-center gap-1.5 px-2 py-1 rounded border border-border bg-bg-surface-subtle hover:bg-bg-main text-[12px] text-text-main cursor-pointer truncate max-w-full"
                >
                  <Icon name="upload" size={12} className="shrink-0 text-text-secondary" />
                  <span class="truncate">
                    {row.fileName ? `${row.fileName} (${formatFileSize(row.fileSize)})` : 'Select File'}
                  </span>
                </button>
                {#if row.fileName}
                  <IconButton
                    icon="x"
                    size={12}
                    title="Clear file"
                    className="w-5 h-5"
                    on:click={() => clearFile(row.id)}
                  />
                {/if}
              </div>
            {:else}
              <VariableInput
                value={row.value}
                onInput={(val) => updateField(row.id, 'value', val)}
                placeholder="Value"
                className="kv-input font-mono"
              />
            {/if}
          </td>

          <td class="py-1 px-3">
            <input
              type="text"
              value={row.description}
              on:input={(e) => updateField(row.id, 'description', e.currentTarget.value)}
              placeholder="Description"
              class="kv-input text-text-secondary"
            />
          </td>

          <td class="text-center py-1 px-2">
            {#if row.key || row.value || row.fileName || row.description}
              <IconButton
                icon="trash"
                size={14}
                on:click={() => removeRow(row.id)}
                title="Delete row"
                className="mx-auto text-text-muted hover:text-red-500"
              />
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
