<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import PanelHeader from '$lib/components/ui/PanelHeader.svelte';
  import SearchInput from '$lib/components/ui/SearchInput.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import ExportCollectionModal from './ExportCollectionModal.svelte';
  import ImportCollectionModal from './ImportCollectionModal.svelte';
  import type { CollectionWithRequests, RequestItem } from '$lib/services/tauri';
  import {
    activeTab,
    collectionSearchFocusPending,
    collections,
    createNewCollection,
    duplicateSavedRequest,
    openNewRequestTab,
    openRequestInTab,
    removeCollectionItem,
    removeSavedRequest,
    renameCollectionItem,
    renameSavedRequest
  } from '$lib/stores/requests';

  type ActionMenuState =
    | { kind: 'collection'; col: CollectionWithRequests; x: number; y: number }
    | { kind: 'request'; req: RequestItem; x: number; y: number };

  type RenameTarget =
    | { kind: 'collection'; id: string }
    | { kind: 'request'; id: string };

  type DeleteConfirmTarget =
    | { kind: 'collection'; col: CollectionWithRequests }
    | { kind: 'request'; req: RequestItem };

  let searchQuery = '';
  let createModalOpen = false;
  let newCollectionName = '';
  let creatingCollection = false;
  let headerMoreOpen = false;
  let searchInputRef: SearchInput | undefined;
  let createInputEl: HTMLInputElement | undefined;
  let renameInputEl: HTMLInputElement | undefined;

  let actionMenu: ActionMenuState | null = null;
  let actionMenuEl: HTMLDivElement | undefined;
  let renamingTarget: RenameTarget | null = null;
  let renameValue = '';
  let deleteConfirmTarget: DeleteConfirmTarget | null = null;
  let deleteModalOpen = false;
  let deleting = false;
  let exportTarget: CollectionWithRequests | null = null;
  let exportModalOpen = false;
  let importModalOpen = false;

  let expandedFolders: Record<string, boolean> = {
    'user-service': true
  };

  /**
   * Focuses and selects the collections search input when requested by the global shortcut.
   * @returns {Promise<void>}
   */
  async function consumeFocusRequest(): Promise<void> {
    collectionSearchFocusPending.set(false);
    await tick();
    searchInputRef?.focus();
  }

  $: if ($collectionSearchFocusPending && searchInputRef) {
    void consumeFocusRequest();
  }

  $: if (!deleteModalOpen) {
    deleteConfirmTarget = null;
  }

  $: if (!exportModalOpen) {
    exportTarget = null;
  }

  /**
   * Filters collections and their nested requests by name, method, or URL.
   * @param {CollectionWithRequests[]} list - Full list of collections.
   * @param {string} query - Raw search query string.
   * @returns {CollectionWithRequests[]} Matching collections with filtered requests.
   */
  function filterCollections(
    list: CollectionWithRequests[],
    query: string
  ): CollectionWithRequests[] {
    const q = query.trim().toLowerCase();
    if (!q) return list;

    return list
      .map((col) => {
        const folderMatches = col.name.toLowerCase().includes(q);
        if (folderMatches) return col;

        const matchingRequests = col.requests.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.url.toLowerCase().includes(q) ||
            r.method.toLowerCase().includes(q)
        );
        return { ...col, requests: matchingRequests };
      })
      .filter((col) => col.name.toLowerCase().includes(q) || col.requests.length > 0);
  }

  /**
   * Toggles the expanded/collapsed state of a collection folder in the sidebar tree.
   * @param {string} id - Collection ID to toggle.
   * @returns {void}
   */
  function toggleFolder(id: string): void {
    expandedFolders = {
      ...expandedFolders,
      [id]: !expandedFolders[id]
    };
  }

  /**
   * Expands every collection folder in the tree and closes the header menu.
   * @returns {void}
   */
  function expandAllFolders(): void {
    const next: Record<string, boolean> = {};
    for (const col of $collections) {
      next[col.id] = true;
    }
    expandedFolders = next;
    headerMoreOpen = false;
  }

  /**
   * Collapses every collection folder in the tree and closes the header menu.
   * @returns {void}
   */
  function collapseAllFolders(): void {
    expandedFolders = {};
    headerMoreOpen = false;
  }

  /**
   * Opens the Create Collection popup dialog and focuses the collection name input.
   * @returns {Promise<void>}
   */
  async function openCreateModal(): Promise<void> {
    newCollectionName = '';
    createModalOpen = true;
    await tick();
    createInputEl?.focus();
  }

  /**
   * Creates a new collection from the popup modal form, expands it, and closes the modal.
   * @returns {Promise<void>}
   */
  async function handleCreateCollection(): Promise<void> {
    if (!newCollectionName.trim() || creatingCollection) return;
    creatingCollection = true;
    try {
      const created = await createNewCollection(newCollectionName);
      if (created) {
        expandedFolders = { ...expandedFolders, [created.id]: true };
      }
      newCollectionName = '';
      createModalOpen = false;
    } finally {
      creatingCollection = false;
    }
  }

  /**
   * Computes viewport-safe coordinates and opens the action menu for a collection folder.
   * @param {CollectionWithRequests} col - Target collection item.
   * @param {MouseEvent} e - Trigger button click or contextmenu event.
   * @returns {void}
   */
  function openCollectionMenu(col: CollectionWithRequests, e: MouseEvent): void {
    const pos = resolveMenuPosition(e);
    actionMenu = { kind: 'collection', col, x: pos.x, y: pos.y };
  }

  /**
   * Computes viewport-safe coordinates and opens the action menu for a saved request.
   * @param {RequestItem} req - Target saved request item.
   * @param {MouseEvent} e - Trigger button click or contextmenu event.
   * @returns {void}
   */
  function openRequestMenu(req: RequestItem, e: MouseEvent): void {
    const pos = resolveMenuPosition(e);
    actionMenu = { kind: 'request', req, x: pos.x, y: pos.y };
  }

  /**
   * Derives clamped floating menu coordinates from either a button rect or pointer position.
   * @param {MouseEvent} e - Mouse click or contextmenu event.
   * @returns {{ x: number; y: number }} Clamped viewport coordinates.
   */
  function resolveMenuPosition(e: MouseEvent): { x: number; y: number } {
    const menuWidth = 176;
    const menuHeight = 176;
    let rawX = e.clientX;
    let rawY = e.clientY;

    if (e.type === 'click' && e.currentTarget instanceof HTMLElement) {
      const rect = e.currentTarget.getBoundingClientRect();
      rawX = rect.right - menuWidth;
      rawY = rect.bottom + 4;
    }

    return {
      x: Math.max(8, Math.min(rawX, window.innerWidth - menuWidth - 8)),
      y: Math.max(8, Math.min(rawY, window.innerHeight - menuHeight - 8))
    };
  }

  /**
   * Starts inline renaming for a collection or saved request and focuses the input.
   * @param {RenameTarget} target - Target kind and ID to rename.
   * @param {string} currentName - Current display name to prefill.
   * @returns {Promise<void>}
   */
  async function startRename(target: RenameTarget, currentName: string): Promise<void> {
    actionMenu = null;
    renamingTarget = target;
    renameValue = currentName;
    await tick();
    renameInputEl?.focus();
    renameInputEl?.select();
  }

  /**
   * Saves the inline rename value to SQLite and clears the rename state.
   * @returns {Promise<void>}
   */
  async function commitRename(): Promise<void> {
    const target = renamingTarget;
    if (!target) return;
    renamingTarget = null;

    const trimmed = renameValue.trim();
    if (!trimmed) return;

    if (target.kind === 'collection') {
      await renameCollectionItem(target.id, trimmed);
    } else {
      await renameSavedRequest(target.id, trimmed);
    }
  }

  /**
   * Handles Enter/Escape shortcuts inside the inline rename input.
   * @param {KeyboardEvent} e - Keydown event on the rename input.
   * @returns {void}
   */
  function handleRenameKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      void commitRename();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      renamingTarget = null;
    }
  }

  /**
   * Opens a new request tab bound to the chosen collection and expands its folder.
   * @param {string} collectionId - Target collection ID.
   * @returns {void}
   */
  function handleNewRequestInCollection(collectionId: string): void {
    actionMenu = null;
    expandedFolders = { ...expandedFolders, [collectionId]: true };
    openNewRequestTab(collectionId);
  }

  /**
   * Duplicates a saved request inside its collection and closes the context menu.
   * @param {RequestItem} req - Source request item to duplicate.
   * @returns {Promise<void>}
   */
  async function handleDuplicateRequest(req: RequestItem): Promise<void> {
    actionMenu = null;
    await duplicateSavedRequest(req);
  }

  /**
   * Opens the Export Collection modal for the chosen collection folder.
   * @param {CollectionWithRequests} col - Collection selected for export.
   * @returns {void}
   */
  function openExportModal(col: CollectionWithRequests): void {
    actionMenu = null;
    exportTarget = col;
    exportModalOpen = true;
  }

  /**
   * Expands the newly imported collection folder and opens its first request if available.
   * @param {CollectionWithRequests} col - Newly imported collection record.
   * @returns {void}
   */
  function handleCollectionImported(col: CollectionWithRequests): void {
    expandedFolders = { ...expandedFolders, [col.id]: true };
    if (col.requests.length > 0) {
      openRequestInTab(col.requests[0]);
    }
  }

  /**
   * Prompts confirmation before deleting a collection or saved request.
   * @param {DeleteConfirmTarget} target - Collection or request selected for deletion.
   * @returns {void}
   */
  function promptDelete(target: DeleteConfirmTarget): void {
    actionMenu = null;
    deleteConfirmTarget = target;
    deleteModalOpen = true;
  }

  /**
   * Executes deletion of the confirmed collection or request and closes the confirmation modal.
   * @returns {Promise<void>}
   */
  async function confirmDelete(): Promise<void> {
    if (!deleteConfirmTarget || deleting) return;
    deleting = true;
    try {
      if (deleteConfirmTarget.kind === 'collection') {
        await removeCollectionItem(deleteConfirmTarget.col.id);
      } else {
        await removeSavedRequest(deleteConfirmTarget.req.id);
      }
      deleteModalOpen = false;
      deleteConfirmTarget = null;
    } finally {
      deleting = false;
    }
  }

  /**
   * Closes the floating context menu when clicking outside or pressing Escape.
   * @param {PointerEvent} e - Window pointerdown event.
   * @returns {void}
   */
  function handleWindowPointerDown(e: PointerEvent): void {
    if (actionMenu && actionMenuEl && !actionMenuEl.contains(e.target as Node)) {
      actionMenu = null;
    }
  }

  /**
   * Dismisses the floating context menu on Escape key press.
   * @param {KeyboardEvent} e - Window keydown event.
   * @returns {void}
   */
  function handleWindowKeydown(e: KeyboardEvent): void {
    if (actionMenu && e.key === 'Escape') {
      actionMenu = null;
    }
  }

  $: isSearching = searchQuery.trim().length > 0;
  $: filteredCollections = filterCollections($collections, searchQuery);
