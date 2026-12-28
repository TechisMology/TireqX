<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ResizeHandle from '$lib/components/ui/ResizeHandle.svelte';
  import CollectionsPanel from '$lib/components/features/collections/CollectionsPanel.svelte';
  import ImportCollectionModal from '$lib/components/features/collections/ImportCollectionModal.svelte';
  import HistoryPanel from '$lib/components/features/history/HistoryPanel.svelte';
  import EnvironmentsPanel from '$lib/components/features/environments/EnvironmentsPanel.svelte';
  import ImportEnvironmentModal from '$lib/components/features/environments/ImportEnvironmentModal.svelte';
  import SettingsPanel from '$lib/components/features/settings/SettingsPanel.svelte';
  import type { CollectionWithRequests } from '$lib/services/tauri';
  import {
    addRequestTab,
    createNewCollection,
    createNewEnvironment,
    openRequestInTab,
    openSettingsView,
    sidebarDrawerOpen,
    sidebarTab,
    type SidebarTabId
  } from '$lib/stores/requests';
  import {
    appSettings,
    isDarkThemeActive,
    updateSettings
  } from '$lib/stores/settings';

  const DEFAULT_DRAWER_WIDTH = 260;
  const MIN_DRAWER_WIDTH = 200;
  const MAX_DRAWER_WIDTH = 480;

  let systemDark = false;
  let drawerWidth = DEFAULT_DRAWER_WIDTH;
  let startWidth = DEFAULT_DRAWER_WIDTH;
  let isResizing = false;

  let quickMenuOpen = false;
  let quickMenuPos = { x: 60, y: 48 };
  let quickBtnWrapEl: HTMLDivElement | undefined;
  let quickMenuEl: HTMLDivElement | undefined;

  let createKind: 'collection' | 'environment' | null = null;
  let createModalOpen = false;
  let createName = '';
  let creating = false;
  let createInputEl: HTMLInputElement | undefined;

  let importCollectionOpen = false;
  let importEnvironmentOpen = false;

  $: isDark =
    $appSettings.theme === 'system' ? systemDark : isDarkThemeActive($appSettings.theme);

  $: if (!createModalOpen) {
    createKind = null;
    createName = '';
  }

  /**
   * Clamps a candidate drawer width within the allowed pixel bounds.
   * @param {number} width - Desired drawer width in pixels.
   * @returns {number} Clamped width within `[MIN_DRAWER_WIDTH, MAX_DRAWER_WIDTH]`.
   */
  function clampWidth(width: number): number {
    return Math.min(MAX_DRAWER_WIDTH, Math.max(MIN_DRAWER_WIDTH, width));
  }

  onMount(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    systemDark = media.matches;
    const onMediaChange = (e: MediaQueryListEvent) => {
      systemDark = e.matches;
    };
    media.addEventListener('change', onMediaChange);

    const savedWidth = Number(localStorage.getItem('drawerWidth'));
    if (!Number.isNaN(savedWidth) && savedWidth > 0) {
      drawerWidth = clampWidth(savedWidth);
    }

    return () => media.removeEventListener('change', onMediaChange);
  });

  /**
   * Toggles between light and dark theme via the shared settings store.
   * @returns {void}
   */
  function toggleTheme(): void {
    updateSettings({ theme: isDark ? 'light' : 'dark' });
  }

  /**
   * Switches the active sidebar tab or toggles the drawer if the active tab is clicked again.
   * @param {SidebarTabId} tab - Target sidebar section identifier.
   * @returns {void}
   */
  function selectTab(tab: SidebarTabId): void {
    if ($sidebarTab === tab) {
      const nextOpen = !$sidebarDrawerOpen;
      sidebarDrawerOpen.set(nextOpen);
      if (tab === 'settings' && nextOpen) {
        openSettingsView();
      }
    } else {
      sidebarTab.set(tab);
      sidebarDrawerOpen.set(true);
      if (tab === 'settings') {
        openSettingsView();
      }
    }
  }

  /**
   * Toggles the Quick Create popover menu anchored beside the sidebar `+` button.
   * @returns {void}
   */
  function toggleQuickMenu(): void {
    if (quickMenuOpen) {
      quickMenuOpen = false;
      return;
    }
    if (quickBtnWrapEl) {
      const rect = quickBtnWrapEl.getBoundingClientRect();
      quickMenuPos = {
        x: Math.min(rect.right + 8, window.innerWidth - 230),
        y: Math.max(8, Math.min(rect.top, window.innerHeight - 240))
      };
    }
    quickMenuOpen = true;
  }

  /**
   * Opens a new blank HTTP request tab from the Quick Create menu.
   * @returns {void}
   */
  function handleQuickNewRequest(): void {
    quickMenuOpen = false;
    addRequestTab();
  }

  /**
   * Opens the Quick Create modal for a new collection or environment and focuses its name input.
   * @param {'collection' | 'environment'} kind - Resource type to create.
   * @returns {Promise<void>}
   */
  async function openQuickCreateModal(kind: 'collection' | 'environment'): Promise<void> {
    quickMenuOpen = false;
    createKind = kind;
    createName = '';
    createModalOpen = true;
    await tick();
    createInputEl?.focus();
  }

  /**
   * Creates the requested collection or environment from the Quick Create modal.
   * @returns {Promise<void>}
   */
  async function handleQuickCreateSubmit(): Promise<void> {
    if (!createKind || !createName.trim() || creating) return;
    creating = true;
    try {
      if (createKind === 'collection') {
        await createNewCollection(createName);
        sidebarTab.set('collections');
        sidebarDrawerOpen.set(true);
      } else {
        await createNewEnvironment(createName);
        sidebarTab.set('environments');
        sidebarDrawerOpen.set(true);
      }
      createModalOpen = false;
    } finally {
      creating = false;
    }
  }

  /**
   * Opens the Import Collection / cURL modal from the Quick Create menu.
   * @returns {void}
   */
  function handleQuickImportCollection(): void {
    quickMenuOpen = false;
    importCollectionOpen = true;
  }

  /**
   * Opens the Import Environment modal from the Quick Create menu.
   * @returns {void}
   */
  function handleQuickImportEnvironment(): void {
    quickMenuOpen = false;
    importEnvironmentOpen = true;
  }

  /**
   * Shows the Collections panel and opens the first request after a collection is imported.
   * @param {CollectionWithRequests} col - Newly imported collection record.
   * @returns {void}
   */
  function handleQuickCollectionImported(col: CollectionWithRequests): void {
    sidebarTab.set('collections');
    sidebarDrawerOpen.set(true);
    if (col.requests.length > 0) {
      openRequestInTab(col.requests[0]);
    }
  }

  /**
   * Dismisses the Quick Create menu when clicking outside of it.
   * @param {PointerEvent} e - Window pointerdown event.
   * @returns {void}
   */
  function handleWindowPointerDown(e: PointerEvent): void {
    if (!quickMenuOpen) return;
    const target = e.target as Node;
    if (
      quickMenuEl &&
      !quickMenuEl.contains(target) &&
      (!quickBtnWrapEl || !quickBtnWrapEl.contains(target))
    ) {
      quickMenuOpen = false;
    }
  }

  /**
   * Dismisses the Quick Create menu when pressing Escape.
   * @param {KeyboardEvent} e - Window keydown event.
   * @returns {void}
   */
  function handleWindowKeydown(e: KeyboardEvent): void {
    if (quickMenuOpen && e.key === 'Escape') {
      quickMenuOpen = false;
    }
  }

  /**
   * Begins dragging to resize the sidebar drawer width.
   * @returns {void}
   */
  function handleResizeStart(): void {
    isResizing = true;
    startWidth = drawerWidth;
    document.body.style.cursor = 'col-resize';
  }

  /**
   * Applies horizontal pointer delta while resizing the sidebar drawer.
   * @param {number} delta - Horizontal drag delta in pixels.
   * @returns {void}
   */
  function handleResize(delta: number): void {
    drawerWidth = clampWidth(startWidth + delta);
  }

  /**
   * Finalizes sidebar drawer resizing and persists the width to local storage.
   * @returns {void}
   */
  function handleResizeEnd(): void {
    isResizing = false;
    document.body.style.cursor = '';
    localStorage.setItem('drawerWidth', String(drawerWidth));
  }

  /**
   * Resets the sidebar drawer width to its default size on double-click.
   * @returns {void}
   */
  function resetDrawerWidth(): void {
    drawerWidth = DEFAULT_DRAWER_WIDTH;
    localStorage.setItem('drawerWidth', String(drawerWidth));
  }

  const navItems: ReadonlyArray<{ id: SidebarTabId; icon: string; label: string }> = [
    { id: 'collections',  icon: 'folder',   label: 'Collections'  },
    { id: 'history',      icon: 'history',  label: 'History'      },
    { id: 'environments', icon: 'box',      label: 'Environments' },
    { id: 'settings',     icon: 'settings', label: 'Settings'     }
  ];
