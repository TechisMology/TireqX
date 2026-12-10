<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import {
    activeTab,
    HTTP_METHODS,
    sendActiveRequest,
    updateActiveMethod,
    updateActiveUrl,
    type HttpMethod
  } from '$lib/stores/requests';

  let methodOpen = false;

  $: currentMethod = $activeTab?.method ?? 'GET';
  $: currentUrl = $activeTab?.url ?? '';
  $: isSending = $activeTab?.isSending ?? false;

  function selectMethod(method: HttpMethod) {
    updateActiveMethod(method);
    methodOpen = false;
  }

  function handleUrlInput(e: Event) {
    updateActiveUrl((e.currentTarget as HTMLInputElement).value);
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !isSending) {
      sendActiveRequest();
    }
  }
</script>

<div class="relative z-20 p-3.5 bg-bg-surface flex gap-3 border-b border-border items-center">
  <div class="flex-1 flex border border-border rounded-lg bg-bg-surface focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20 shadow-2xs transition-all h-9">
    <Dropdown bind:open={methodOpen} className="h-full" menuClass="min-w-[140px]">
      <button
        slot="trigger"
        type="button"
        on:click={() => (methodOpen = !methodOpen)}
        aria-haspopup="menu"
        aria-expanded={methodOpen}
        class="flex items-center justify-between gap-2 px-3 h-full min-w-[92px] border-r border-border rounded-l-[7px] cursor-pointer bg-bg-surface-subtle/50 hover:bg-bg-surface-subtle transition-colors"
      >
        <MethodBadge method={currentMethod} size="md" />
        <Icon name="chevron-down" size={14} className="text-text-muted transition-transform duration-150 {methodOpen ? 'rotate-180' : ''}" />
      </button>

      {#each HTTP_METHODS as m}
        <button
          type="button"
          role="menuitem"
          on:click={() => selectMethod(m)}
          class="dropdown-item {currentMethod === m ? 'dropdown-item-active' : ''}"
        >
          <MethodBadge method={m} size="sm" />
          {#if currentMethod === m}
            <Icon name="check" size={13} className="text-primary shrink-0" />
          {/if}
        </button>
      {/each}
    </Dropdown>

    <input
      type="text"
      value={currentUrl}
      on:input={handleUrlInput}
      on:keydown={handleKeydown}
      placeholder="Enter request URL (e.g. https://jsonplaceholder.typicode.com/users)"
      class="input-base flex-1 px-3 text-[13px] font-mono rounded-r-[7px]"
    />
  </div>

  <button
    type="button"
    disabled={isSending || !currentUrl.trim()}
    on:click={sendActiveRequest}
    class="btn-primary h-9 font-semibold text-[13px] disabled:opacity-60 disabled:cursor-not-allowed"
  >
    <Icon name="send" size={15} />
    <span>{isSending ? 'Sending...' : 'Send'}</span>
  </button>
</div>