</script>

<svelte:window on:pointerdown={handleWindowPointerDown} on:keydown={handleWindowKeydown} />

<PanelHeader title="Collections">
  <svelte:fragment slot="actions">
    <IconButton
      icon="plus"
      title="New Collection"
      on:click={() => void openCreateModal()}
    />
    <Dropdown bind:open={headerMoreOpen} align="right" menuClass="min-w-[150px]">
      <IconButton
        slot="trigger"
        icon="more"
        title="More Options"
        on:click={() => (headerMoreOpen = !headerMoreOpen)}
      />
      <button type="button" role="menuitem" on:click={expandAllFolders} class="dropdown-item">
        <span>Expand All</span>
      </button>
      <button type="button" role="menuitem" on:click={collapseAllFolders} class="dropdown-item">
        <span>Collapse All</span>
      </button>
    </Dropdown>
  </svelte:fragment>
</PanelHeader>

<div class="px-3 pt-3 pb-2">
  <SearchInput
    bind:this={searchInputRef}
    bind:value={searchQuery}
    placeholder="Search collections"
    shortcut="⌘K"
  />
</div>

{#if filteredCollections.length === 0}
  <EmptyState icon="folder" message="No collections found." />
{:else}
  <div class="flex-1 overflow-y-auto px-2 py-1">
    {#each filteredCollections as folder (folder.id)}
      {@const folderExpanded = isSearching ? folder.requests.length > 0 : !!expandedFolders[folder.id]}
      {@const isRenamingFolder = renamingTarget?.kind === 'collection' && renamingTarget.id === folder.id}
      <div class="mb-1">
        {#if isRenamingFolder}
          <div class="flex items-center gap-1.5 py-1 px-2">
            <Icon name="folder" size={15} className="text-text-secondary shrink-0" />
            <input
              bind:this={renameInputEl}
              type="text"
              bind:value={renameValue}
              on:keydown={handleRenameKeydown}
              on:blur={() => void commitRename()}
              class="input-box flex-1 min-w-0 py-0.5 px-2 text-[12px] text-text-main"
            />
          </div>
        {:else}
          <div
            class="group flex items-center gap-1 rounded-md hover:bg-bg-surface-subtle transition-colors pr-1"
            on:contextmenu|preventDefault={(e) => openCollectionMenu(folder, e)}
            role="presentation"
          >
            <button
              type="button"
              on:click={() => toggleFolder(folder.id)}
              class="flex-1 min-w-0 flex items-center gap-1.5 py-1.5 px-2 text-text-main cursor-pointer text-[13px] font-medium text-left"
            >
              <Icon
                name={folderExpanded ? 'chevron-down' : 'chevron-right'}
                size={14}
                className="text-text-muted shrink-0"
              />
              <Icon name="folder" size={15} className="text-text-secondary shrink-0" />
              <span class="flex-1 truncate">{folder.name}</span>
            </button>

            <button
              type="button"
              on:click|stopPropagation={(e) => openCollectionMenu(folder, e)}
              title="Collection actions"
              aria-label="Collection actions"
              class="btn-ghost w-6 h-6 shrink-0 text-text-muted hover:text-text-main transition-opacity {actionMenu?.kind === 'collection' && actionMenu.col.id === folder.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}"
            >
              <Icon name="more" size={14} />
            </button>
          </div>
        {/if}

        <div class="pl-7 text-[11px] text-text-muted">{folder.requests.length} requests</div>

        {#if folder.requests.length > 0 && folderExpanded}
          <div class="flex flex-col gap-0.5 pl-6 ml-2 border-l border-border/80 my-1">
            {#each folder.requests as req (req.id)}
              {@const isRenamingReq = renamingTarget?.kind === 'request' && renamingTarget.id === req.id}
              {#if isRenamingReq}
                <div class="flex items-center gap-2 px-2 py-1">
                  <MethodBadge method={req.method} size="xs" fixedWidth />
                  <input
                    bind:this={renameInputEl}
                    type="text"
                    bind:value={renameValue}
                    on:keydown={handleRenameKeydown}
                    on:blur={() => void commitRename()}
                    class="input-box flex-1 min-w-0 py-0.5 px-2 text-[12px] text-text-main"
                  />
                </div>
              {:else}
                <div
                  class="group flex items-center gap-1 rounded-md transition-colors pr-1 {$activeTab?.savedRequestId === req.id ? 'bg-primary-subtle/50 text-text-main font-medium' : 'text-text-secondary hover:bg-bg-surface-subtle hover:text-text-main'}"
                  on:contextmenu|preventDefault={(e) => openRequestMenu(req, e)}
                  role="presentation"
                >
                  <button
                    type="button"
                    on:click={() => openRequestInTab(req)}
                    class="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 cursor-pointer text-[12px] text-left"
                  >
                    <MethodBadge method={req.method} size="xs" fixedWidth />
                    <span class="truncate">{req.name}</span>
                  </button>

                  <button
                    type="button"
                    on:click|stopPropagation={(e) => openRequestMenu(req, e)}
                    title="Request actions"
                    aria-label="Request actions"
                    class="btn-ghost w-5 h-5 shrink-0 text-text-muted hover:text-text-main transition-opacity {actionMenu?.kind === 'request' && actionMenu.req.id === req.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}"
                  >
                    <Icon name="more" size={13} />
                  </button>
                </div>
              {/if}
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
{/if}

<div class="panel-toolbar">
  <IconButton
    icon="import"
    title="Import Collection"
    on:click={() => (importModalOpen = true)}
  />
</div>

{#if actionMenu}
  <div
    bind:this={actionMenuEl}
    role="menu"
    class="context-menu"
    style="left: {actionMenu.x}px; top: {actionMenu.y}px;"
  >
    {#if actionMenu.kind === 'collection'}
      {@const col = actionMenu.col}
      <button
        type="button"
        role="menuitem"
        on:click={() => handleNewRequestInCollection(col.id)}
        class="dropdown-item justify-start"
      >
        <Icon name="plus" size={13} className="text-text-muted shrink-0" />
        <span>New Request</span>
      </button>
      <button
        type="button"
        role="menuitem"
        on:click={() => void startRename({ kind: 'collection', id: col.id }, col.name)}
        class="dropdown-item justify-start"
      >
        <Icon name="pencil" size={13} className="text-text-muted shrink-0" />
        <span>Rename</span>
      </button>
      <button
        type="button"
        role="menuitem"
        on:click={() => openExportModal(col)}
        class="dropdown-item justify-start"
      >
        <Icon name="share" size={13} className="text-text-muted shrink-0" />
        <span>Export</span>
      </button>
      <div class="my-0.5 border-t border-border/70"></div>
      <button
        type="button"
        role="menuitem"
        on:click={() => promptDelete({ kind: 'collection', col })}
        class="dropdown-item context-menu-danger justify-start"
      >
        <Icon name="trash" size={13} className="shrink-0" />
        <span>Delete Collection</span>
      </button>
    {:else}
      {@const req = actionMenu.req}
      <button
        type="button"
        role="menuitem"
        on:click={() => void startRename({ kind: 'request', id: req.id }, req.name)}
        class="dropdown-item justify-start"
      >
        <Icon name="pencil" size={13} className="text-text-muted shrink-0" />
        <span>Rename</span>
      </button>
      <button
        type="button"
        role="menuitem"
        on:click={() => void handleDuplicateRequest(req)}
        class="dropdown-item justify-start"
      >
        <Icon name="copy" size={13} className="text-text-muted shrink-0" />
        <span>Duplicate</span>
      </button>
      <div class="my-0.5 border-t border-border/70"></div>
      <button
        type="button"
        role="menuitem"
        on:click={() => promptDelete({ kind: 'request', req })}
        class="dropdown-item context-menu-danger justify-start"
      >
        <Icon name="trash" size={13} className="shrink-0" />
        <span>Delete Request</span>
      </button>
    {/if}
  </div>
{/if}

<Modal
  bind:open={deleteModalOpen}
  title={deleteConfirmTarget?.kind === 'collection' ? 'Delete Collection' : 'Delete Request'}
>
  {#if deleteConfirmTarget?.kind === 'collection'}
    <p class="text-[13px] text-text-secondary leading-relaxed">
      Are you sure you want to delete collection
      <span class="font-semibold text-text-main">"{deleteConfirmTarget.col.name}"</span>?
      {#if deleteConfirmTarget.col.requests.length > 0}
        This will permanently remove its {deleteConfirmTarget.col.requests.length} saved request{deleteConfirmTarget.col.requests.length === 1 ? '' : 's'}.
      {/if}
    </p>
  {:else if deleteConfirmTarget?.kind === 'request'}
    <p class="text-[13px] text-text-secondary leading-relaxed">
      Are you sure you want to delete request
      <span class="font-semibold text-text-main">"{deleteConfirmTarget.req.name}"</span>?
    </p>
  {/if}

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (deleteModalOpen = false)}
      disabled={deleting}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="button"
      on:click={() => void confirmDelete()}
      disabled={deleting}
      class="bg-red-600 hover:bg-red-700 text-white rounded-lg py-1.5 px-4 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-60"
    >
      {deleting ? 'Deleting...' : 'Delete'}
    </button>
  </svelte:fragment>
</Modal>

<Modal bind:open={createModalOpen} title="New Collection">
  <form id="create-collection-form" on:submit|preventDefault={handleCreateCollection} class="space-y-3">
    <div class="flex flex-col gap-1.5">
      <label for="new-collection-name" class="text-[12px] font-medium text-text-secondary">
        Collection Name
      </label>
      <div class="input-box">
        <Icon name="folder" size={14} className="text-text-muted shrink-0" />
        <input
          bind:this={createInputEl}
          id="new-collection-name"
          type="text"
          bind:value={newCollectionName}
          placeholder="e.g. User Service"
          class="input-base w-full text-[13px]"
        />
      </div>
    </div>
  </form>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (createModalOpen = false)}
      disabled={creatingCollection}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="submit"
      form="create-collection-form"
      disabled={!newCollectionName.trim() || creatingCollection}
      class="btn-primary text-[12px] py-1.5 px-4 disabled:opacity-60"
    >
      {creatingCollection ? 'Creating...' : 'Create'}
    </button>
  </svelte:fragment>
</Modal>

<ExportCollectionModal bind:open={exportModalOpen} collection={exportTarget} />

<ImportCollectionModal bind:open={importModalOpen} onImported={handleCollectionImported} />
