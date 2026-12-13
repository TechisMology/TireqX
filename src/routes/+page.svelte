<script lang="ts">
  import { onMount } from 'svelte';
  import Sidebar from '$lib/components/features/sidebar/Sidebar.svelte';
  import RequestTabs from '$lib/components/features/request/RequestTabs.svelte';
  import UrlBar from '$lib/components/features/request/UrlBar.svelte';
  import ConfigArea from '$lib/components/features/request/ConfigArea.svelte';
  import SaveRequestModal from '$lib/components/features/request/SaveRequestModal.svelte';
  import ResponseArea from '$lib/components/features/response/ResponseArea.svelte';
  import ToastContainer from '$lib/components/ui/ToastContainer.svelte';
  import {
    focusCollectionsSearch,
    initWorkspace,
    requestSaveActiveTab,
    saveModalOpen
  } from '$lib/stores/requests';

  onMount(() => {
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
      if (!$saveModalOpen) {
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
    <UrlBar />
    <ConfigArea />
    <ResponseArea />
  </main>
</div>

<SaveRequestModal />
<ToastContainer />
