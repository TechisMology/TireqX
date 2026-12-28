<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import {
    requestTabs,
    activeTab,
    activeTabId,
    activeEnvironmentId,
    activeEnvironmentName,
    editingEnvironment,
    editingEnvironmentId,
    editingGlobals,
    environments,
    globalVariables,
    sidebarDrawerOpen,
    sidebarTab,
    addRequestTab,
    closeAllRequestTabs,
    closeEnvironmentEditor,
    closeOtherRequestTabs,
    closeRequestTab,
    closeSavedRequestTabs,
    closeSettingsView,
    duplicateActiveTab,
    openEnvironmentEditor,
    openGlobalVariablesEditor,
    openSettingsView,
    selectEnvironment,
    selectRequestTab
  } from '$lib/stores/requests';
  import { settingsOpen } from '$lib/stores/settings';
  import { showToast } from '$lib/stores/toast';

  let envOpen = false;
  let moreOpen = false;
  let tabStripEl: HTMLDivElement | undefined;

  $: hasOtherTabs = $requestTabs.length > 1;
  $: hasSavedTabs = $requestTabs.some((t) => !t.isDirty);
  $: globalVarCount = $globalVariables.filter((v) => v.enabled && v.key.trim() !== '').length;

  /**
   * Selects the active environment from the dropdown and closes the menu.
   * @param {string | null} id - Target environment ID, or `null` for no environment.
   * @returns {Promise<void>}
   */
  async function chooseEnvironment(id: string | null): Promise<void> {
    envOpen = false;
    await selectEnvironment(id);
  }

  /**
   * Opens the Global Variables editor from the top-right environment dropdown.
   * @returns {void}
   */
  function handleOpenGlobals(): void {
    envOpen = false;
    openGlobalVariablesEditor();
  }

  /**
   * Opens a new blank request tab and closes the workspace options menu.
   * @returns {void}
   */
  function handleNewTab(): void {
    moreOpen = false;
    addRequestTab();
  }

  /**
   * Duplicates the active request tab into a new tab and closes the options menu.
   * @returns {void}
   */
  function handleDuplicateTab(): void {
    moreOpen = false;
    duplicateActiveTab();
  }

  /**
   * Closes all request tabs except the currently active one.
   * @returns {void}
   */
  function handleCloseOtherTabs(): void {
    moreOpen = false;
    closeOtherRequestTabs();
  }

  /**
   * Closes all request tabs that have no unsaved changes and notifies the user.
   * @returns {void}
   */
  function handleCloseSavedTabs(): void {
    moreOpen = false;
    const closed = closeSavedRequestTabs();
    if (closed > 0) {
      showToast({
        title: `Closed ${closed} saved ${closed === 1 ? 'tab' : 'tabs'}`,
        variant: 'info',
        durationMs: 2200
      });
    }
  }

  /**
   * Closes all open request tabs in the workspace.
   * @returns {void}
   */
  function handleCloseAllTabs(): void {
    moreOpen = false;
    closeAllRequestTabs();
  }

  /**
   * Opens the Environments sidebar panel and focuses the active environment editor if one is selected.
   * @returns {void}
   */
  function handleManageEnvironments(): void {
    moreOpen = false;
    sidebarTab.set('environments');
    sidebarDrawerOpen.set(true);
    if ($activeEnvironmentId) {
      openEnvironmentEditor($activeEnvironmentId);
    }
  }

  /**
   * Opens the global App Settings workspace view and closes the options menu.
   * @returns {void}
   */
  function handleOpenSettings(): void {
    moreOpen = false;
    openSettingsView();
  }

  /**
   * Translates vertical mouse-wheel scrolling into horizontal scrolling on the tab strip.
   * @param {WheelEvent} e - Wheel event fired over the request tabs strip.
   * @returns {void}
   */
  function handleTabsWheel(e: WheelEvent): void {
    if (!tabStripEl || tabStripEl.scrollWidth <= tabStripEl.clientWidth) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (delta !== 0) {
      e.preventDefault();
      tabStripEl.scrollLeft += delta;
    }
  }
</script>

