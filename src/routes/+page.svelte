<script lang="ts">
  import { onMount } from 'svelte';
  import Sidebar from '$lib/components/features/sidebar/Sidebar.svelte';
  import TitleBar from '$lib/components/ui/TitleBar.svelte';
  import RequestTabs from '$lib/components/features/request/RequestTabs.svelte';
  import UrlBar from '$lib/components/features/request/UrlBar.svelte';
  import ConfigArea from '$lib/components/features/request/ConfigArea.svelte';
  import SaveRequestModal from '$lib/components/features/request/SaveRequestModal.svelte';
  import EnvironmentEditor from '$lib/components/features/environments/EnvironmentEditor.svelte';
  import SettingsView from '$lib/components/features/settings/SettingsView.svelte';
  import ResponseArea from '$lib/components/features/response/ResponseArea.svelte';
  import ToastContainer from '$lib/components/ui/ToastContainer.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import {
    activeTab,
    addRequestTab,
    editingEnvironment,
    editingGlobals,
    flushPendingEnvironmentSaves,
    focusCollectionsSearch,
    initWorkspace,
    listenToBridge,
    persistWorkspaceSessionNow,
    requestSaveActiveTab,
    saveModalOpen,
    workspaceInitError
  } from '$lib/stores/requests';
  import { initSettings, settingsOpen } from '$lib/stores/settings';
  import { showToast } from '$lib/stores/toast';
  import { isMacOS, isTauri, setWindowTitle } from '$lib/services/tauri';

  let desktopRuntime = false;
  let macOS = false;
  let windowMaximized = false;
  let runtimeError: string | null = null;

  $: activeAppError = $workspaceInitError ?? runtimeError;

  /**
   * Formats an uncaught runtime error or promise rejection into a concise user-facing message.
   * @param {unknown} err - Error instance or thrown value.
   * @returns {string} Readable error summary.
   */
  function formatRuntimeError(err: unknown): string {
    if (err instanceof Error) return err.message || err.name;
    if (typeof err === 'string') return err;
    return 'An unexpected runtime error occurred.';
  }

  /**
   * Dismisses the global runtime error banner or retries workspace initialization.
   * @returns {void}
   */
  function dismissAppError(): void {
    workspaceInitError.set(null);
    runtimeError = null;
  }

  /**
   * Retries loading local workspace data from SQLite or reloads the application window.
   * @returns {Promise<void>}
   */
  async function retryRecovery(): Promise<void> {
    if ($workspaceInitError) {
      workspaceInitError.set(null);
      await initWorkspace();
    } else {
      window.location.reload();
    }
  }

  onMount(() => {
    desktopRuntime = isTauri();
    macOS = isMacOS();
    initSettings();
    const stopBridge = listenToBridge();
    void initWorkspace();

    const onError = (event: ErrorEvent) => {
      runtimeError = formatRuntimeError(event.error ?? event.message);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      runtimeError = formatRuntimeError(event.reason);
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('beforeunload', persistWorkspaceSessionNow);

    return () => {
      persistWorkspaceSessionNow();
      stopBridge();
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('beforeunload', persistWorkspaceSessionNow);
    };
  });

  $: windowTitle = $settingsOpen
    ? 'Settings — TireqX'
    : $editingGlobals
      ? 'Globals (Variables) — TireqX'
      : $editingEnvironment
        ? `${$editingEnvironment.name} (Environment) — TireqX`
        : $activeTab
          ? `${$activeTab.isDirty ? '• ' : ''}${$activeTab.name} — TireqX`
          : 'TireqX';

  $: titlebarSubtitle = $settingsOpen
    ? 'Settings'
    : $editingGlobals
      ? 'Globals'
      : $editingEnvironment
        ? $editingEnvironment.name
        : $activeTab
          ? `${$activeTab.isDirty ? '• ' : ''}${$activeTab.name}`
          : '';

  $: if (typeof window !== 'undefined') {
    void setWindowTitle(windowTitle);
  }

  /**
   * Handles global keyboard shortcuts (Ctrl/Cmd+S to save, Ctrl/Cmd+K to search collections).
   * @param {KeyboardEvent} e - Window keydown event.
   * @returns {void}
   */
  function handleGlobalKeydown(e: KeyboardEvent): void {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    const key = e.key.toLowerCase();

    if (key === 's') {
      e.preventDefault();
      if ($settingsOpen) {
        return;
      }
      if ($editingGlobals || $editingEnvironment) {
        const envName = $editingGlobals ? 'Globals' : $editingEnvironment!.name;
        void flushPendingEnvironmentSaves().then(() => {
          showToast({
            title: `Saved "${envName}"`,
            variant: 'success',
            durationMs: 2500
          });
        });
      } else if (!$saveModalOpen) {
        void requestSaveActiveTab();
      }
    } else if (key === 'k') {
      e.preventDefault();
      if (!$saveModalOpen) {
        focusCollectionsSearch();
      }
    } else if (key === 'n') {
      e.preventDefault();
      if (!$saveModalOpen) {
        addRequestTab();
      }
    }
  }
</script>

<svelte:window on:keydown={handleGlobalKeydown} />

<div class="app-shell {desktopRuntime && !macOS && !windowMaximized ? 'app-shell-rounded' : ''}">
  <TitleBar subtitle={titlebarSubtitle} bind:maximized={windowMaximized} />

  {#if activeAppError}
    <div
      role="alert"
      class="flex items-center justify-between gap-3 px-3.5 py-2 bg-red-500/10 border-b border-red-500/30 text-[12px] text-red-500 shrink-0"
    >
      <div class="flex items-center gap-2 min-w-0">
        <Icon name="alert-circle" size={14} className="shrink-0" />
        <span class="font-mono truncate" title={activeAppError}>{activeAppError}</span>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          on:click={() => void retryRecovery()}
          class="btn-chip py-0.5 px-2 text-[11px] border-red-500/30 text-red-500 hover:bg-red-500/10"
        >
          <Icon name="refresh" size={11} />
          <span>{$workspaceInitError ? 'Retry' : 'Reload'}</span>
        </button>
        <button
          type="button"
          on:click={dismissAppError}
          aria-label="Dismiss error"
          class="btn-ghost w-6 h-6 text-red-500 hover:bg-red-500/10"
        >
          <Icon name="x" size={13} />
        </button>
      </div>
    </div>
  {/if}

  <div class="flex flex-1 min-h-0 overflow-hidden">
    <Sidebar />

    <main class="flex-1 flex flex-col min-w-0">
      <RequestTabs />
      {#if $settingsOpen}
        <SettingsView />
      {:else if $editingEnvironment || $editingGlobals}
        <EnvironmentEditor />
      {:else}
        <UrlBar />
        <ConfigArea />
        <ResponseArea />
      {/if}
    </main>
  </div>
</div>

<SaveRequestModal />
<ToastContainer />
