<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
</script>

<header class="flex items-center justify-between bg-bg-surface border-b border-border pr-4 h-10 select-none overflow-hidden">
  <div class="flex items-center overflow-x-auto min-w-0 h-full">
    <!-- Active Tab -->
    <div class="flex items-center gap-2.5 px-3.5 h-full border-r border-border cursor-pointer text-[13px] font-medium bg-bg-surface text-text-main border-t-2 border-t-primary">
      <span class="font-mono font-bold text-[11px] method-get">GET</span>
      <span class="font-medium text-text-main">Get Users</span>
      <button class="btn-ghost w-4 h-4 p-0.5 text-text-muted hover:text-text-main rounded"><Icon name="x" size={12}/></button>
    </div>

    <!-- Inactive Tab -->
    <div class="flex items-center gap-2.5 px-3.5 h-full border-r border-border cursor-pointer text-[13px] font-medium bg-bg-main text-text-secondary hover:bg-bg-surface-subtle">
      <span class="font-mono font-bold text-[11px] method-post">POST</span>
      <span>Create User</span>
      <button class="btn-ghost w-4 h-4 p-0.5 text-text-muted hover:text-text-main rounded"><Icon name="x" size={12}/></button>
    </div>

    <button class="btn-ghost w-8 h-8 ml-1 text-text-secondary hover:text-text-main"><Icon name="plus" size={16} /></button>
  </div>

  <div class="flex items-center gap-2.5 shrink-0">
    <div class="flex items-center gap-2 text-[12px] font-medium text-text-secondary py-1 px-2.5 rounded-lg border border-border cursor-pointer bg-bg-surface hover:bg-bg-surface-subtle shadow-2xs">
      <span>No Environment</span>
      <Icon name="chevron-down" size={14} />
    </div>
    <button class="btn-ghost w-7 h-7 text-text-secondary hover:text-text-main" title="Theme Toggle"><Icon name="sun" size={15} /></button>
    <button class="btn-ghost w-7 h-7 text-text-secondary hover:text-text-main" title="More Options"><Icon name="more" size={15} /></button>
  </div>
</header>
