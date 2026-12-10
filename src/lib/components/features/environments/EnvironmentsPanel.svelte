<script lang="ts">
  import PanelHeader from '$lib/components/ui/PanelHeader.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import EmptyState from '$lib/components/ui/EmptyState.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import {
    activeEnvironmentId,
    createNewEnvironment,
    environments,
    removeEnvironment,
    saveEnvironmentItem,
    selectEnvironment
  } from '$lib/stores/requests';
  import type { EnvironmentItem } from '$lib/services/tauri';

  let showCreateForm = false;
  let newEnvName = '';
  let editingEnvId: string | null = null;

  async function handleCreate() {
    if (!newEnvName.trim()) return;
    await createNewEnvironment(newEnvName);
    newEnvName = '';
    showCreateForm = false;
  }

  function addVar(env: EnvironmentItem) {
    const updated: EnvironmentItem = {
      ...env,
      variables: [
        ...env.variables,
        { id: String(Date.now()), enabled: true, key: '', value: '' }
      ]
    };
    saveEnvironmentItem(updated);
  }

  function updateVar(env: EnvironmentItem, varId: string, field: 'key' | 'value', val: string) {
    const updated: EnvironmentItem = {
      ...env,
      variables: env.variables.map((v) => (v.id === varId ? { ...v, [field]: val } : v))
    };
    saveEnvironmentItem(updated);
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
          >
            <span
              class="w-2 h-2 rounded-full shrink-0 {$activeEnvironmentId === env.id ? 'bg-primary' : 'bg-border-strong'}"
            ></span>
            <span class="text-[12px] font-medium text-text-main truncate">{env.name}</span>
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
                  type="text"
                  value={v.key}
                  on:change={(e) => updateVar(env, v.id, 'key', e.currentTarget.value)}
                  placeholder="KEY"
                  class="input-box w-1/2 py-0.5 px-1.5 text-[11px] font-mono text-text-main"
                />
                <input
                  type="text"
                  value={v.value}
                  on:change={(e) => updateVar(env, v.id, 'value', e.currentTarget.value)}
                  placeholder="VALUE"
                  class="input-box w-1/2 py-0.5 px-1.5 text-[11px] font-mono text-text-main"
                />
              </div>
            {/each}
            <button
              type="button"
              on:click={() => addVar(env)}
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
