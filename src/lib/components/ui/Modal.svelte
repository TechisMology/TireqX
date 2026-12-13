<script lang="ts">
  import IconButton from '$lib/components/ui/IconButton.svelte';

  export let open = false;
  export let title = '';
  export let maxWidthClass = 'max-w-md';

  /**
   * Closes the modal dialog by setting `open` to `false`.
   * @returns {void}
   */
  function close(): void {
    open = false;
  }

  /**
   * Closes the open modal when the Escape key is pressed.
   * @param {KeyboardEvent} e - Window keyboard event.
   * @returns {void}
   */
  function handleKeydown(e: KeyboardEvent): void {
    if (open && e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }
</script>

<svelte:window on:keydown={handleKeydown} />

{#if open}
  <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
    <button
      type="button"
      tabindex="-1"
      aria-label="Close modal"
      on:click={close}
      class="fixed inset-0 bg-black/40 backdrop-blur-[1px] cursor-default"
    ></button>

    <div class="modal-card relative z-10 {maxWidthClass}">
      <div class="modal-header">
        <h2 class="text-[14px] font-semibold text-text-main">{title}</h2>
        <IconButton icon="x" size={15} title="Close" on:click={close} />
      </div>

      <div class="p-4">
        <slot />
      </div>

      {#if $$slots.footer}
        <div class="modal-footer">
          <slot name="footer" />
        </div>
      {/if}
    </div>
  </div>
{/if}
