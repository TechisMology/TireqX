<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import Logo from '$lib/components/ui/Logo.svelte';
  import ResizeHandle from '$lib/components/ui/ResizeHandle.svelte';
  import CollectionsPanel from '$lib/components/features/collections/CollectionsPanel.svelte';
  import HistoryPanel from '$lib/components/features/history/HistoryPanel.svelte';
  import EnvironmentsPanel from '$lib/components/features/environments/EnvironmentsPanel.svelte';
  import SettingsPanel from '$lib/components/features/settings/SettingsPanel.svelte';
  import {
    addRequestTab,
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

  $: isDark =
    $appSettings.theme === 'system' ? systemDark : isDarkThemeActive($appSettings.theme);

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

  function handleResizeStart() {
    isResizing = true;
    startWidth = drawerWidth;
    document.body.style.cursor = 'col-resize';
  }

  function handleResize(delta: number) {
    drawerWidth = clampWidth(startWidth + delta);
  }

  function handleResizeEnd() {
    isResizing = false;
    document.body.style.cursor = '';
    localStorage.setItem('drawerWidth', String(drawerWidth));
  }

  function resetDrawerWidth() {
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

<aside class="flex h-full select-none">
  <!-- Primary Navigation Rail -->
  <div class="nav-rail">
    <div>
      <div class="mb-5 flex justify-center pt-1">
        <Logo variant="icon" size={28} />
      </div>

      <IconButton
        icon="plus"
        size={17}
        variant="primary"
        on:click={addRequestTab}
        title="New Request (⌘N)"
        ariaLabel="New Request"
        className="mb-5"
      />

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
