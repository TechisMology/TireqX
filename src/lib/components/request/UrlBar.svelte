<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
</script>

<div class="p-3.5 bg-bg-surface flex gap-3 border-b border-border items-center">
  <div class="flex-1 flex border border-border rounded-lg bg-bg-surface overflow-hidden focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 shadow-2xs transition-all h-9">
    <div class="flex items-center gap-2 px-3 border-r border-border cursor-pointer bg-bg-surface-subtle/50 hover:bg-bg-surface-subtle transition-colors">
      <span class="font-mono font-bold text-[13px] method-get">GET</span>
      <Icon name="chevron-down" size={14} className="text-text-muted" />
    </div>
    <input type="text" value="https://api.example.com/v1/users" class="input-base flex-1 px-3 text-[13px] font-mono text-text-main" />
  </div>
  
  <button class="btn-primary px-4 h-9 font-semibold text-[13px]">
    <Icon name="send" size={15} /> 
    <span>Send</span>
    <Icon name="chevron-down" size={14} className="opacity-80" />
  </button>
</div>
