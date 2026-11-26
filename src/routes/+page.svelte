<script lang="ts">
  import Sidebar from '$lib/components/layout/Sidebar.svelte';
  import RequestTabs from '$lib/components/request/RequestTabs.svelte';
  import UrlBar from '$lib/components/request/UrlBar.svelte';
  import ConfigArea from '$lib/components/request/ConfigArea.svelte';
  import ResponseArea from '$lib/components/response/ResponseArea.svelte';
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
