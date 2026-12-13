<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';

  export let value: string = '';
  export let placeholder: string = 'Search...';
  export let shortcut: string = '';
  export let className: string = '';

  let inputEl: HTMLInputElement | undefined;

  /**
   * Focuses the underlying search input and selects any existing query text.
   * @returns {void}
   */
  export function focus(): void {
    inputEl?.focus();
    inputEl?.select();
  }

  /**
   * Clears the search query and returns focus to the input field.
   * @returns {void}
   */
  function clearSearch(): void {
    value = '';
    inputEl?.focus();
  }

  /**
   * Handles Escape key presses to clear the current query or blur the search input.
   * @param {KeyboardEvent} e - Input keyboard event.
   * @returns {void}
   */
  function handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      if (value) {
        e.preventDefault();
        value = '';
      } else {
        inputEl?.blur();
      }
    }
  }
</script>

<div class="input-box {className}">
  <Icon name="search" size={16} className="text-text-secondary shrink-0" />
  <input
    bind:this={inputEl}
    type="text"
    bind:value
    on:keydown={handleKeydown}
    {placeholder}
    class="input-base min-w-0 flex-1 text-[12px]"
  />
  {#if value}
    <button
      type="button"
      on:click={clearSearch}
      aria-label="Clear search"
      title="Clear search"
      class="btn-ghost w-4 h-4 p-0.5 text-text-muted hover:text-text-main shrink-0"
    >
      <Icon name="x" size={12} />
    </button>
  {:else if shortcut}
    <span class="kbd-badge">{shortcut}</span>
  {/if}
</div>
