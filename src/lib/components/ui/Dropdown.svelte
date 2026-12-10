<script lang="ts">
  export let open: boolean = false;
  export let align: 'left' | 'right' = 'left';
  export let className: string = '';
  export let menuClass: string = '';

  let containerEl: HTMLDivElement;

  function handleWindowClick(e: MouseEvent) {
    if (open && containerEl && !containerEl.contains(e.target as Node)) {
      open = false;
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (open && e.key === 'Escape') {
      open = false;
    }
  }
</script>

<svelte:window on:click={handleWindowClick} on:keydown={handleKeydown} />

<div bind:this={containerEl} class="relative inline-flex {className}">
  <slot name="trigger" />

  {#if open}
    <div
      role="menu"
      class="dropdown-menu {align === 'right' ? 'right-0' : 'left-0'} {menuClass}"
    >
      <slot />
    </div>
  {/if}
</div>
