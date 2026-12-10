<script lang="ts">
  export let title: string;
</script>

<div class="panel-header">
  <h2 class="panel-title">{title}</h2>
  {#if $$slots.actions}
    <div class="flex items-center gap-1">
      <slot name="actions" />
    </div>
  {/if}
</div>
