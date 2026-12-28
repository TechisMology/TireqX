<script lang="ts">
  import { tick } from 'svelte';
  import PanelHeader from '$lib/components/ui/PanelHeader.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import SearchInput from '$lib/components/ui/SearchInput.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import ExportEnvironmentModal, {
    type ExportEnvironmentTarget
  } from './ExportEnvironmentModal.svelte';
  import ImportEnvironmentModal from './ImportEnvironmentModal.svelte';
  import type { EnvironmentItem } from '$lib/services/tauri';
  import {
    activeEnvironmentId,
    createNewEnvironment,
    editingEnvironmentId,
    editingGlobals,
    environments,
    openEnvironmentEditor,
    openGlobalVariablesEditor,
    removeEnvironment,
    renameEnvironmentItem,
    selectEnvironment
  } from '$lib/stores/requests';

  interface EnvActionMenu {
    env: EnvironmentItem;
    x: number;
    y: number;
  }

  let searchQuery = '';
  let createModalOpen = false;
  let newEnvName = '';
  let creating = false;
  let createInputEl: HTMLInputElement | undefined;

  let actionMenu: EnvActionMenu | null = null;
  let actionMenuEl: HTMLDivElement | undefined;
  let renamingEnvId: string | null = null;
  let renameValue = '';
  let renameInputEl: HTMLInputElement | undefined;

  let deleteTarget: EnvironmentItem | null = null;
  let deleteModalOpen = false;
  let deleting = false;

  let importModalOpen = false;
  let exportModalOpen = false;
  let exportTarget: ExportEnvironmentTarget | null = null;

  $: if (!deleteModalOpen) {
    deleteTarget = null;
  }

  $: if (!exportModalOpen) {
    exportTarget = null;
  }

  $: filteredEnvironments = filterEnvironments($environments, searchQuery);

  /**
   * Filters environments by name or nested variable keys.
   * @param {EnvironmentItem[]} list - Full list of environments.
   * @param {string} query - Search query string.
   * @returns {EnvironmentItem[]} Matching environments.
   */
  function filterEnvironments(list: EnvironmentItem[], query: string): EnvironmentItem[] {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (env) =>
        env.name.toLowerCase().includes(q) ||
        env.variables.some((v) => v.key.toLowerCase().includes(q))
    );
  }

  /**
   * Opens the Create Environment popup modal and focuses its name input.
   * @returns {Promise<void>}
   */
  async function openCreateModal(): Promise<void> {
    newEnvName = '';
    createModalOpen = true;
    await tick();
    createInputEl?.focus();
  }

  /**
   * Creates a new environment from the modal form, opens it in the main editor, and closes the modal.
   * @returns {Promise<void>}
   */
  async function handleCreateEnvironment(): Promise<void> {
    if (!newEnvName.trim() || creating) return;
    creating = true;
    try {
      await createNewEnvironment(newEnvName);
      newEnvName = '';
      createModalOpen = false;
    } finally {
      creating = false;
    }
  }

  /**
   * Computes viewport-clamped coordinates for the floating environment context menu.
   * @param {MouseEvent} e - Trigger button click or contextmenu event.
   * @returns {{ x: number; y: number }} Clamped viewport coordinates.
   */
  function resolveMenuPosition(e: MouseEvent): { x: number; y: number } {
    const menuWidth = 176;
    const menuHeight = 196;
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
   * Opens the floating action menu for a specific environment item.
   * @param {EnvironmentItem} env - Target environment record.
   * @param {MouseEvent} e - Mouse click or contextmenu event.
   * @returns {void}
   */
  function openEnvMenu(env: EnvironmentItem, e: MouseEvent): void {
    const pos = resolveMenuPosition(e);
    actionMenu = { env, x: pos.x, y: pos.y };
  }

  /**
   * Opens the Export Environment modal for a specific environment or Globals.
   * @param {ExportEnvironmentTarget} target - Environment or global variables set to export.
   * @returns {void}
   */
  function openExportModal(target: ExportEnvironmentTarget): void {
    actionMenu = null;
    exportTarget = target;
    exportModalOpen = true;
  }

  /**
   * Starts inline renaming for an environment row and focuses the rename input.
   * @param {EnvironmentItem} env - Target environment to rename.
   * @returns {Promise<void>}
   */
  async function startRename(env: EnvironmentItem): Promise<void> {
    actionMenu = null;
    renamingEnvId = env.id;
    renameValue = env.name;
    await tick();
    renameInputEl?.focus();
    renameInputEl?.select();
  }

  /**
   * Persists the inline rename input value and exits rename mode.
   * @returns {Promise<void>}
   */
  async function commitRename(): Promise<void> {
    const targetId = renamingEnvId;
    if (!targetId) return;
    renamingEnvId = null;

    const trimmed = renameValue.trim();
    if (!trimmed) return;
    await renameEnvironmentItem(targetId, trimmed);
  }

  /**
   * Handles Enter and Escape keys during inline environment renaming.
   * @param {KeyboardEvent} e - Keydown event on the inline rename input.
   * @returns {void}
   */
  function handleRenameKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      void commitRename();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      renamingEnvId = null;
    }
  }

  /**
   * Prompts confirmation before permanently deleting an environment.
   * @param {EnvironmentItem} env - Environment selected for deletion.
   * @returns {void}
   */
  function promptDelete(env: EnvironmentItem): void {
    actionMenu = null;
    deleteTarget = env;
    deleteModalOpen = true;
  }

  /**
   * Deletes the confirmed environment and closes the confirmation dialog.
   * @returns {Promise<void>}
   */
  async function confirmDelete(): Promise<void> {
    if (!deleteTarget || deleting) return;
    deleting = true;
    try {
      await removeEnvironment(deleteTarget.id);
      deleteModalOpen = false;
      deleteTarget = null;
    } finally {
      deleting = false;
    }
  }

  /**
   * Closes the floating action menu when clicking outside of it.
   * @param {PointerEvent} e - Window pointerdown event.
   * @returns {void}
   */
  function handleWindowPointerDown(e: PointerEvent): void {
    if (actionMenu && actionMenuEl && !actionMenuEl.contains(e.target as Node)) {
      actionMenu = null;
    }
  }

  /**
   * Dismisses the floating action menu when Escape is pressed.
   * @param {KeyboardEvent} e - Window keydown event.
   * @returns {void}
   */
  function handleWindowKeydown(e: KeyboardEvent): void {
    if (actionMenu && e.key === 'Escape') {
      actionMenu = null;
    }
  }
