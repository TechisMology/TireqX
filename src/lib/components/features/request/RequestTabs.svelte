<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import {
    requestTabs,
    activeTabId,
    activeEnvironmentId,
    activeEnvironmentName,
    environments,
    addRequestTab,
    closeRequestTab,
    selectEnvironment
  } from '$lib/stores/requests';

  let envOpen = false;
  let tabStripEl: HTMLDivElement | undefined;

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
      <div
        role="tab"
        tabindex="0"
        aria-selected={$activeTabId === tab.id}
        on:click={() => activeTabId.set(tab.id)}
        on:keydown={(e) => e.key === 'Enter' && activeTabId.set(tab.id)}
        class="req-tab {$activeTabId === tab.id ? 'req-tab-active' : ''}"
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

    <IconButton icon="plus" size={16} on:click={addRequestTab} title="New Tab" className="ml-1 w-8 h-8 shrink-0" />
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
    </Dropdown>

    <IconButton icon="more" title="More Options" />
  </div>
</header>
