<script module lang="ts">
  export interface TabItem {
    id: string;
    label: string;
    badge?: string | number;
    badgeClass?: string;
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';

  export let tabs: TabItem[] = [];
  export let activeTab: string;
  export let className: string = '';

  let listEl: HTMLDivElement | undefined;
  let canScrollLeft = false;
  let canScrollRight = false;

  /**
   * Recomputes whether the tab strip can scroll horizontally to the left or right.
   * @returns {void}
   */
  function updateScrollState(): void {
    if (!listEl) return;
    canScrollLeft = listEl.scrollLeft > 2;
    canScrollRight = listEl.scrollLeft + listEl.clientWidth < listEl.scrollWidth - 2;
  }

  /**
   * Smoothly scrolls the tab list horizontally in the chosen direction.
   * @param {-1 | 1} direction - `-1` to scroll left, `1` to scroll right.
   * @returns {void}
   */
  function scrollTabs(direction: -1 | 1): void {
    listEl?.scrollBy({ left: direction * 160, behavior: 'smooth' });
  }

  /**
   * Translates vertical mouse-wheel movement into horizontal scrolling when tabs overflow.
   * @param {WheelEvent} e - Wheel event fired over the tab list container.
   * @returns {void}
   */
  function handleWheel(e: WheelEvent): void {
    if (!listEl || listEl.scrollWidth <= listEl.clientWidth) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (delta !== 0) {
      e.preventDefault();
      listEl.scrollLeft += delta;
      updateScrollState();
    }
  }

  /**
   * Activates the clicked tab and ensures it is scrolled cleanly into view.
   * @param {string} id - Tab identifier to select.
   * @param {HTMLElement} target - Clicked tab button element.
   * @returns {void}
   */
  function selectTab(id: string, target: HTMLElement): void {
    activeTab = id;
    target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }

  $: if (tabs && listEl) {
    queueMicrotask(updateScrollState);
  }

  onMount(() => {
    updateScrollState();
    if (!listEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(listEl);
    return () => observer.disconnect();
  });
</script>

<div class="tab-bar {className}">
  <div class="flex items-center min-w-0 flex-1">
    {#if canScrollLeft}
      <button
        type="button"
        on:click={() => scrollTabs(-1)}
        class="tab-scroll-btn mr-1"
        aria-label="Scroll tabs left"
        title="Scroll left"
      >
        <Icon name="chevron-left" size={14} />
      </button>
    {/if}

    <div
      bind:this={listEl}
      on:scroll={updateScrollState}
      on:wheel={handleWheel}
      class="tab-list no-scrollbar"
    >
      {#each tabs as tab (tab.id)}
        <button
          type="button"
          on:click={(e) => selectTab(tab.id, e.currentTarget)}
          class="tab-item {activeTab === tab.id ? 'tab-item-active' : ''}"
        >
          <span>{tab.label}</span>
          {#if tab.badge !== undefined}
            <span class="tab-badge {tab.badgeClass ?? ''}">{tab.badge}</span>
          {/if}
        </button>
      {/each}
    </div>

    {#if canScrollRight}
      <button
        type="button"
        on:click={() => scrollTabs(1)}
        class="tab-scroll-btn ml-1"
        aria-label="Scroll tabs right"
        title="Scroll right"
      >
        <Icon name="chevron-right" size={14} />
      </button>
    {/if}
  </div>

  {#if $$slots.actions}
    <div class="flex items-center gap-2 py-1.5 pl-2 shrink-0">
      <slot name="actions" />
    </div>
  {/if}
</div>