<header class="relative z-30 flex items-center justify-between bg-bg-surface border-b border-border pr-4 h-10 select-none shrink-0">
  <div
    bind:this={tabStripEl}
    on:wheel={handleTabsWheel}
    class="flex items-center overflow-x-auto no-scrollbar min-w-0 h-full"
  >
    {#each $requestTabs as tab (tab.id)}
      {@const isTabActive = !$settingsOpen && $editingEnvironmentId === null && !$editingGlobals && $activeTabId === tab.id}
      <div
        role="tab"
        tabindex="0"
        aria-selected={isTabActive}
        on:click={() => selectRequestTab(tab.id)}
        on:keydown={(e) => e.key === 'Enter' && selectRequestTab(tab.id)}
        class="req-tab {isTabActive ? 'req-tab-active' : ''}"
      >
        <MethodBadge method={tab.method} size="sm" />
        <span class="truncate">{tab.name}</span>
        {#if tab.isDirty}
          <span class="w-1.5 h-1.5 rounded-full bg-primary shrink-0" title="Unsaved changes"></span>
        {/if}
        <button
          type="button"
          on:click|stopPropagation={() => closeRequestTab(tab.id)}
          class="btn-ghost w-4 h-4 p-0.5 text-text-muted hover:text-text-main"
          aria-label="Close tab"
        >
          <Icon name="x" size={12} />
        </button>
      </div>
    {/each}

    {#if $editingGlobals}
      <div
        role="tab"
        tabindex="0"
        aria-selected={!$settingsOpen}
        class="req-tab {!$settingsOpen ? 'req-tab-active' : ''}"
      >
        <Icon name="globe" size={13} className="text-primary shrink-0" />
        <span class="truncate">Globals</span>
        <button
          type="button"
          on:click|stopPropagation={closeEnvironmentEditor}
          class="btn-ghost w-4 h-4 p-0.5 text-text-muted hover:text-text-main"
          aria-label="Close globals tab"
        >
          <Icon name="x" size={12} />
        </button>
      </div>
    {:else if $editingEnvironment}
      <div
        role="tab"
        tabindex="0"
        aria-selected={!$settingsOpen}
        class="req-tab {!$settingsOpen ? 'req-tab-active' : ''}"
      >
        <Icon name="box" size={13} className="text-primary shrink-0" />
        <span class="truncate">{$editingEnvironment.name}</span>
        <button
          type="button"
          on:click|stopPropagation={closeEnvironmentEditor}
          class="btn-ghost w-4 h-4 p-0.5 text-text-muted hover:text-text-main"
          aria-label="Close environment tab"
        >
          <Icon name="x" size={12} />
        </button>
      </div>
    {/if}

    {#if $settingsOpen}
      <div
        role="tab"
        tabindex="0"
        aria-selected="true"
        class="req-tab req-tab-active"
      >
        <Icon name="settings" size={13} className="text-primary shrink-0" />
        <span class="truncate">Settings</span>
        <button
          type="button"
          on:click|stopPropagation={closeSettingsView}
          class="btn-ghost w-4 h-4 p-0.5 text-text-muted hover:text-text-main"
          aria-label="Close settings tab"
        >
          <Icon name="x" size={12} />
        </button>
      </div>
    {/if}

    <IconButton icon="plus" size={16} on:click={addRequestTab} title="New Tab (Ctrl+N)" className="ml-1 w-8 h-8 shrink-0" />
  </div>

  <div class="flex items-center gap-2 pl-2 shrink-0">
    <Dropdown bind:open={envOpen} align="right" menuClass="min-w-[180px]">
      <button
        slot="trigger"
        type="button"
        on:click={() => (envOpen = !envOpen)}
        aria-haspopup="menu"
        aria-expanded={envOpen}
        class="btn-chip text-text-secondary"
      >
        <span>{$activeEnvironmentName}</span>
        <Icon name="chevron-down" size={14} className="transition-transform duration-150 {envOpen ? 'rotate-180' : ''}" />
      </button>

      <button
        type="button"
        role="menuitem"
        on:click={() => chooseEnvironment(null)}
        class="dropdown-item {$activeEnvironmentId === null ? 'dropdown-item-active' : ''}"
      >
        <span>No Environment</span>
        {#if $activeEnvironmentId === null}
          <Icon name="check" size={13} className="text-primary shrink-0" />
        {/if}
      </button>

      {#each $environments as env (env.id)}
        <button
          type="button"
          role="menuitem"
          on:click={() => chooseEnvironment(env.id)}
          class="dropdown-item {$activeEnvironmentId === env.id ? 'dropdown-item-active' : ''}"
        >
          <span class="truncate">{env.name}</span>
          {#if $activeEnvironmentId === env.id}
            <Icon name="check" size={13} className="text-primary shrink-0" />
          {/if}
        </button>
      {/each}

      <div class="dropdown-divider"></div>

      <button
        type="button"
        role="menuitem"
        on:click={handleOpenGlobals}
        class="dropdown-item {$editingGlobals ? 'dropdown-item-active' : ''}"
      >
        <span class="flex items-center gap-1.5 min-w-0">
          <Icon name="globe" size={13} className="text-text-muted shrink-0" />
          <span class="truncate">Global Variables</span>
        </span>
        {#if globalVarCount > 0}
          <span class="tab-badge">{globalVarCount}</span>
        {/if}
      </button>
    </Dropdown>

    <Dropdown bind:open={moreOpen} align="right" menuClass="min-w-[196px]">
      <svelte:fragment slot="trigger">
        <IconButton
          icon="more"
          title="Workspace & Tab Options"
          on:click={() => (moreOpen = !moreOpen)}
        />
      </svelte:fragment>

      <button
        type="button"
        role="menuitem"
        on:click={handleNewTab}
        class="dropdown-item justify-start"
      >
        <Icon name="plus" size={13} className="text-text-muted shrink-0" />
        <span>New Request Tab</span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={!$activeTab}
        on:click={handleDuplicateTab}
        class="dropdown-item justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="copy" size={13} className="text-text-muted shrink-0" />
        <span>Duplicate Active Tab</span>
      </button>

      <div class="dropdown-divider"></div>

      <button
        type="button"
        role="menuitem"
        disabled={!hasOtherTabs}
        on:click={handleCloseOtherTabs}
        class="dropdown-item justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="x" size={13} className="text-text-muted shrink-0" />
        <span>Close Other Tabs</span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={!hasSavedTabs}
        on:click={handleCloseSavedTabs}
        class="dropdown-item justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="check" size={13} className="text-text-muted shrink-0" />
        <span>Close Saved Tabs</span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={$requestTabs.length === 0}
        on:click={handleCloseAllTabs}
        class="dropdown-item dropdown-item-danger justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="trash" size={13} className="shrink-0" />
        <span>Close All Tabs</span>
      </button>

      <div class="dropdown-divider"></div>

      <button
        type="button"
        role="menuitem"
        on:click={handleManageEnvironments}
        class="dropdown-item justify-start"
      >
        <Icon name="box" size={13} className="text-text-muted shrink-0" />
        <span>Manage Environments</span>
      </button>

      <button
        type="button"
        role="menuitem"
        on:click={handleOpenSettings}
        class="dropdown-item justify-start"
      >
        <Icon name="settings" size={13} className="text-text-muted shrink-0" />
        <span>App Settings</span>
      </button>
    </Dropdown>
  </div>
</header>
