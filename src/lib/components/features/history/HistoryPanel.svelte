<script lang="ts">
  import PanelHeader from '$lib/components/ui/PanelHeader.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import { clearAllHistory, historyItems, openHistoryInTab } from '$lib/stores/requests';

  /**
   * Formats a UNIX millisecond timestamp into a short HH:MM local time label.
   * @param {number} ts - Timestamp in milliseconds.
   * @returns {string} Formatted local time string.
   */
  function formatTime(ts: number): string {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
</script>

<PanelHeader title="History">
  <svelte:fragment slot="actions">
    {#if $historyItems.length > 0}
      <IconButton icon="trash" title="Clear History" on:click={clearAllHistory} />
    {/if}
  </svelte:fragment>
</PanelHeader>

{#if $historyItems.length === 0}
  <EmptyState icon="history" message="No recent requests yet." />
{:else}
  <div class="flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-1">
    {#each $historyItems as item (item.id)}
      <button
        type="button"
        on:click={() => openHistoryInTab(item)}
        class="tree-item w-full text-left flex-col items-stretch gap-1 py-2 border border-transparent hover:border-border/60"
      >
        <div class="flex items-center justify-between gap-2 w-full">
          <div class="flex items-center gap-2 min-w-0">
            <MethodBadge method={item.method} size="xs" fixedWidth />
            <span class="truncate text-text-main font-medium text-[12px]">
              {item.url.replace(/^https?:\/\//, '')}
            </span>
          </div>
          {#if item.status !== null}
            <span class="text-[10px] font-mono font-semibold shrink-0 {item.status < 400 ? 'text-emerald-600' : 'text-red-500'}">
              {item.status}
            </span>
          {:else}
            <span class="text-[10px] font-mono font-semibold shrink-0 text-red-500">ERR</span>
          {/if}
        </div>
        <div class="flex items-center justify-between text-[10px] text-text-muted pl-10">
          <span>{formatTime(item.createdAt)}</span>
          {#if item.durationMs !== null}
            <span>{item.durationMs} ms</span>
          {/if}
        </div>
      </button>
    {/each}
  </div>
{/if}
