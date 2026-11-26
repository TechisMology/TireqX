<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import Logo from '$lib/components/ui/Logo.svelte';
  import { PanelLeftClose, PanelLeftOpen } from '@lucide/svelte';

  let activeTab = 'collections';
  let drawerOpen = true;
  let manualCollapsed = false;
  let searchQuery = '';
  let windowWidth = 1024;

  $: collapsed = windowWidth < 700 || manualCollapsed;

  function toggleNav() {
    manualCollapsed = !manualCollapsed;
  }

  // Toggle drawer: click same tab → close, click different → open & switch
  function selectTab(tab: string) {
    if (activeTab === tab) {
      drawerOpen = !drawerOpen;
    } else {
      activeTab = tab;
      drawerOpen = true;
    }
  }

  let expandedFolders: Record<string, boolean> = {
    'user-service': true,
    'auth-service': false,
    'product-service': false,
    'others': false
  };

  function toggleFolder(id: string) {
    expandedFolders[id] = !expandedFolders[id];
  }

  // Nav items definition
  const navItems = [
    { id: 'collections', icon: 'folder',   label: 'Collections' },
    { id: 'history',     icon: 'history',  label: 'History'     },
    { id: 'environments',icon: 'box',      label: 'Environments'},
    { id: 'settings',    icon: 'settings', label: 'Settings'    },
  ] as const;
</script>

<svelte:window bind:innerWidth={windowWidth} />

