<script lang="ts">
  import { onMount } from 'svelte';
  import Sidebar from '$lib/components/features/sidebar/Sidebar.svelte';
  import RequestTabs from '$lib/components/features/request/RequestTabs.svelte';
  import UrlBar from '$lib/components/features/request/UrlBar.svelte';
  import ConfigArea from '$lib/components/features/request/ConfigArea.svelte';
  import SaveRequestModal from '$lib/components/features/request/SaveRequestModal.svelte';
  import EnvironmentEditor from '$lib/components/features/environments/EnvironmentEditor.svelte';
  import SettingsView from '$lib/components/features/settings/SettingsView.svelte';
  import ResponseArea from '$lib/components/features/response/ResponseArea.svelte';
  import ToastContainer from '$lib/components/ui/ToastContainer.svelte';
  import {
    editingEnvironment,
    flushPendingEnvironmentSaves,
    focusCollectionsSearch,
    initWorkspace,
    requestSaveActiveTab,
    saveModalOpen
  } from '$lib/stores/requests';
  import { initSettings, settingsOpen } from '$lib/stores/settings';
  import { showToast } from '$lib/stores/toast';

  onMount(() => {
    initSettings();
    initWorkspace();
  });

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

<div class="flex h-screen bg-bg-main">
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

<SaveRequestModal />
<ToastContainer />
