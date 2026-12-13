<script module lang="ts">
  export interface KeyValueRow {
    id: string;
    enabled: boolean;
    key: string;
    value: string;
    description: string;
  }
</script>

<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import VariableInput from '$lib/components/ui/VariableInput.svelte';

  export let rows: KeyValueRow[] = [];
  export let onChange: ((rows: KeyValueRow[]) => void) | undefined = undefined;

  function notify(next: KeyValueRow[]) {
    const last = next[next.length - 1];
    if (!last || last.key || last.value || last.description) {
      next = [
        ...next,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          enabled: false,
          key: '',
          value: '',
          description: ''
        }
      ];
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
              placeholder="Key"
              className="kv-input font-medium font-mono"
            />
          </td>
          <td class="py-1 px-3">
            <VariableInput
              value={row.value}
              onInput={(val) => updateField(row.id, 'value', val)}
              placeholder="Value"
              className="kv-input font-mono"
            />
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
            {#if row.key || row.value || row.description}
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