</script>

<svelte:window on:pointerdown={handleWindowPointerDown} on:keydown={handleWindowKeydown} />

<PanelHeader title="Environments">
  <svelte:fragment slot="actions">
    <IconButton
      icon="globe"
      title="Global Variables"
      className={$editingGlobals ? 'text-primary bg-primary-subtle' : ''}
      on:click={openGlobalVariablesEditor}
    />
    <IconButton
      icon="plus"
      title="New Environment"
      on:click={() => void openCreateModal()}
    />
  </svelte:fragment>
</PanelHeader>

<div class="px-3 pt-3 pb-2">
  <SearchInput bind:value={searchQuery} placeholder="Search environments" />
</div>

{#if filteredEnvironments.length === 0}
  <EmptyState
    icon="box"
    message={$environments.length === 0 ? 'No environments configured.' : 'No environments found.'}
  />
{:else}
  <div class="flex-1 overflow-y-auto px-2 py-1.5 flex flex-col gap-0.5">
    {#each filteredEnvironments as env (env.id)}
      {@const isSelected = !$editingGlobals && $editingEnvironmentId === env.id}
      {@const isActive = $activeEnvironmentId === env.id}
      {@const varCount = env.variables.filter((v) => v.key.trim() !== '').length}
      {#if renamingEnvId === env.id}
        <div class="flex items-center gap-1.5 py-1.5 px-2">
          <Icon name="box" size={14} className="text-text-secondary shrink-0" />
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
          class="group flex items-center gap-1 rounded-md transition-colors pr-1 {isSelected ? 'bg-primary-subtle/50 text-text-main font-medium' : 'text-text-secondary hover:bg-bg-surface-subtle hover:text-text-main'}"
          on:contextmenu|preventDefault={(e) => openEnvMenu(env, e)}
          role="presentation"
        >
          <button
            type="button"
            on:click|stopPropagation={() => void selectEnvironment(isActive ? null : env.id)}
            title={isActive ? 'Active environment (click to deactivate)' : 'Click to set as active environment'}
            aria-label={isActive ? 'Deactivate environment' : 'Set environment active'}
            class="ml-1.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors {isActive ? 'bg-primary text-white' : 'border border-border-strong hover:border-primary'}"
          >
            {#if isActive}
              <Icon name="check" size={10} />
            {/if}
          </button>

          <button
            type="button"
            on:click={() => openEnvironmentEditor(env.id)}
            class="flex-1 min-w-0 flex flex-col py-1.5 px-1.5 text-left cursor-pointer"
          >
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-[12px] font-medium text-text-main truncate">{env.name}</span>
              {#if isActive}
                <span class="text-[10px] font-medium text-primary bg-primary-subtle px-1.5 py-0.5 rounded shrink-0">
                  Active
                </span>
              {/if}
            </div>
            <span class="text-[11px] text-text-muted">
              {varCount} variable{varCount === 1 ? '' : 's'}
            </span>
          </button>

          <button
            type="button"
            on:click|stopPropagation={(e) => openEnvMenu(env, e)}
            title="Environment actions"
            aria-label="Environment actions"
            class="btn-ghost w-6 h-6 shrink-0 text-text-muted hover:text-text-main transition-opacity {actionMenu?.env.id === env.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}"
          >
            <Icon name="more" size={14} />
          </button>
        </div>
      {/if}
    {/each}
  </div>
{/if}

<div class="panel-toolbar">
  <IconButton
    icon="import"
    size={14}
    title="Import Environment (Postman / TireqX JSON)"
    on:click={() => (importModalOpen = true)}
  />
  <span class="text-[11px] text-text-muted">Import Environment</span>
</div>

{#if actionMenu}
  {@const env = actionMenu.env}
  {@const isActive = $activeEnvironmentId === env.id}
  <div
    bind:this={actionMenuEl}
    role="menu"
    class="context-menu"
    style="left: {actionMenu.x}px; top: {actionMenu.y}px;"
  >
    <button
      type="button"
      role="menuitem"
      on:click={() => {
        actionMenu = null;
        openEnvironmentEditor(env.id);
      }}
      class="dropdown-item justify-start"
    >
      <Icon name="box" size={13} className="text-text-muted shrink-0" />
      <span>Edit Variables</span>
    </button>
    <button
      type="button"
      role="menuitem"
      on:click={() => {
        actionMenu = null;
        void selectEnvironment(isActive ? null : env.id);
      }}
      class="dropdown-item justify-start"
    >
      <Icon name="check" size={13} className="text-text-muted shrink-0" />
      <span>{isActive ? 'Deactivate' : 'Set as Active'}</span>
    </button>
    <button
      type="button"
      role="menuitem"
      on:click={() => openExportModal({ id: env.id, name: env.name, variables: env.variables })}
      class="dropdown-item justify-start"
    >
      <Icon name="share" size={13} className="text-text-muted shrink-0" />
      <span>Export</span>
    </button>
    <button
      type="button"
      role="menuitem"
      on:click={() => void startRename(env)}
      class="dropdown-item justify-start"
    >
      <Icon name="pencil" size={13} className="text-text-muted shrink-0" />
      <span>Rename</span>
    </button>
    <div class="my-0.5 border-t border-border/70"></div>
    <button
      type="button"
      role="menuitem"
      on:click={() => promptDelete(env)}
      class="dropdown-item context-menu-danger justify-start"
    >
      <Icon name="trash" size={13} className="shrink-0" />
      <span>Delete Environment</span>
    </button>
  </div>
{/if}

<ImportEnvironmentModal bind:open={importModalOpen} />
<ExportEnvironmentModal bind:open={exportModalOpen} target={exportTarget} />

<Modal bind:open={createModalOpen} title="New Environment">
  <form id="create-env-form" on:submit|preventDefault={handleCreateEnvironment} class="space-y-3">
    <div class="flex flex-col gap-1.5">
      <label for="new-env-name" class="text-[12px] font-medium text-text-secondary">
        Environment Name
      </label>
      <div class="input-box">
        <Icon name="box" size={14} className="text-text-muted shrink-0" />
        <input
          bind:this={createInputEl}
          id="new-env-name"
          type="text"
          bind:value={newEnvName}
          placeholder="e.g. Local, Staging, Production"
          class="input-base w-full text-[13px]"
        />
      </div>
    </div>
  </form>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (createModalOpen = false)}
      disabled={creating}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="submit"
      form="create-env-form"
      disabled={!newEnvName.trim() || creating}
      class="btn-primary text-[12px] py-1.5 px-4 disabled:opacity-60"
    >
      {creating ? 'Creating...' : 'Create'}
    </button>
  </svelte:fragment>
</Modal>

<Modal bind:open={deleteModalOpen} title="Delete Environment">
  {#if deleteTarget}
    <p class="text-[13px] text-text-secondary leading-relaxed">
      Are you sure you want to delete environment
      <span class="font-semibold text-text-main">"{deleteTarget.name}"</span>?
      {#if deleteTarget.variables.filter((v) => v.key.trim() !== '').length > 0}
        This will permanently remove its variables.
      {/if}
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
