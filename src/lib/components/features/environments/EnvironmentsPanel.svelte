<script lang="ts">
  import PanelHeader from '$lib/components/ui/PanelHeader.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import {
    activeEnvironmentId,
    createNewEnvironment,
    environments,
    flushPendingEnvironmentSaves,
    mutateEnvironmentVariables,
    removeEnvironment,
    selectEnvironment
  } from '$lib/stores/requests';

  let showCreateForm = false;
  let newEnvName = '';
  let editingEnvId: string | null = null;

  /**
   * Creates a new environment from the inline creation form and expands it for editing.
   * @returns {Promise<void>}
   */
  async function handleCreate(): Promise<void> {
    if (!newEnvName.trim()) return;
    await createNewEnvironment(newEnvName);
    editingEnvId = $activeEnvironmentId;
    newEnvName = '';
    showCreateForm = false;
  }

  /**
   * Appends a new enabled variable row to the specified environment.
   * @param {string} envId - Target environment ID.
   * @returns {void}
   */
  function addVar(envId: string): void {
    void mutateEnvironmentVariables(
      envId,
      (vars) => [
        ...vars,
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, enabled: true, key: '', value: '' }
      ],
      true
    );
  }

  /**
   * Updates a variable's key, value, or enabled status synchronously in store and schedules persistence.
   * @param {string} envId - Target environment ID.
   * @param {string} varId - Target variable row ID.
   * @param {'key' | 'value' | 'enabled'} field - Field to update.
   * @param {string | boolean} val - New field value.
   * @returns {void}
   */
  function updateVar(
    envId: string,
    varId: string,
    field: 'key' | 'value' | 'enabled',
    val: string | boolean
  ): void {
    void mutateEnvironmentVariables(envId, (vars) =>
      vars.map((v) => (v.id === varId ? { ...v, [field]: val } : v))
    );
  }

  /**
   * Removes a variable row from the specified environment.
   * @param {string} envId - Target environment ID.
   * @param {string} varId - Variable row ID to remove.
   * @returns {void}
   */
  function removeVar(envId: string, varId: string): void {
    void mutateEnvironmentVariables(
      envId,
      (vars) => vars.filter((v) => v.id !== varId),
      true
    );
  }
</script>

<PanelHeader title="Environments">
  <svelte:fragment slot="actions">
    <IconButton
      icon="plus"
      title="New Environment"
      on:click={() => (showCreateForm = !showCreateForm)}
    />
  </svelte:fragment>
</PanelHeader>

{#if showCreateForm}
  <form
    on:submit|preventDefault={handleCreate}
    class="px-3 pt-3 flex items-center gap-1.5"
  >
    <input
      type="text"
      bind:value={newEnvName}
      placeholder="Environment name..."
      class="input-box flex-1 min-w-0 text-[12px] py-1 px-2 text-text-main"
    />
    <button type="submit" class="btn-primary py-1 px-2.5 text-[11px]">Add</button>
  </form>
{/if}

{#if $environments.length === 0}
  <EmptyState icon="box" message="No environments configured." />
{:else}
  <div class="flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-1">
    {#each $environments as env (env.id)}
      <div class="rounded-lg border border-border/70 bg-bg-surface-subtle/30 p-2">
        <div class="flex items-center justify-between gap-1">
          <button
            type="button"
            on:click={() => selectEnvironment($activeEnvironmentId === env.id ? null : env.id)}
            class="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
            title={$activeEnvironmentId === env.id ? 'Active environment (click to deactivate)' : 'Click to activate'}
          >
            <span
              class="w-2 h-2 rounded-full shrink-0 {$activeEnvironmentId === env.id ? 'bg-primary' : 'bg-border-strong'}"
            ></span>
            <span class="text-[12px] font-medium text-text-main truncate">{env.name}</span>
            {#if $activeEnvironmentId === env.id}
              <span class="text-[10px] font-medium text-primary bg-primary-subtle px-1.5 py-0.5 rounded shrink-0">
                Active
              </span>
            {/if}
          </button>

          <div class="flex items-center gap-0.5 shrink-0">
            <IconButton
              icon={editingEnvId === env.id ? 'chevron-down' : 'chevron-right'}
              size={13}
              title="Edit variables"
              on:click={() => (editingEnvId = editingEnvId === env.id ? null : env.id)}
            />
            <IconButton
              icon="trash"
              size={13}
              title="Delete environment"
              className="hover:text-red-500"
              on:click={() => removeEnvironment(env.id)}
            />
          </div>
        </div>

        {#if editingEnvId === env.id}
          <div class="mt-2 pt-2 border-t border-border/60 flex flex-col gap-1.5">
            {#each env.variables as v (v.id)}
              <div class="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={v.enabled}
                  on:change={(e) => updateVar(env.id, v.id, 'enabled', e.currentTarget.checked)}
                  title="Enable/disable variable"
                  class="w-3.5 h-3.5 rounded accent-primary cursor-pointer shrink-0"
                />
                <input
                  type="text"
                  value={v.key}
                  on:input={(e) => updateVar(env.id, v.id, 'key', e.currentTarget.value)}
                  on:blur={() => void flushPendingEnvironmentSaves()}
                  placeholder="KEY"
                  class="input-box w-5/12 min-w-0 py-0.5 px-1.5 text-[11px] font-mono text-text-main"
                />
                <input
                  type="text"
                  value={v.value}
                  on:input={(e) => updateVar(env.id, v.id, 'value', e.currentTarget.value)}
                  on:blur={() => void flushPendingEnvironmentSaves()}
                  placeholder="VALUE"
                  class="input-box flex-1 min-w-0 py-0.5 px-1.5 text-[11px] font-mono text-text-main"
                />
                <IconButton
                  icon="x"
                  size={12}
                  title="Remove variable"
                  className="w-5 h-5 text-text-muted hover:text-red-500 shrink-0"
                  on:click={() => removeVar(env.id, v.id)}
                />
              </div>
            {/each}
            <button
              type="button"
              on:click={() => addVar(env.id)}
              class="flex items-center gap-1 text-[11px] text-text-secondary hover:text-text-main cursor-pointer mt-0.5"
            >
              <Icon name="plus" size={12} />
              <span>Add variable</span>
            </button>
          </div>
        {/if}
      </div>
    {/each}
  </div>
{/if}
