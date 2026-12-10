<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';

  export let value: string = '';
  export let placeholder: string = 'Search...';
  export let shortcut: string = '';
  export let className: string = '';
</script>

<div class="input-box {className}">
  <Icon name="search" size={16} className="text-text-secondary shrink-0" />
  <input
    type="text"
    bind:value
    {placeholder}
    class="input-base min-w-0 flex-1 text-[12px]"
  />
  {#if shortcut && !value}
    <span class="kbd-badge">{shortcut}</span>
  {/if}
</div>
