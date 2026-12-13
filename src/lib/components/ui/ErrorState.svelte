<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import { parseRequestError } from '$lib/utils/response';

  export let error: string;
  export let onRetry: (() => void) | undefined = undefined;

  let copied = false;

  $: info = parseRequestError(error);

  /**
   * Copies the technical error message to the clipboard and shows brief feedback.
   * @returns {Promise<void>}
   */
  async function copyError(): Promise<void> {
    await navigator.clipboard.writeText(info.detail);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<div class="error-state">
  <div class="w-full max-w-[480px] flex flex-col items-center text-center gap-3">
    <div class="error-icon-wrap">
      <Icon name="alert-circle" size={20} />
    </div>

    <div class="space-y-1">
      <h3 class="text-[14px] font-semibold text-text-main">{info.title}</h3>
      <p class="text-[12px] text-text-secondary leading-relaxed">{info.hint}</p>
    </div>

    <div class="error-detail-box">
      {info.detail}
    </div>

    <div class="flex items-center gap-2 pt-1">
      {#if onRetry}
        <button type="button" on:click={onRetry} class="btn-chip">
          <Icon name="refresh" size={13} className="text-text-secondary" />
          <span>Retry</span>
        </button>
      {/if}
      <button type="button" on:click={copyError} class="btn-chip text-text-secondary hover:text-text-main">
        <Icon name={copied ? 'check' : 'copy'} size={13} />
        <span>{copied ? 'Copied' : 'Copy Error'}</span>
      </button>
    </div>
  </div>
</div>
