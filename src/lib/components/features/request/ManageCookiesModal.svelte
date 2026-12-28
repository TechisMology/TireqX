<script lang="ts">
  import Modal from '$lib/components/ui/Modal.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Select from '$lib/components/ui/Select.svelte';

  const SAME_SITE_OPTIONS = [
    { value: '', label: 'SameSite: Default' },
    { value: 'Lax', label: 'SameSite: Lax' },
    { value: 'Strict', label: 'SameSite: Strict' },
    { value: 'None', label: 'SameSite: None' }
  ];
  import type { CookieItem } from '$lib/services/tauri';
  import {
    activeTab,
    clearCookieJar,
    cookies,
    refreshCookies,
    removeCookieItem,
    saveCookieItem
  } from '$lib/stores/requests';
  import { showToast } from '$lib/stores/toast';

  export let open = false;

  let newDomainInput = '';
  let selectedDomain = '';
  let extraDomains: string[] = [];

  // Inline add/edit cookie form state
  let editingId = '';
  let formName = '';
  let formValue = '';
  let formPath = '/';
  let formSameSite = '';
  let formSecure = false;
  let formHttpOnly = false;
  let formHostOnly = true;
  let saving = false;
  let formError: string | null = null;
  let wasOpen = false;

  /**
   * Extracts a lowercase hostname from a URL string when possible.
   * @param {string} rawUrl - Active request URL.
   * @returns {string} Extracted hostname, or empty string if unavailable.
   */
  function extractHost(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.startsWith('{{')) return '';
    try {
      const parsed = new URL(trimmed.includes('://') ? trimmed : `http://${trimmed}`);
      return parsed.hostname.toLowerCase();
    } catch {
      return '';
    }
  }

  $: groupedByDomain = (() => {
    const map = new Map<string, CookieItem[]>();
    for (const dom of extraDomains) {
      if (!map.has(dom)) map.set(dom, []);
    }
    for (const ck of $cookies) {
      const list = map.get(ck.domain) ?? [];
      list.push(ck);
      map.set(ck.domain, list);
    }
    return map;
  })();

  $: domainList = Array.from(groupedByDomain.keys()).sort();
  $: domainCookies = selectedDomain ? (groupedByDomain.get(selectedDomain) ?? []) : [];

  /**
   * Initializes modal domain selection when opened, pre-selecting the active request's hostname when available.
   * @returns {void}
   */
  function initModalState(): void {
    void refreshCookies();
    const storedDomains = Array.from(new Set($cookies.map((ck) => ck.domain))).sort();
    const activeHost = extractHost($activeTab?.url ?? '');
    if (activeHost) {
      selectedDomain = activeHost;
      if (!storedDomains.includes(activeHost) && !extraDomains.includes(activeHost)) {
        extraDomains = [...extraDomains, activeHost];
      }
    } else if (!selectedDomain || (!storedDomains.includes(selectedDomain) && !extraDomains.includes(selectedDomain))) {
      selectedDomain = storedDomains[0] ?? extraDomains[0] ?? '';
    }
    resetForm();
  }

  $: if (open && !wasOpen) {
    wasOpen = true;
    initModalState();
  } else if (!open && wasOpen) {
    wasOpen = false;
    formError = null;
  }

  /**
   * Resets the inline cookie editor fields for creating a new cookie under the selected domain.
   * @returns {void}
   */
  function resetForm(): void {
    editingId = '';
    formName = '';
    formValue = '';
    formPath = '/';
    formSameSite = '';
    formSecure = false;
    formHttpOnly = false;
    formHostOnly = true;
    formError = null;
  }

  /**
   * Populates the inline cookie editor with an existing cookie's values.
   * @param {CookieItem} ck - Cookie item to edit.
   * @returns {void}
   */
  function startEdit(ck: CookieItem): void {
    editingId = ck.id;
    formName = ck.name;
    formValue = ck.value;
    formPath = ck.path || '/';
    formSameSite = ck.sameSite || '';
    formSecure = ck.secure;
    formHttpOnly = ck.httpOnly;
    formHostOnly = ck.hostOnly;
    formError = null;
  }

  /**
   * Adds a new domain entry to the left list and selects it for cookie creation.
   * @returns {void}
   */
  function handleAddDomain(): void {
    const cleaned = newDomainInput.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/^\.+/, '').toLowerCase();
    if (!cleaned) return;
    if (!extraDomains.includes(cleaned) && !groupedByDomain.has(cleaned)) {
      extraDomains = [...extraDomains, cleaned];
    }
    selectedDomain = cleaned;
    newDomainInput = '';
    resetForm();
  }

  /**
   * Persists the current cookie form values into the encrypted SQLite Cookie Jar.
   * @returns {Promise<void>}
   */
  async function handleSaveCookie(): Promise<void> {
    if (!selectedDomain) {
      formError = 'Select or add a domain first.';
      return;
    }
    if (!formName.trim()) {
      formError = 'Cookie name cannot be empty.';
      return;
    }

    saving = true;
    formError = null;
    try {
      await saveCookieItem({
        id: editingId,
        domain: selectedDomain,
        path: formPath.trim() || '/',
        name: formName.trim(),
        value: formValue,
        expiresAt: null,
        secure: formSecure,
        httpOnly: formHttpOnly,
        sameSite: formSameSite,
        hostOnly: formHostOnly,
        updatedAt: Date.now()
      });
      showToast({
        title: editingId ? 'Cookie updated' : 'Cookie saved',
        message: `${formName.trim()} (${selectedDomain})`,
        variant: 'success',
        durationMs: 2200
      });
      resetForm();
    } catch (err) {
      formError = err instanceof Error ? err.message : String(err);
    } finally {
      saving = false;
    }
  }

  /**
   * Removes a single cookie from the jar.
   * @param {CookieItem} ck - Cookie record to delete.
   * @returns {Promise<void>}
   */
  async function handleDeleteCookie(ck: CookieItem): Promise<void> {
    await removeCookieItem(ck.id);
    if (editingId === ck.id) resetForm();
  }

  /**
   * Clears all cookies for the currently selected domain.
   * @returns {Promise<void>}
   */
  async function handleClearDomain(): Promise<void> {
    if (!selectedDomain) return;
    const dom = selectedDomain;
    await clearCookieJar(dom);
    extraDomains = extraDomains.filter((d) => d !== dom);
    selectedDomain = domainList.find((d) => d !== dom) ?? '';
    resetForm();
    showToast({ title: `Cleared cookies for ${dom}`, variant: 'info', durationMs: 2200 });
  }

  /**
   * Clears every cookie across all domains.
   * @returns {Promise<void>}
   */
  async function handleClearAll(): Promise<void> {
    await clearCookieJar(null);
    extraDomains = [];
    selectedDomain = '';
    resetForm();
    showToast({ title: 'Cleared all cookies', variant: 'info', durationMs: 2200 });
  }
