<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  let activeFormat = 'pretty';
</script>

<div class="h-[42%] min-h-[220px] bg-bg-surface border-t border-border flex flex-col select-none">
  <!-- Response Header Tabs & Metrics -->
  <div class="flex justify-between items-center px-4 border-b border-border overflow-hidden">
    <div class="flex gap-1 overflow-x-auto min-w-0">
      <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-primary text-primary">Response</button>
      <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">
        Headers 
        <span class="bg-[#DCFCE7] text-[#166534] px-1.5 py-0.5 rounded-full text-[10px] font-semibold">12</span>
      </button>
      <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">Cookies</button>
      <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">Timeline</button>
    </div>

    <!-- Status & Metrics -->
    <div class="flex items-center gap-2.5 text-[12px] shrink-0 overflow-hidden">
      <span class="font-bold text-emerald-600">200 OK</span>
      <span class="w-[1px] h-3 bg-border"></span>
      <span class="text-text-secondary font-medium">234 ms</span>
      <span class="w-[1px] h-3 bg-border"></span>
      <span class="text-text-secondary font-medium">1.2 KB</span>
      <span class="w-[1px] h-3 bg-border"></span>
      <span class="text-text-muted">Just now</span>
      <button class="btn-ghost w-7 h-7 text-text-secondary hover:text-text-main rounded p-1 ml-1" title="Copy Response">
        <Icon name="copy" size={14}/>
      </button>
    </div>
  </div>

  <!-- Response Format Toolbar -->
  <div class="flex items-center justify-between px-4 py-1.5 border-b border-border bg-bg-surface-subtle/30">
    <div class="flex items-center gap-2">
      <div class="flex bg-bg-surface-subtle p-0.5 rounded-lg border border-border/50 text-[12px]">
        <button 
          on:click={() => activeFormat = 'pretty'}
          class="px-2.5 py-0.5 rounded-md font-medium transition-all {activeFormat === 'pretty' ? 'bg-bg-surface text-primary shadow-2xs' : 'text-text-secondary hover:text-text-main'}">
          Pretty
        </button>
        <button 
          on:click={() => activeFormat = 'raw'}
          class="px-2.5 py-0.5 rounded-md font-medium transition-all {activeFormat === 'raw' ? 'bg-bg-surface text-primary shadow-2xs' : 'text-text-secondary hover:text-text-main'}">
          Raw
        </button>
        <button 
          on:click={() => activeFormat = 'preview'}
          class="px-2.5 py-0.5 rounded-md font-medium transition-all {activeFormat === 'preview' ? 'bg-bg-surface text-primary shadow-2xs' : 'text-text-secondary hover:text-text-main'}">
          Preview
        </button>
      </div>

      <div class="flex items-center gap-1 px-2.5 py-1 border border-border rounded-lg bg-bg-surface cursor-pointer text-[12px] font-medium text-text-main hover:bg-bg-surface-subtle transition-colors shadow-2xs">
        <span>JSON</span>
        <Icon name="chevron-down" size={13} className="text-text-muted"/>
      </div>
    </div>

    <button class="btn-ghost w-7 h-7 text-text-secondary hover:text-text-main border border-border rounded-lg bg-bg-surface" title="Wrap text">
      <Icon name="wrap" size={14}/>
    </button>
  </div>

  <!-- JSON Editor / Viewer View -->
  <div class="flex-1 overflow-auto p-3 text-[13px] leading-relaxed font-mono select-text bg-bg-surface">
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">1</span> <span class="text-text-main">&#123;</span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">2</span> <span>  <span class="text-blue-600 font-medium">"success"</span>: <span class="text-emerald-600 font-semibold">true</span>,</span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">3</span> <span>  <span class="text-blue-600 font-medium">"message"</span>: <span class="text-red-500">"Users retrieved successfully"</span>,</span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">4</span> <span>  <span class="text-blue-600 font-medium">"data"</span>: <span class="text-text-main">[</span></span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">5</span> <span>    <span class="text-text-main">&#123;</span></span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">6</span> <span>      <span class="text-blue-600 font-medium">"id"</span>: <span class="text-amber-600 font-medium">1</span>,</span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">7</span> <span>      <span class="text-blue-600 font-medium">"name"</span>: <span class="text-red-500">"John Doe"</span>,</span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">8</span> <span>      <span class="text-blue-600 font-medium">"email"</span>: <span class="text-red-500">"john.doe@example.com"</span>,</span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">9</span> <span>      <span class="text-blue-600 font-medium">"role"</span>: <span class="text-red-500">"Admin"</span>,</span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">10</span> <span>      <span class="text-blue-600 font-medium">"createdAt"</span>: <span class="text-red-500">"2024-05-20T10:30:00Z"</span></span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">11</span> <span>    <span class="text-text-main">&#125;</span></span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">12</span> <span>  <span class="text-text-main">]</span></span></div>
    <div class="flex gap-4"><span class="w-6 text-right text-text-muted select-none">13</span> <span class="text-text-main">&#125;</span></div>
  </div>
</div>
