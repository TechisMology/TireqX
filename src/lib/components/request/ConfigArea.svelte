<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
</script>

<!-- Sub Tabs & Actions Bar -->
<div class="flex justify-between items-center px-4 bg-bg-surface border-b border-border select-none overflow-hidden">
  <div class="flex gap-1 overflow-x-auto min-w-0">
    <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-primary text-primary">Params</button>
    <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">
      Headers 
      <span class="bg-bg-surface-subtle text-text-secondary px-1.5 py-0.5 rounded-full text-[10px] font-medium">7</span>
    </button>
    <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">Body</button>
    <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">Authorization</button>
    <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">Pre-request Script</button>
    <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">Tests</button>
    <button class="px-3 h-9 flex items-center gap-2 text-[13px] font-medium border-b-2 border-transparent text-text-secondary hover:text-text-main">Settings</button>
  </div>
  
  <div class="flex items-center gap-2 py-1.5 shrink-0">
    <button class="flex items-center gap-1.5 py-1 px-2.5 border border-border rounded-lg bg-bg-surface text-[12px] font-medium text-text-main hover:bg-bg-surface-subtle shadow-2xs transition-colors">
      <Icon name="save" size={13} className="text-text-secondary" />
      <span>Save</span>
      <Icon name="chevron-down" size={13} className="text-text-muted" />
    </button>
    <button class="btn-ghost w-7 h-7 text-text-secondary hover:text-text-main"><Icon name="more" size={15} /></button>
  </div>
</div>

<!-- Config Body Content -->
<div class="flex-1 bg-bg-main p-4 overflow-y-auto">
  <div class="flex items-center gap-2 mb-3">
    <span class="font-semibold text-text-main text-[13px]">Query Parameters</span>
    <button class="flex items-center gap-1 text-[12px] font-medium text-text-secondary hover:text-text-main bg-bg-surface border border-border px-2 py-0.5 rounded-md hover:bg-bg-surface-subtle cursor-pointer ml-2">
      <Icon name="plus" size={13} />
      <span>Add</span>
    </button>
    <button class="btn-ghost w-6 h-6 text-text-secondary hover:text-text-main"><Icon name="more" size={14} /></button>
  </div>
  
  <div class="border border-border rounded-lg overflow-hidden bg-bg-surface shadow-2xs">
    <table class="w-full border-collapse">
      <thead>
        <tr class="bg-bg-main border-b border-border text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
          <th class="w-10 text-center py-2 px-2"></th>
          <th class="w-1/4 text-left py-2 px-3">KEY</th>
          <th class="w-1/3 text-left py-2 px-3">VALUE</th>
          <th class="text-left py-2 px-3">DESCRIPTION</th>
          <th class="w-10 text-center py-2 px-2"></th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border">
        <tr class="hover:bg-bg-surface-subtle/30 transition-colors">
          <td class="text-center py-2 px-2">
            <div class="w-4 h-4 mx-auto border border-primary bg-primary rounded flex items-center justify-center text-white cursor-pointer">
              <Icon name="check" size={11} />
            </div>
          </td>
          <td class="py-1 px-3"><input type="text" value="page" class="input-base w-full py-1 text-[13px] font-medium text-text-main font-mono"/></td>
          <td class="py-1 px-3"><input type="text" value="1" class="input-base w-full py-1 text-[13px] text-text-main font-mono"/></td>
          <td class="py-1 px-3"><input type="text" value="Page number" class="input-base w-full py-1 text-[13px] text-text-secondary"/></td>
          <td class="text-center py-1 px-2">
            <button class="btn-ghost w-7 h-7 mx-auto text-text-muted hover:text-red-500 rounded p-1"><Icon name="trash" size={14} /></button>
          </td>
        </tr>

        <tr class="hover:bg-bg-surface-subtle/30 transition-colors">
          <td class="text-center py-2 px-2">
            <div class="w-4 h-4 mx-auto border border-primary bg-primary rounded flex items-center justify-center text-white cursor-pointer">
              <Icon name="check" size={11} />
            </div>
          </td>
          <td class="py-1 px-3"><input type="text" value="limit" class="input-base w-full py-1 text-[13px] font-medium text-text-main font-mono"/></td>
          <td class="py-1 px-3"><input type="text" value="10" class="input-base w-full py-1 text-[13px] text-text-main font-mono"/></td>
          <td class="py-1 px-3"><input type="text" value="Items per page" class="input-base w-full py-1 text-[13px] text-text-secondary"/></td>
          <td class="text-center py-1 px-2">
            <button class="btn-ghost w-7 h-7 mx-auto text-text-muted hover:text-red-500 rounded p-1"><Icon name="trash" size={14} /></button>
          </td>
        </tr>

        <tr class="hover:bg-bg-surface-subtle/30 transition-colors">
          <td class="text-center py-2 px-2">
            <div class="w-4 h-4 mx-auto border border-primary bg-primary rounded flex items-center justify-center text-white cursor-pointer">
              <Icon name="check" size={11} />
            </div>
          </td>
          <td class="py-1 px-3"><input type="text" value="search" class="input-base w-full py-1 text-[13px] font-medium text-text-main font-mono"/></td>
          <td class="py-1 px-3"><input type="text" value="john" class="input-base w-full py-1 text-[13px] text-text-main font-mono"/></td>
          <td class="py-1 px-3"><input type="text" value="Search by name" class="input-base w-full py-1 text-[13px] text-text-secondary"/></td>
          <td class="text-center py-1 px-2">
            <button class="btn-ghost w-7 h-7 mx-auto text-text-muted hover:text-red-500 rounded p-1"><Icon name="trash" size={14} /></button>
          </td>
        </tr>

        <!-- Empty Row for new input -->
        <tr class="hover:bg-bg-surface-subtle/30 transition-colors">
          <td class="text-center py-2 px-2">
            <div class="w-4 h-4 mx-auto border border-border-strong rounded flex items-center justify-center cursor-pointer"></div>
          </td>
          <td class="py-1 px-3"><input type="text" placeholder="Key" class="input-base w-full py-1 text-[13px] text-text-muted font-mono"/></td>
          <td class="py-1 px-3"><input type="text" placeholder="Value" class="input-base w-full py-1 text-[13px] text-text-muted font-mono"/></td>
          <td class="py-1 px-3"><input type="text" placeholder="Description" class="input-base w-full py-1 text-[13px] text-text-muted"/></td>
          <td class="py-1 px-2"></td>
        </tr>
      </tbody>
    </table>
  </div>
</div>