</script>

<svelte:window on:pointerdown={handleWindowPointerDown} on:keydown={handleWindowKeydown} />

<aside class="flex h-full select-none">
  <!-- Primary Navigation Rail -->
  <div class="nav-rail">
    <div>
      <div bind:this={quickBtnWrapEl} class="mb-4">
        <IconButton
          icon="plus"
          size={17}
          variant="primary"
          on:click={toggleQuickMenu}
          title="Quick Create (Request, Collection, Environment, Import)"
          ariaLabel="Quick Create"
        />
      </div>

      <nav class="flex flex-col gap-1">
        {#each navItems as item}
          {@const isOpenActive = $sidebarTab === item.id && $sidebarDrawerOpen}
          <button
            type="button"
            on:click={() => selectTab(item.id)}
            title={item.label}
            aria-label={item.label}
            class="nav-rail-btn {isOpenActive ? 'nav-rail-btn-active' : ''}"
          >
            <Icon name={item.icon} size={17} />
          </button>
        {/each}
      </nav>
    </div>

    <div class="flex flex-col items-center pt-3 border-t border-border/60 text-text-muted">
      <IconButton
        icon={isDark ? 'moon' : 'sun'}
        on:click={toggleTheme}
        title={isDark ? 'Night Theme (Switch to Light)' : 'Light Theme (Switch to Night)'}
        ariaLabel="Toggle Theme"
      />
    </div>
  </div>

  <!-- Secondary Context Drawer (Resizable) -->
  {#if $sidebarDrawerOpen}
    <div
      class="drawer-panel {isResizing ? 'transition-none' : 'transition-[width] duration-150'}"
      style="width: {drawerWidth}px;"
    >
      {#if $sidebarTab === 'collections'}
        <CollectionsPanel />
      {:else if $sidebarTab === 'history'}
        <HistoryPanel />
      {:else if $sidebarTab === 'environments'}
        <EnvironmentsPanel />
      {:else if $sidebarTab === 'settings'}
        <SettingsPanel />
      {/if}

      <ResizeHandle
        orientation="vertical"
        onResizeStart={handleResizeStart}
        onResize={handleResize}
        onResizeEnd={handleResizeEnd}
        onReset={resetDrawerWidth}
      />
    </div>
  {/if}
</aside>

{#if quickMenuOpen}
  <div
    bind:this={quickMenuEl}
    role="menu"
    aria-label="Quick Create"
    class="context-menu min-w-[216px]"
    style="left: {quickMenuPos.x}px; top: {quickMenuPos.y}px;"
  >
    <div class="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
      Create New
    </div>

    <button
      type="button"
      role="menuitem"
      on:click={handleQuickNewRequest}
      class="dropdown-item"
    >
      <span class="flex items-center gap-2">
        <Icon name="send" size={13} className="text-primary shrink-0" />
        <span>HTTP Request</span>
      </span>
      <span class="kbd-badge">Ctrl+N</span>
    </button>

    <button
      type="button"
      role="menuitem"
      on:click={() => void openQuickCreateModal('collection')}
      class="dropdown-item justify-start"
    >
      <Icon name="folder-plus" size={13} className="text-text-muted shrink-0" />
      <span>Collection</span>
    </button>

    <button
      type="button"
      role="menuitem"
      on:click={() => void openQuickCreateModal('environment')}
      class="dropdown-item justify-start"
    >
      <Icon name="box" size={13} className="text-text-muted shrink-0" />
      <span>Environment</span>
    </button>

    <div class="dropdown-divider"></div>

    <div class="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
      Import
    </div>

    <button
      type="button"
      role="menuitem"
      on:click={handleQuickImportCollection}
      class="dropdown-item justify-start"
    >
      <Icon name="import" size={13} className="text-text-muted shrink-0" />
      <span>Collection or cURL</span>
    </button>

    <button
      type="button"
      role="menuitem"
      on:click={handleQuickImportEnvironment}
      class="dropdown-item justify-start"
    >
      <Icon name="upload" size={13} className="text-text-muted shrink-0" />
      <span>Environment JSON</span>
    </button>
  </div>
{/if}

<Modal
  bind:open={createModalOpen}
  title={createKind === 'environment' ? 'New Environment' : 'New Collection'}
>
  <form id="sidebar-quick-create-form" on:submit|preventDefault={handleQuickCreateSubmit} class="space-y-3">
    <div class="flex flex-col gap-1.5">
      <label for="sidebar-quick-create-name" class="text-[12px] font-medium text-text-secondary">
        {createKind === 'environment' ? 'Environment Name' : 'Collection Name'}
      </label>
      <div class="input-box">
        <Icon
          name={createKind === 'environment' ? 'box' : 'folder'}
          size={14}
          className="text-text-muted shrink-0"
        />
        <input
          bind:this={createInputEl}
          id="sidebar-quick-create-name"
          type="text"
          bind:value={createName}
          placeholder={createKind === 'environment'
            ? 'e.g. Local, Staging, Production'
            : 'e.g. Auth Service, Payments API'}
          class="input-base w-full text-[13px]"
        />
      </div>
    </div>
  </form>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (createModalOpen = false)}
      disabled={creating}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="submit"
      form="sidebar-quick-create-form"
      disabled={!createName.trim() || creating}
      class="btn-primary text-[12px] py-1.5 px-4 disabled:opacity-60"
    >
      {creating ? 'Creating...' : 'Create'}
    </button>
  </svelte:fragment>
</Modal>

<ImportCollectionModal
  bind:open={importCollectionOpen}
  onImported={handleQuickCollectionImported}
/>
<ImportEnvironmentModal bind:open={importEnvironmentOpen} />