</script>

<Modal bind:open title="Manage Cookies" maxWidthClass="max-w-3xl">
  <div class="space-y-3">
    <p class="text-[12px] text-text-secondary">
      Cookies received from <code class="font-mono text-[11px]">Set-Cookie</code> headers are stored
      encrypted locally and automatically sent with matching domain &amp; path requests.
    </p>

    <!-- Add Domain Bar -->
    <form on:submit|preventDefault={handleAddDomain} class="flex items-center gap-2">
      <div class="input-box flex-1">
        <Icon name="cookie" size={14} className="text-text-muted shrink-0" />
        <input
          type="text"
          bind:value={newDomainInput}
          placeholder="Add domain (e.g. api.example.com or localhost)"
          class="input-base w-full text-[12px] font-mono"
        />
      </div>
      <button type="submit" class="btn-secondary text-[12px] py-1.5 px-3 shrink-0">
        <Icon name="plus" size={13} />
        <span>Add Domain</span>
      </button>
    </form>

    <div class="grid grid-cols-[210px_1fr] gap-3 min-h-[300px]">
      <!-- Left: Domains -->
      <div class="border border-border rounded-lg bg-bg-main flex flex-col overflow-hidden">
        <div class="px-2.5 py-2 border-b border-border flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          <span>Domains ({domainList.length})</span>
          {#if $cookies.length > 0}
            <button
              type="button"
              on:click={() => void handleClearAll()}
              class="text-[11px] font-medium normal-case text-red-500 hover:underline cursor-pointer"
            >
              Clear All
            </button>
          {/if}
        </div>

        <div class="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {#if domainList.length === 0}
            <div class="p-3 text-[11px] text-text-muted text-center">
              No cookies saved yet. Send a request or add a domain above.
            </div>
          {:else}
            {#each domainList as dom (dom)}
              {@const count = groupedByDomain.get(dom)?.length ?? 0}
              <button
                type="button"
                on:click={() => {
                  selectedDomain = dom;
                  resetForm();
                }}
                class="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-left text-[12px] cursor-pointer transition-colors {selectedDomain ===
                dom
                  ? 'bg-primary-subtle text-primary font-medium'
                  : 'text-text-main hover:bg-bg-surface-subtle'}"
              >
                <span class="font-mono truncate">{dom}</span>
                <span class="tab-badge shrink-0">{count}</span>
              </button>
            {/each}
          {/if}
        </div>
      </div>

      <!-- Right: Cookies for selected domain + Editor -->
      <div class="border border-border rounded-lg bg-bg-main flex flex-col overflow-hidden">
        {#if !selectedDomain}
          <EmptyState
            icon="cookie"
            message="Select a domain on the left or add one above to view and edit its cookies."
          />
        {:else}
          <div class="px-3 py-2 border-b border-border flex items-center justify-between gap-2 bg-bg-surface">
            <span class="font-mono text-[12px] font-semibold text-text-main truncate">
              {selectedDomain}
            </span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                on:click={resetForm}
                class="text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                + New Cookie
              </button>
              {#if domainCookies.length > 0}
                <button
                  type="button"
                  on:click={() => void handleClearDomain()}
                  class="text-[11px] font-medium text-red-500 hover:underline cursor-pointer"
                >
                  Clear Domain
                </button>
              {/if}
            </div>
          </div>

          <!-- Existing cookies list -->
          <div class="max-h-36 overflow-y-auto divide-y divide-border/70 bg-bg-surface">
            {#if domainCookies.length === 0}
              <div class="px-3 py-4 text-[12px] text-text-muted text-center">
                No cookies stored for {selectedDomain}. Add one below.
              </div>
            {:else}
              {#each domainCookies as ck (ck.id)}
                <div
                  class="flex items-center gap-2 px-3 py-1.5 text-[12px] hover:bg-bg-surface-subtle/60 {editingId ===
                  ck.id
                    ? 'bg-primary-subtle/40'
                    : ''}"
                >
                  <button
                    type="button"
                    on:click={() => startEdit(ck)}
                    class="flex-1 min-w-0 text-left cursor-pointer"
                    title="Click to edit cookie"
                  >
                    <div class="flex items-center gap-1.5">
                      <span class="font-mono font-semibold text-text-main truncate">{ck.name}</span>
                      <span class="font-mono text-[11px] text-text-muted truncate">= {ck.value}</span>
                    </div>
                    <div class="flex items-center gap-1.5 text-[10px] text-text-muted mt-0.5">
                      <span>Path={ck.path}</span>
                      {#if ck.httpOnly}<span class="kbd-badge">HttpOnly</span>{/if}
                      {#if ck.secure}<span class="kbd-badge">Secure</span>{/if}
                      {#if ck.sameSite}<span class="kbd-badge">SameSite={ck.sameSite}</span>{/if}
                    </div>
                  </button>
                  <IconButton
                    icon="trash"
                    size={13}
                    title="Delete cookie"
                    on:click={() => void handleDeleteCookie(ck)}
                    className="text-text-muted hover:text-red-500 shrink-0"
                  />
                </div>
              {/each}
            {/if}
          </div>

          <!-- Add / Edit Form -->
          <form
            on:submit|preventDefault={handleSaveCookie}
            class="p-3 border-t border-border bg-bg-main space-y-2.5 mt-auto"
          >
            <div class="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              {editingId ? 'Edit Cookie' : 'Add Cookie'}
            </div>

            <div class="grid grid-cols-2 gap-2">
              <input
                type="text"
                bind:value={formName}
                placeholder="Cookie name (e.g. session_id)"
                class="input-box input-base text-[12px] font-mono"
              />
              <input
                type="text"
                bind:value={formValue}
                placeholder="Cookie value"
                class="input-box input-base text-[12px] font-mono"
              />
            </div>

            <div class="grid grid-cols-2 gap-2">
              <input
                type="text"
                bind:value={formPath}
                placeholder="Path (default /)"
                class="input-box input-base text-[12px] font-mono"
              />
              <Select
                bind:value={formSameSite}
                options={SAME_SITE_OPTIONS}
                size="sm"
              />
            </div>

            <div class="flex items-center justify-between gap-2 pt-0.5">
              <div class="flex items-center gap-3 text-[11px] text-text-secondary">
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" bind:checked={formSecure} class="accent-primary" />
                  <span>Secure</span>
                </label>
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" bind:checked={formHttpOnly} class="accent-primary" />
                  <span>HttpOnly</span>
                </label>
                <label class="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" bind:checked={formHostOnly} class="accent-primary" />
                  <span>HostOnly</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={saving || !formName.trim()}
                class="btn-primary text-[11px] py-1 px-3 disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingId ? 'Update' : 'Save Cookie'}
              </button>
            </div>

            {#if formError}
              <p class="font-mono text-[11px] text-red-500">{formError}</p>
            {/if}
          </form>
        {/if}
      </div>
    </div>
  </div>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (open = false)}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Close
    </button>
  </svelte:fragment>
</Modal>
