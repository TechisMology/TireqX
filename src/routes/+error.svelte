<script lang="ts">
  import { page } from '$app/stores';
  import Icon from '$lib/components/ui/Icon.svelte';
  import Logo from '$lib/components/ui/Logo.svelte';

  let copied = false;

  $: statusCode = $page.status || 500;
  $: errorMessage = $page.error?.message || 'An unexpected application error occurred.';

  /**
   * Reloads the application WebView to attempt clean recovery.
   * @returns {void}
   */
  function handleReload(): void {
    window.location.reload();
  }

  /**
   * Copies the formatted error status and message to the system clipboard for bug reporting.
   * @returns {Promise<void>}
   */
  async function handleCopyError(): Promise<void> {
    try {
      await navigator.clipboard.writeText(`TireqX Error (${statusCode}): ${errorMessage}`);
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
  }
</script>

<div class="app-shell items-center justify-center p-6 select-none">
  <div class="config-card max-w-md w-full p-6 text-center space-y-4">
    <div class="flex justify-center">
      <Logo variant="icon" size={40} />
    </div>

    <div class="space-y-1">
      <h1 class="text-[16px] font-semibold text-text-main">
        Something went wrong ({statusCode})
      </h1>
      <p class="text-[12px] text-text-secondary leading-relaxed">
        TireqX encountered an unexpected error while rendering this view. Your local SQLite data is safe.
      </p>
    </div>

    <div class="error-detail-box text-red-500">
      {errorMessage}
    </div>

    <div class="flex items-center justify-center gap-2 pt-1">
      <button type="button" on:click={handleReload} class="btn-primary text-[12px] py-1.5 px-4">
        <Icon name="refresh" size={13} />
        <span>Reload App</span>
      </button>
      <button
        type="button"
        on:click={() => void handleCopyError()}
        class="btn-secondary text-[12px] py-1.5 px-3"
      >
        <Icon name={copied ? 'check' : 'copy'} size={13} className={copied ? 'text-emerald-600' : ''} />
        <span>{copied ? 'Copied' : 'Copy Details'}</span>
      </button>
    </div>
  </div>
</div>
