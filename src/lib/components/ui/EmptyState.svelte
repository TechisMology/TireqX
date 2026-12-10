<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';

  export let icon: string;
  export let message: string;
  export let iconSize: number = 32;
</script>

<div class="empty-state">
  <Icon name={icon} size={iconSize} className="opacity-30" />
  <span class="text-[12px]">{message}</span>
</div>
