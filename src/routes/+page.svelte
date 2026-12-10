<script lang="ts">
  import { onMount } from 'svelte';
  import Sidebar from '$lib/components/features/sidebar/Sidebar.svelte';
  import RequestTabs from '$lib/components/features/request/RequestTabs.svelte';
  import UrlBar from '$lib/components/features/request/UrlBar.svelte';
  import ConfigArea from '$lib/components/features/request/ConfigArea.svelte';
  import ResponseArea from '$lib/components/features/response/ResponseArea.svelte';
  import { initWorkspace } from '$lib/stores/requests';

  onMount(() => {
    initWorkspace();
  });
</script>

<div class="flex h-screen bg-bg-main">
  <Sidebar />

  <main class="flex-1 flex flex-col min-w-0">
    <RequestTabs />
    <UrlBar />
    <ConfigArea />
    <ResponseArea />
  </main>
</div>
