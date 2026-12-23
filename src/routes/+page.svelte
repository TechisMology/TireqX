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
  import {
    activeTab,
    editingEnvironment,
    flushPendingEnvironmentSaves,
    focusCollectionsSearch,
    initWorkspace,
    requestSaveActiveTab,
    saveModalOpen
  } from '$lib/stores/requests';
  import { initSettings, settingsOpen } from '$lib/stores/settings';
  import { showToast } from '$lib/stores/toast';
  import { isMacOS, isTauri, setWindowTitle } from '$lib/services/tauri';

  let desktopRuntime = false;
  let macOS = false;
  let windowMaximized = false;

  onMount(() => {
    desktopRuntime = isTauri();
    macOS = isMacOS();
    initSettings();
    initWorkspace();
  });

  $: windowTitle = $settingsOpen
    ? 'Settings — TireqX'
    : $editingEnvironment
      ? `${$editingEnvironment.name} (Environment) — TireqX`
      : $activeTab
        ? `${$activeTab.isDirty ? '• ' : ''}${$activeTab.name} — TireqX`
        : 'TireqX';

  $: titlebarSubtitle = $settingsOpen
    ? 'Settings'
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
      if ($editingEnvironment) {
        const envName = $editingEnvironment.name;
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
    }
  }
</script>

<svelte:window on:keydown={handleGlobalKeydown} />

<div class="app-shell {desktopRuntime && !macOS && !windowMaximized ? 'app-shell-rounded' : ''}">
  <TitleBar subtitle={titlebarSubtitle} bind:maximized={windowMaximized} />

  <div class="flex flex-1 min-h-0 overflow-hidden">
    <Sidebar />

    <main class="flex-1 flex flex-col min-w-0">
      <RequestTabs />
      {#if $settingsOpen}
        <SettingsView />
      {:else if $editingEnvironment}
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
