<script lang="ts">
  import { onMount } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Logo from '$lib/components/ui/Logo.svelte';
  import {
    closeWindow,
    isMacOS,
    isTauri,
    isWindowFullscreen,
    isWindowMaximized,
    minimizeWindow,
    onWindowResized,
    startWindowDragging,
    toggleMaximizeWindow
  } from '$lib/services/tauri';

  export let subtitle: string = '';
  export let maximized: boolean = false;
  export let fullscreen: boolean = false;

  let desktopRuntime = false;
  let macOS = false;

  /**
   * Synchronizes the local maximized and fullscreen flags with the current Tauri desktop window state.
   * @returns {Promise<void>}
   */
  async function syncWindowState(): Promise<void> {
    const [nextMaximized, nextFullscreen] = await Promise.all([
      isWindowMaximized(),
      isWindowFullscreen()
    ]);
    maximized = nextMaximized;
    fullscreen = nextFullscreen;
  }

  onMount(() => {
    desktopRuntime = isTauri();
    macOS = isMacOS();
    if (!desktopRuntime) return;

    void syncWindowState();
    let unlisten: (() => void) | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleSync = () => {
      void syncWindowState();
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = null;
        void syncWindowState();
      }, 200);
    };

    void onWindowResized(scheduleSync).then((fn) => {
      unlisten = fn;
    });

    window.addEventListener('resize', scheduleSync);

    return () => {
      if (settleTimer) clearTimeout(settleTimer);
      unlisten?.();
      window.removeEventListener('resize', scheduleSync);
    };
  });

  /**
   * Starts native window dragging on single click or toggles maximize on double click over empty titlebar space.
   * @param {MouseEvent} e - Mousedown event fired on the titlebar container.
   * @returns {void}
   */
  function handleTitlebarMousedown(e: MouseEvent): void {
    if (!desktopRuntime || e.button !== 0) return;
    if (macOS && fullscreen) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, [data-no-drag]')) return;

    if (e.detail === 2) {
      void handleToggleMaximize();
    } else {
      void startWindowDragging();
    }
  }

  /**
   * Toggles maximize/restore on the desktop window and refreshes the button icon state.
   * @returns {Promise<void>}
   */
  async function handleToggleMaximize(): Promise<void> {
    await toggleMaximizeWindow();
    await syncWindowState();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="titlebar" on:mousedown={handleTitlebarMousedown}>
  <!-- Left: Brand (clears macOS traffic lights when windowed; shifts back flush in native fullscreen) -->
  <div
    class="flex items-center gap-2 pr-2 shrink-0 pointer-events-none transition-[padding] duration-150 {desktopRuntime &&
    macOS &&
    !fullscreen
      ? 'pl-[78px]'
      : 'pl-3'}"
  >
    <Logo variant="icon" size={22} />
    <span class="font-brand font-bold text-[13px] text-text-main tracking-tight">TireqX</span>
  </div>

  <!-- Center: Active Context Title (Full Drag Region) -->
  <div class="flex-1 flex items-center justify-center min-w-0 px-4 pointer-events-none">
    {#if subtitle}
      <span class="text-[12px] font-medium text-text-secondary truncate">{subtitle}</span>
    {/if}
  </div>

  <!-- Right: Native-style Slim Window Controls (Linux / Windows) -->
  <div class="flex items-center h-full shrink-0">
    {#if desktopRuntime && !macOS}
      <button
        type="button"
        on:click={() => void minimizeWindow()}
        title="Minimize"
        aria-label="Minimize window"
        class="titlebar-win-btn"
      >
        <Icon name="minus" size={13} strokeWidth={1.8} />
      </button>

      <button
        type="button"
        on:click={() => void handleToggleMaximize()}
        title={maximized ? 'Restore' : 'Maximize'}
        aria-label={maximized ? 'Restore window' : 'Maximize window'}
        class="titlebar-win-btn"
      >
        <Icon name={maximized ? 'restore' : 'square'} size={11} strokeWidth={1.8} />
      </button>

      <button
        type="button"
        on:click={() => void closeWindow()}
        title="Close"
        aria-label="Close window"
        class="titlebar-close-btn"
      >
        <Icon name="x" size={13} strokeWidth={1.8} />
      </button>
    {/if}
  </div>
</div>
