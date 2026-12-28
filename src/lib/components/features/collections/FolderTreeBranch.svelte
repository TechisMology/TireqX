<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import MethodBadge from '$lib/components/ui/MethodBadge.svelte';
  import type { FolderItem, RequestItem } from '$lib/services/tauri';
  import FolderTreeBranch from './FolderTreeBranch.svelte';

  export let folders: FolderItem[] = [];
  export let requests: RequestItem[] = [];
  export let parentId: string | null = null;
  export let expandedFolders: Record<string, boolean> = {};
  export let isSearching = false;
  export let activeSavedRequestId: string | null = null;
  export let activeMenuFolderId: string | null = null;
  export let activeMenuRequestId: string | null = null;
  export let renamingKind: 'collection' | 'folder' | 'request' | null = null;
  export let renamingId: string | null = null;
  export let renameValue = '';

  export let onToggleFolder: (id: string) => void;
  export let onOpenRequest: (req: RequestItem) => void;
  export let onOpenFolderMenu: (folder: FolderItem, e: MouseEvent) => void;
  export let onOpenRequestMenu: (req: RequestItem, e: MouseEvent) => void;
  export let onRenameInput: (val: string) => void;
  export let onRenameKeydown: (e: KeyboardEvent) => void;
  export let onCommitRename: () => void;

  $: childFolders = folders.filter((f) => (f.parentId ?? null) === parentId);
  $: childRequests = requests.filter((r) => (r.folderId ?? null) === parentId);
</script>

<div class="flex flex-col gap-0.5 pl-4 ml-2 border-l border-border/80 my-0.5">
  {#each childFolders as fld (fld.id)}
    {@const isExpanded = isSearching ? true : !!expandedFolders[fld.id]}
    {@const isRenamingThis = renamingKind === 'folder' && renamingId === fld.id}
    <div>
      {#if isRenamingThis}
        <div class="flex items-center gap-1.5 py-1 px-2">
          <Icon name="folder" size={14} className="text-text-secondary shrink-0" />
          <input
            type="text"
            value={renameValue}
            on:input={(e) => onRenameInput(e.currentTarget.value)}
            on:keydown={onRenameKeydown}
            on:blur={onCommitRename}
            class="input-box flex-1 min-w-0 py-0.5 px-2 text-[12px] text-text-main"
          />
        </div>
      {:else}
        <div
          class="group flex items-center gap-1 rounded-md hover:bg-bg-surface-subtle transition-colors pr-1"
          on:contextmenu|preventDefault={(e) => onOpenFolderMenu(fld, e)}
          role="presentation"
        >
          <button
            type="button"
            on:click={() => onToggleFolder(fld.id)}
            class="flex-1 min-w-0 flex items-center gap-1.5 py-1 px-1.5 text-text-main cursor-pointer text-[12px] font-medium text-left"
          >
            <Icon
              name={isExpanded ? 'chevron-down' : 'chevron-right'}
              size={13}
              className="text-text-muted shrink-0"
            />
            <Icon name="folder" size={14} className="text-amber-500/80 shrink-0" />
            <span class="flex-1 truncate">{fld.name}</span>
          </button>

          <button
            type="button"
            on:click|stopPropagation={(e) => onOpenFolderMenu(fld, e)}
            title="Folder actions"
            aria-label="Folder actions"
            class="btn-ghost w-5 h-5 shrink-0 text-text-muted hover:text-text-main transition-opacity {activeMenuFolderId ===
            fld.id
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}"
          >
            <Icon name="more" size={13} />
          </button>
        </div>
      {/if}

      {#if isExpanded}
        <FolderTreeBranch
          {folders}
          {requests}
          parentId={fld.id}
          {expandedFolders}
          {isSearching}
          {activeSavedRequestId}
          {activeMenuFolderId}
          {activeMenuRequestId}
          {renamingKind}
          {renamingId}
          {renameValue}
          {onToggleFolder}
          {onOpenRequest}
          {onOpenFolderMenu}
          {onOpenRequestMenu}
          {onRenameInput}
          {onRenameKeydown}
          {onCommitRename}
        />
      {/if}
    </div>
  {/each}

  {#each childRequests as req (req.id)}
    {@const isRenamingReq = renamingKind === 'request' && renamingId === req.id}
    {#if isRenamingReq}
      <div class="flex items-center gap-2 px-2 py-1">
        <MethodBadge method={req.method} size="xs" fixedWidth />
        <input
          type="text"
          value={renameValue}
          on:input={(e) => onRenameInput(e.currentTarget.value)}
          on:keydown={onRenameKeydown}
          on:blur={onCommitRename}
          class="input-box flex-1 min-w-0 py-0.5 px-2 text-[12px] text-text-main"
        />
      </div>
    {:else}
      <div
        class="group flex items-center gap-1 rounded-md transition-colors pr-1 {activeSavedRequestId ===
        req.id
          ? 'bg-primary-subtle/50 text-text-main font-medium'
          : 'text-text-secondary hover:bg-bg-surface-subtle hover:text-text-main'}"
        on:contextmenu|preventDefault={(e) => onOpenRequestMenu(req, e)}
        role="presentation"
      >
        <button
          type="button"
          on:click={() => onOpenRequest(req)}
          class="flex-1 min-w-0 flex items-center gap-2 px-2 py-1.5 cursor-pointer text-[12px] text-left"
        >
          <MethodBadge method={req.method} size="xs" fixedWidth />
          <span class="truncate">{req.name}</span>
        </button>

        <button
          type="button"
          on:click|stopPropagation={(e) => onOpenRequestMenu(req, e)}
          title="Request actions"
          aria-label="Request actions"
          class="btn-ghost w-5 h-5 shrink-0 text-text-muted hover:text-text-main transition-opacity {activeMenuRequestId ===
          req.id
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}"
        >
          <Icon name="more" size={13} />
        </button>
      </div>
    {/if}
  {/each}
</div>
