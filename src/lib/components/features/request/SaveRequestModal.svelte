<script lang="ts">
  import { tick } from 'svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import {
    activeTab,
    collections,
    createNewCollection,
    isSavingTab,
    saveActiveTab,
    saveModalMode,
    saveModalOpen
  } from '$lib/stores/requests';

  let requestName = '';
  let selectedCollectionId = '';
  let creatingCollection = false;
  let newCollectionName = '';
  let nameInputEl: HTMLInputElement | undefined;
  let wasOpen = false;

  /**
   * Derives a clean default request name from a tab's current name or URL.
   * @param {string} name - Current tab name.
   * @param {string} url - Current tab URL.
   * @returns {string} Suggested request name for the save dialog.
   */
  function suggestRequestName(name: string, url: string): string {
    if (name.trim() && name !== 'Untitled Request') {
      return name;
    }
    const cleanUrl = url.trim().replace(/^https?:\/\//i, '').split('?')[0];
    return cleanUrl ? cleanUrl.slice(0, 40) : 'Untitled Request';
  }

  /**
   * Initializes modal form fields and focuses the name input when opened.
   * @returns {Promise<void>}
   */
  async function initializeForm(): Promise<void> {
    if (!$activeTab) return;
    const baseName = suggestRequestName($activeTab.name, $activeTab.url);
    requestName =
      $saveModalMode === 'save-as' && $activeTab.savedRequestId
        ? `${baseName} (Copy)`
        : baseName;
    selectedCollectionId = $activeTab.collectionId ?? $collections[0]?.id ?? '';
    creatingCollection = $collections.length === 0;
    newCollectionName = '';

    await tick();
    nameInputEl?.focus();
    nameInputEl?.select();
  }

  $: if ($saveModalOpen && !wasOpen) {
    wasOpen = true;
    void initializeForm();
  } else if (!$saveModalOpen && wasOpen) {
    wasOpen = false;
  }

  /**
   * Saves the active request with the chosen name and target collection, creating a collection first if needed.
   * @returns {Promise<void>}
   */
  async function handleConfirmSave(): Promise<void> {
    if (!$activeTab || $isSavingTab) return;

    let targetCollectionId = selectedCollectionId;
    if (creatingCollection && newCollectionName.trim()) {
      const created = await createNewCollection(newCollectionName.trim());
      if (created) {
        targetCollectionId = created.id;
      }
    }

    await saveActiveTab(requestName, targetCollectionId || undefined, $saveModalMode === 'save-as');
    saveModalMode.set('save');
    saveModalOpen.set(false);
  }
</script>

<Modal
  bind:open={$saveModalOpen}
  title={$saveModalMode === 'save-as' ? 'Save Request As' : 'Save Request'}
>
  <form id="save-request-form" on:submit|preventDefault={handleConfirmSave} class="space-y-4">
    {#if $activeTab}
      <div class="flex items-center gap-2 px-3 py-2 rounded-lg bg-bg-main border border-border text-[12px]">
        <MethodBadge method={$activeTab.method} size="sm" />
        <span class="font-mono text-text-secondary truncate">
          {$activeTab.url || 'No URL entered'}
        </span>
      </div>
    {/if}

    <div class="flex flex-col gap-1.5">
      <label for="save-request-name" class="text-[12px] font-medium text-text-secondary">
        Request Name
      </label>
      <div class="input-box">
        <input
          bind:this={nameInputEl}
          id="save-request-name"
          type="text"
          bind:value={requestName}
          placeholder="e.g. Get User Profile"
          class="input-base w-full text-[13px]"
        />
      </div>
    </div>

    <div class="flex flex-col gap-1.5">
      <div class="flex items-center justify-between">
        <label for="save-request-collection" class="text-[12px] font-medium text-text-secondary">
          Save to Collection
        </label>
        {#if $collections.length > 0}
          <button
            type="button"
            on:click={() => (creatingCollection = !creatingCollection)}
            class="text-[11px] font-medium text-primary hover:underline cursor-pointer"
          >
            {creatingCollection ? 'Select existing' : '+ New collection'}
          </button>
        {/if}
      </div>

      {#if creatingCollection}
        <div class="input-box">
          <Icon name="folder-plus" size={14} className="text-text-muted shrink-0" />
          <input
            type="text"
            bind:value={newCollectionName}
            placeholder="New collection name (default: My Collection)"
            class="input-base w-full text-[13px]"
          />
        </div>
      {:else}
        <div class="input-box">
          <Icon name="folder" size={14} className="text-text-muted shrink-0" />
          <select
            id="save-request-collection"
            bind:value={selectedCollectionId}
            class="input-base w-full text-[13px] cursor-pointer"
          >
            {#each $collections as col (col.id)}
              <option value={col.id}>{col.name}</option>
            {/each}
          </select>
        </div>
      {/if}
    </div>
  </form>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => saveModalOpen.set(false)}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="submit"
      form="save-request-form"
      disabled={$isSavingTab}
      class="btn-primary text-[12px] py-1.5 px-4 disabled:opacity-60"
    >
      {$isSavingTab ? 'Saving...' : 'Save'}
    </button>
  </svelte:fragment>
</Modal>
