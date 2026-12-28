<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import VariableInput from '$lib/components/ui/VariableInput.svelte';
  import {
    activeTab,
    applyCurlToActiveTab,
    HTTP_METHODS,
    sendActiveRequest,
    updateActiveMethod,
    updateActiveUrl,
    type HttpMethod
  } from '$lib/stores/requests';
  import { showToast } from '$lib/stores/toast';
  import { isCurlCommand, parseCurlCommand } from '$lib/utils/curlImport';

  let methodOpen = false;

  $: currentMethod = $activeTab?.method ?? 'GET';
  $: currentUrl = $activeTab?.url ?? '';
  $: isSending = $activeTab?.isSending ?? false;

  /**
   * Selects an HTTP method from the dropdown and closes the menu.
   * @param {HttpMethod} method - Selected HTTP method.
   * @returns {void}
   */
  function selectMethod(method: HttpMethod) {
    updateActiveMethod(method);
    methodOpen = false;
  }

  /**
   * Updates the active URL or automatically parses and applies a pasted `curl` command.
   * @param {string} value - Raw text entered or pasted into the URL bar.
   * @returns {void}
   */
  function handleUrlInput(value: string): void {
    if (isCurlCommand(value)) {
      try {
        const parsed = parseCurlCommand(value);
        applyCurlToActiveTab(parsed);
        showToast({
          title: 'Imported from cURL',
          message: `${parsed.method} ${parsed.url}`,
          variant: 'success',
          durationMs: 2500
        });
        return;
      } catch {
        // Fall through to normal URL entry while user is still typing
      }
    }
    updateActiveUrl(value);
  }

  /**
   * Submits the active request when Enter is pressed inside the URL bar.
   * @param {KeyboardEvent} e - Keydown event forwarded from the URL input.
   * @returns {void}
   */
  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !isSending) {
      sendActiveRequest();
    }
  }
</script>

<div class="relative z-[25] p-3.5 bg-bg-surface flex gap-3 border-b border-border items-center">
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

    <VariableInput
      value={currentUrl}
      onInput={handleUrlInput}
      onKeydown={handleKeydown}
      placeholder="Enter request URL or paste cURL"
      className="input-base flex-1 min-w-0 px-3 text-[13px] font-mono rounded-r-[7px]"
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