<aside class="flex h-full select-none overflow-hidden">
  <!-- ══════════════════════════════════════════
       Primary Navigation Column
       ══════════════════════════════════════════ -->
  <div class="
    {collapsed ? 'w-[52px] min-w-[52px] px-2' : 'w-[195px] min-w-[195px] px-3.5'}
    group bg-bg-surface-subtle border-r border-border flex flex-col justify-between py-3.5 shrink-0 transition-[width] duration-200
  ">
    <div>
      <!-- Logo + Collapse Toggle -->  
      <div class="mb-5 flex items-center {collapsed ? 'flex-col gap-2 pt-1' : 'justify-between px-1 pt-1'}">
        <Logo variant={collapsed ? 'icon' : 'full'} size={28} />
        <!-- Collapse button: visible on hover when expanded -->
        {#if !collapsed}
          <button
            on:click={toggleNav}
            title="Collapse sidebar"
            class="btn-ghost w-6 h-6 p-0.5 rounded-md text-text-muted hover:text-text-main opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <PanelLeftClose size={16} />
          </button>
        {:else if manualCollapsed}
          <!-- Expand button: always visible when manually collapsed -->
          <button
            on:click={toggleNav}
            title="Expand sidebar"
            class="btn-ghost w-7 h-7 p-0.5 rounded-md text-text-muted hover:text-text-main"
          >
            <PanelLeftOpen size={16} />
          </button>
        {/if}
      </div>

      <!-- New Request Button -->
      {#if collapsed}
        <button
          title="New Request (⌘N)"
          class="w-full bg-primary hover:bg-primary-hover text-white rounded-lg p-2 flex items-center justify-center shadow-xs transition-colors cursor-pointer mb-5"
        >
          <Icon name="plus" size={17} />
        </button>
      {:else}
        <button class="w-full bg-primary hover:bg-primary-hover text-white rounded-lg px-3 py-2 text-[13px] font-medium flex items-center justify-between shadow-xs transition-colors cursor-pointer mb-5">
          <span class="flex items-center gap-2">
            <Icon name="plus" size={15} />
            <span>New Request</span>
          </span>
          <span class="bg-white/20 text-white rounded px-1.5 py-0.5 font-mono text-[10px]">⌘N</span>
        </button>
      {/if}

      <!-- Nav Items -->
      <nav class="flex flex-col gap-1">
        {#each navItems as item}
          {@const isActive = activeTab === item.id}
          {@const isOpenActive = isActive && drawerOpen}
          <button
            on:click={() => selectTab(item.id)}
            title={collapsed ? item.label : undefined}
            class="
              flex items-center {collapsed ? 'justify-center px-2' : 'gap-3 px-3'} py-2 rounded-lg text-[13px] font-medium
              transition-colors cursor-pointer w-full
              {isOpenActive
                ? 'bg-primary-subtle text-primary font-semibold'
                : 'text-text-secondary hover:bg-bg-surface hover:text-text-main'}
            "
          >
            <Icon name={item.icon} size={17} />
            {#if !collapsed}<span>{item.label}</span>{/if}
          </button>
        {/each}
      </nav>
    </div>

    <!-- Bottom Bar -->
    <div class="flex {collapsed ? 'flex-col items-center' : 'items-center justify-between px-1'} pt-3 border-t border-border/60 text-text-muted gap-1">
      <div class="flex {collapsed ? 'flex-col' : 'items-center'} gap-1">
        <button class="btn-ghost w-7 h-7 p-1 rounded-md text-text-secondary hover:text-text-main" title="Light Theme">
          <Icon name="sun" size={15} />
        </button>
        <button class="btn-ghost w-7 h-7 p-1 rounded-md text-text-secondary hover:text-text-main" title="Dark Theme">
          <Icon name="moon" size={15} />
        </button>
      </div>
      {#if !collapsed}
        <span class="text-[11px] font-medium text-text-muted">v1.0.0</span>
      {/if}
    </div>
  </div>

  <!-- ══════════════════════════════════════════
       Secondary Drawer (context-sensitive panel)
       ══════════════════════════════════════════ -->
  {#if !collapsed && drawerOpen}
    <div class="w-[260px] min-w-0 bg-bg-surface border-r border-border flex flex-col shrink transition-all duration-200">

      <!-- ── Collections Panel ── -->
      {#if activeTab === 'collections'}
        <div class="p-3.5 border-b border-border/50 flex justify-between items-center">
          <h2 class="font-semibold text-text-main text-[14px]">Collections</h2>
          <div class="flex items-center gap-1">
            <button class="btn-ghost w-7 h-7 text-text-secondary hover:text-text-main rounded-md p-1" title="New Collection">
              <Icon name="plus" size={15} />
            </button>
            <button class="btn-ghost w-7 h-7 text-text-secondary hover:text-text-main rounded-md p-1" title="More Options">
              <Icon name="more" size={15} />
            </button>
          </div>
        </div>

        <!-- Search -->
        <div class="px-3 pt-3 pb-2">
          <div class="flex items-center gap-2 bg-bg-surface border border-border rounded-lg px-2.5 py-1.5 text-text-muted focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 shadow-2xs transition-all">
            <Icon name="search" size={16} className="text-text-secondary shrink-0" />
            <input
              type="text"
              bind:value={searchQuery}
              placeholder="Search collections"
              class="input-base min-w-0 flex-1 text-[12px] bg-transparent outline-none text-text-main placeholder-text-muted"
            />
            {#if !searchQuery}
              <span class="shrink-0 border border-border bg-bg-main text-text-muted px-1.5 py-0.5 rounded font-mono text-[10px] leading-none">⌘K</span>
            {/if}
          </div>
        </div>

        <!-- Tree -->
        <div class="flex-1 overflow-y-auto px-2 py-1">
          {#each [
            { id: 'user-service',    label: 'User Service',    count: 4 },
            { id: 'auth-service',    label: 'Auth Service',    count: 3 },
            { id: 'product-service', label: 'Product Service', count: 5 },
            { id: 'others',          label: 'Others',          count: 2 },
          ] as folder}
            <div class="mb-1">
              <button
                on:click={() => toggleFolder(folder.id)}
                class="w-full flex items-center gap-1.5 py-1.5 px-2 text-text-main hover:bg-bg-surface-subtle rounded-md cursor-pointer text-[13px] font-medium transition-colors text-left"
              >
                <Icon name={expandedFolders[folder.id] ? 'chevron-down' : 'chevron-right'} size={14} className="text-text-muted" />
                <Icon name="folder" size={15} className="text-text-secondary" />
                <span class="flex-1 truncate">{folder.label}</span>
              </button>
              <div class="pl-7 text-[11px] text-text-muted">{folder.count} requests</div>

              {#if folder.id === 'user-service' && expandedFolders['user-service']}
                <div class="flex flex-col gap-0.5 pl-6 ml-2 border-l border-border/80 my-1">
                  {#each [
                    { method: 'GET',  label: 'Get Users',    cls: 'method-get'  },
                    { method: 'POST', label: 'Create User',  cls: 'method-post' },
                    { method: 'PUT',  label: 'Update User',  cls: 'method-put'  },
                    { method: 'DEL',  label: 'Delete User',  cls: 'method-del'  },
                  ] as req, i}
                    <div class="flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer text-[12px] hover:bg-bg-surface-subtle {i === 0 ? 'bg-primary-subtle/50 text-text-main font-medium' : 'text-text-secondary hover:text-text-main'}">
                      <span class="font-mono font-bold text-[10px] w-7 {req.cls}">{req.method}</span>
                      <span class="truncate">{req.label}</span>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </div>

        <!-- Bottom Toolbar -->
        <div class="p-2 border-t border-border flex items-center gap-1 text-text-muted bg-bg-surface-subtle/40">
          <button class="btn-ghost w-7 h-7 p-1 rounded-md text-text-secondary hover:text-text-main" title="Import Collection">
            <Icon name="import" size={15} />
          </button>
          <button class="btn-ghost w-7 h-7 p-1 rounded-md text-text-secondary hover:text-text-main" title="New Folder">
            <Icon name="folder-plus" size={15} />
          </button>
        </div>

      <!-- ── History Panel ── -->
      {:else if activeTab === 'history'}
        <div class="p-3.5 border-b border-border/50">
          <h2 class="font-semibold text-text-main text-[14px]">History</h2>
        </div>
        <div class="flex-1 flex flex-col items-center justify-center gap-2 text-text-muted p-6 text-center">
          <Icon name="history" size={32} className="opacity-30" />
          <span class="text-[12px]">No recent requests yet.</span>
        </div>

      <!-- ── Environments Panel ── -->
      {:else if activeTab === 'environments'}
        <div class="p-3.5 border-b border-border/50 flex justify-between items-center">
          <h2 class="font-semibold text-text-main text-[14px]">Environments</h2>
          <button class="btn-ghost w-7 h-7 text-text-secondary hover:text-text-main rounded-md p-1" title="New Environment">
            <Icon name="plus" size={15} />
          </button>
        </div>
        <div class="flex-1 flex flex-col items-center justify-center gap-2 text-text-muted p-6 text-center">
          <Icon name="box" size={32} className="opacity-30" />
          <span class="text-[12px]">No environments configured.</span>
        </div>

      <!-- ── Settings Panel ── -->
      {:else if activeTab === 'settings'}
        <div class="p-3.5 border-b border-border/50">
          <h2 class="font-semibold text-text-main text-[14px]">Settings</h2>
        </div>
        <div class="flex-1 flex flex-col items-center justify-center gap-2 text-text-muted p-6 text-center">
          <Icon name="settings" size={32} className="opacity-30" />
          <span class="text-[12px]">App settings coming soon.</span>
        </div>
      {/if}

    </div>
  {/if}
</aside>
