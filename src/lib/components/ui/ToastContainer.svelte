<script lang="ts">
  import { fly } from 'svelte/transition';
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import { dismissToast, toasts, type ToastVariant } from '$lib/stores/toast';

  const iconClassMap: Record<ToastVariant, string> = {
    success: 'toast-icon-success',
    error: 'toast-icon-error',
    info: 'toast-icon-info'
  };

  const iconNameMap: Record<ToastVariant, string> = {
    success: 'check',
    error: 'alert-circle',
    info: 'box'
  };
</script>

{#if $toasts.length > 0}
  <div class="toast-stack" role="status" aria-live="polite">
    {#each $toasts as toast (toast.id)}
      <div class="toast-card" transition:fly={{ y: 12, duration: 180 }}>
        <div class={iconClassMap[toast.variant]}>
          <Icon name={iconNameMap[toast.variant]} size={13} />
        </div>

        <div class="flex-1 min-w-0">
          <div class="text-[12px] font-semibold text-text-main">{toast.title}</div>
          {#if toast.message}
            <div class="text-[11px] text-text-secondary font-mono break-all mt-0.5">
              {toast.message}
            </div>
          {/if}
        </div>

        <IconButton
          icon="x"
          size={13}
          title="Dismiss"
          className="w-5 h-5 text-text-muted hover:text-text-main"
          on:click={() => dismissToast(toast.id)}
        />
      </div>
    {/each}
  </div>
{/if}
