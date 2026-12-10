<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import PanelHeader from '$lib/components/ui/PanelHeader.svelte';
  import SearchInput from '$lib/components/ui/SearchInput.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import {
    activeTab,
    collections,
    createNewCollection,
    openRequestInTab
  } from '$lib/stores/requests';

  let searchQuery = '';
  let showCreateForm = false;
  let newCollectionName = '';

  let expandedFolders: Record<string, boolean> = {
    'user-service': true
  };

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
   * Creates a new collection from the inline form input and resets form state.
   * @returns {Promise<void>}
   */
  async function handleCreateCollection(): Promise<void> {
    if (!newCollectionName.trim()) return;
    await createNewCollection(newCollectionName);
    newCollectionName = '';
    showCreateForm = false;
  }

  $: filteredCollections = searchQuery.trim()
    ? $collections.filter(
        (col) =>
          col.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          col.requests.some((r) => r.name.toLowerCase().includes(searchQuery.toLowerCase()))
      )
    : $collections;
</script>

<PanelHeader title="Collections">
  <svelte:fragment slot="actions">
    <IconButton
      icon="plus"
      title="New Collection"
      on:click={() => (showCreateForm = !showCreateForm)}
    />
    <IconButton icon="more" title="More Options" />
  </svelte:fragment>
</PanelHeader>

{#if showCreateForm}
  <form
    on:submit|preventDefault={handleCreateCollection}
    class="px-3 pt-3 flex items-center gap-1.5"
  >
    <input
      type="text"
      bind:value={newCollectionName}
      placeholder="Collection name..."
      class="input-box flex-1 min-w-0 text-[12px] py-1 px-2 text-text-main"
    />
    <button type="submit" class="btn-primary py-1 px-2.5 text-[11px]">Add</button>
  </form>
{/if}

<div class="px-3 pt-3 pb-2">
  <SearchInput bind:value={searchQuery} placeholder="Search collections" shortcut="⌘K" />
</div>

{#if filteredCollections.length === 0}
  <EmptyState icon="folder" message="No collections found." />
{:else}
  <div class="flex-1 overflow-y-auto px-2 py-1">
    {#each filteredCollections as folder (folder.id)}
      <div class="mb-1">
        <button type="button" on:click={() => toggleFolder(folder.id)} class="tree-folder-btn">
          <Icon
            name={expandedFolders[folder.id] ? 'chevron-down' : 'chevron-right'}
            size={14}
            className="text-text-muted"
          />
          <Icon name="folder" size={15} className="text-text-secondary" />
          <span class="flex-1 truncate">{folder.name}</span>
        </button>
        <div class="pl-7 text-[11px] text-text-muted">{folder.requests.length} requests</div>

        {#if folder.requests.length > 0 && expandedFolders[folder.id]}
          <div class="flex flex-col gap-0.5 pl-6 ml-2 border-l border-border/80 my-1">
            {#each folder.requests as req (req.id)}
              <button
                type="button"
                on:click={() => openRequestInTab(req)}
                class="tree-item w-full text-left {$activeTab?.savedRequestId === req.id ? 'tree-item-active' : ''}"
              >
                <MethodBadge method={req.method} size="xs" fixedWidth />
                <span class="truncate">{req.name}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
{/if}

<div class="panel-toolbar">
  <IconButton icon="import" title="Import Collection" />
  <IconButton
    icon="folder-plus"
    title="New Collection"
    on:click={() => (showCreateForm = !showCreateForm)}
  />
</div>
