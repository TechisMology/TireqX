<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import SearchInput from '$lib/components/ui/SearchInput.svelte';
  import type { EnvironmentVar } from '$lib/services/tauri';
  import {
    activeEnvironmentId,
    closeEnvironmentEditor,
    editingEnvironment,
    flushPendingEnvironmentSaves,
    mutateEnvironmentVariables,
    renameEnvironmentItem,
    selectEnvironment
  } from '$lib/stores/requests';
  import { showToast } from '$lib/stores/toast';

  let searchQuery = '';
  let nameDraft = '';
  let lastEnvId: string | null = null;
  let saving = false;
  let justSaved = false;
  let keyInputs: Record<string, HTMLInputElement | null> = {};

  $: env = $editingEnvironment;
  $: isActive = env !== null && $activeEnvironmentId === env.id;

  $: if (env && env.id !== lastEnvId) {
    lastEnvId = env.id;
    nameDraft = env.name;
    searchQuery = '';
    justSaved = false;
  }

  $: if (!env) {
    lastEnvId = null;
  }

  $: filteredVars = filterVariables(env?.variables ?? [], searchQuery);
  $: activeVarCount = (env?.variables ?? []).filter((v) => v.enabled && v.key.trim() !== '').length;

  /**
   * Filters an environment's variables by matching key or value against a search query.
   * @param {EnvironmentVar[]} vars - Full variable list of the environment.
   * @param {string} query - Search query string.
   * @returns {EnvironmentVar[]} Variables matching the query.
   */
  function filterVariables(vars: EnvironmentVar[], query: string): EnvironmentVar[] {
    const q = query.trim().toLowerCase();
    if (!q) return vars;
    return vars.filter(
      (v) => v.key.toLowerCase().includes(q) || v.value.toLowerCase().includes(q)
    );
  }

  /**
   * Generates a unique identifier for a newly added environment variable row.
   * @returns {string} Unique variable ID string.
   */
  function createVarId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  /**
   * Commits any pending rename change for the currently open environment.
   * @returns {Promise<void>}
   */
  async function commitEnvName(): Promise<void> {
    if (!env) return;
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      nameDraft = env.name;
      return;
    }
    if (trimmed !== env.name) {
      await renameEnvironmentItem(env.id, trimmed);
    }
  }

  /**
   * Handles Enter, Escape, and Ctrl/Cmd+S key presses in the environment name input.
   * @param {KeyboardEvent} e - Keydown event on the name input.
   * @returns {void}
   */
  function handleNameKeydown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      void commitEnvName();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      (e.currentTarget as HTMLInputElement).blur();
    } else if (e.key === 'Escape' && env) {
      nameDraft = env.name;
      (e.currentTarget as HTMLInputElement).blur();
    }
  }

  /**
   * Toggles whether the edited environment is set as the active workspace environment.
   * @returns {Promise<void>}
   */
  async function toggleActiveStatus(): Promise<void> {
    if (!env) return;
    await selectEnvironment(isActive ? null : env.id);
  }

  /**
   * Flushes any pending variable edits and name updates to SQLite immediately.
   * @returns {Promise<void>}
   */
  async function handleSave(): Promise<void> {
    if (!env || saving) return;
    saving = true;
    try {
      await commitEnvName();
      await flushPendingEnvironmentSaves();
      justSaved = true;
      showToast({
        title: `Saved "${nameDraft.trim() || env.name}"`,
        variant: 'success',
        durationMs: 2500
      });
      setTimeout(() => (justSaved = false), 1500);
    } finally {
      saving = false;
    }
  }

  /**
   * Appends a new enabled variable row to the current environment and focuses its key input.
   * @returns {Promise<void>}
   */
  async function addVariableRow(): Promise<void> {
    if (!env) return;
    searchQuery = '';
    const newId = createVarId();
    await mutateEnvironmentVariables(
      env.id,
      (vars) => [...vars, { id: newId, enabled: true, key: '', value: '' }],
      true
    );
    await tick();
    keyInputs[newId]?.focus();
  }

  /**
   * Creates a new variable row directly when the user starts typing in the trailing empty row.
   * @param {'key' | 'value'} field - Field that triggered row creation.
   * @param {string} val - Initial value typed by the user.
   * @returns {Promise<void>}
   */
  async function handleDraftRowInput(field: 'key' | 'value', val: string): Promise<void> {
    if (!env || !val) return;
    const newId = createVarId();
    const newVar: EnvironmentVar = {
      id: newId,
      enabled: true,
      key: field === 'key' ? val : '',
      value: field === 'value' ? val : ''
    };
    await mutateEnvironmentVariables(env.id, (vars) => [...vars, newVar], false);
    await tick();
    const targetInput =
      field === 'key'
        ? keyInputs[newId]
        : (document.getElementById(`env-val-${newId}`) as HTMLInputElement | null);
    targetInput?.focus();
  }

  /**
   * Toggles the enabled state of a variable row in the current environment.
   * @param {string} varId - Target variable row ID.
   * @returns {void}
   */
  function toggleVariable(varId: string): void {
    if (!env) return;
    void mutateEnvironmentVariables(
      env.id,
      (vars) => vars.map((v) => (v.id === varId ? { ...v, enabled: !v.enabled } : v)),
      true
    );
  }

  /**
   * Updates a variable row's key or value synchronously and schedules SQLite persistence.
   * @param {string} varId - Target variable row ID.
   * @param {'key' | 'value'} field - Variable property to update.
   * @param {string} val - New property value.
   * @returns {void}
   */
  function updateVariable(varId: string, field: 'key' | 'value', val: string): void {
    if (!env) return;
    void mutateEnvironmentVariables(env.id, (vars) =>
      vars.map((v) =>
        v.id === varId
          ? {
              ...v,
              [field]: val,
              enabled: v.key === '' && v.value === '' && val !== '' ? true : v.enabled
            }
          : v
      )
    );
  }

  /**
   * Removes a variable row from the current environment immediately.
   * @param {string} varId - Variable row ID to delete.
   * @returns {void}
   */
  function removeVariable(varId: string): void {
    if (!env) return;
    void mutateEnvironmentVariables(
      env.id,
      (vars) => vars.filter((v) => v.id !== varId),
      true
    );
  }
</script>

{#if env}
  <section class="flex-1 flex flex-col min-h-0 bg-bg-main">
    <!-- Environment Header Bar -->
    <div class="px-5 py-3 bg-bg-surface border-b border-border flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-2.5 min-w-0 flex-1">
        <div class="w-8 h-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center shrink-0">
          <Icon name="box" size={16} />
        </div>

        <div class="flex items-center gap-2 min-w-0 flex-1 max-w-md">
          <input
            type="text"
            bind:value={nameDraft}
            on:blur={() => void commitEnvName()}
            on:keydown={handleNameKeydown}
            aria-label="Environment name"
            class="input-base text-[15px] font-semibold text-text-main px-1.5 py-0.5 rounded-md hover:bg-bg-surface-subtle focus:bg-bg-surface-subtle focus:ring-1 focus:ring-primary/30 transition-colors min-w-0 flex-1"
          />
          <span class="tab-badge shrink-0">
            {activeVarCount} active
          </span>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <button
          type="button"
          on:click={() => void toggleActiveStatus()}
          class="btn-chip {isActive ? 'border-primary/40 bg-primary-subtle text-primary' : 'text-text-secondary'}"
          title={isActive ? 'Currently active environment (click to deactivate)' : 'Set as active environment'}
        >
          <span class="w-2 h-2 rounded-full {isActive ? 'bg-primary' : 'bg-border-strong'}"></span>
          <span>{isActive ? 'Active Environment' : 'Set Active'}</span>
        </button>

        <button
          type="button"
          on:click={() => void handleSave()}
          disabled={saving}
          title="Save Environment (Ctrl+S)"
          class="btn-chip disabled:opacity-60"
        >
          <Icon
            name={justSaved ? 'check' : 'save'}
            size={13}
            className={justSaved ? 'text-emerald-600' : 'text-text-secondary'}
          />
          <span>{saving ? 'Saving...' : justSaved ? 'Saved' : 'Save'}</span>
        </button>

        <IconButton
          icon="x"
          size={15}
          title="Close Environment Editor"
          on:click={closeEnvironmentEditor}
        />
      </div>
    </div>

    <!-- Variables Table Section -->
    <div class="flex-1 overflow-y-auto p-5">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div class="flex items-center gap-2">
          <span class="font-semibold text-text-main text-[13px]">Environment Variables</span>
          <button
            type="button"
            on:click={() => void addVariableRow()}
            class="btn-chip py-0.5 px-2 text-text-secondary hover:text-text-main ml-1"
          >
            <Icon name="plus" size={13} />
            <span>Add Variable</span>
          </button>
        </div>

        <SearchInput
          bind:value={searchQuery}
          placeholder="Filter variables..."
          className="w-56 py-1"
        />
      </div>

      <div class="kv-table-wrap">
        <table class="w-full border-collapse">
          <thead>
            <tr class="kv-thead-row">
              <th class="w-10 text-center py-2 px-2"></th>
              <th class="w-2/5 text-left py-2 px-3">VARIABLE</th>
              <th class="text-left py-2 px-3">VALUE</th>
              <th class="w-10 text-center py-2 px-2"></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            {#each filteredVars as row (row.id)}
              <tr class="kv-row">
                <td class="text-center py-2 px-2">
                  <button
                    type="button"
                    on:click={() => toggleVariable(row.id)}
                    aria-label="Toggle variable"
                    class="w-4 h-4 mx-auto border rounded flex items-center justify-center cursor-pointer transition-colors {row.enabled ? 'border-primary bg-primary text-white' : 'border-border-strong'}"
                  >
                    {#if row.enabled}
                      <Icon name="check" size={11} />
                    {/if}
                  </button>
                </td>
                <td class="py-1 px-3">
                  <input
                    bind:this={keyInputs[row.id]}
                    type="text"
                    value={row.key}
                    on:input={(e) => updateVariable(row.id, 'key', e.currentTarget.value)}
                    on:blur={() => void flushPendingEnvironmentSaves()}
                    placeholder="e.g. baseUrl"
                    class="kv-input font-medium font-mono"
                  />
                </td>
                <td class="py-1 px-3">
                  <input
                    id="env-val-{row.id}"
                    type="text"
                    value={row.value}
                    on:input={(e) => updateVariable(row.id, 'value', e.currentTarget.value)}
                    on:blur={() => void flushPendingEnvironmentSaves()}
                    placeholder="e.g. https://api.example.com"
                    class="kv-input font-mono"
                  />
                </td>
                <td class="text-center py-1 px-2">
                  <IconButton
                    icon="trash"
                    size={14}
                    on:click={() => removeVariable(row.id)}
                    title="Delete variable"
                    className="mx-auto text-text-muted hover:text-red-500"
                  />
                </td>
              </tr>
            {/each}

            {#if !searchQuery.trim()}
              <tr class="kv-row">
                <td class="text-center py-2 px-2">
                  <span class="block w-4 h-4 mx-auto border border-dashed border-border-strong rounded opacity-50"></span>
                </td>
                <td class="py-1 px-3">
                  <input
                    type="text"
                    value=""
                    on:input={(e) => {
                      const val = e.currentTarget.value;
                      e.currentTarget.value = '';
                      void handleDraftRowInput('key', val);
                    }}
                    placeholder="Add new variable..."
                    class="kv-input font-medium font-mono"
                  />
                </td>
                <td class="py-1 px-3">
                  <input
                    type="text"
                    value=""
                    on:input={(e) => {
                      const val = e.currentTarget.value;
                      e.currentTarget.value = '';
                      void handleDraftRowInput('value', val);
                    }}
                    placeholder="Value"
                    class="kv-input font-mono"
                  />
                </td>
                <td class="text-center py-1 px-2"></td>
              </tr>
            {:else if filteredVars.length === 0}
              <tr>
                <td colspan="4" class="py-6 text-center text-[12px] text-text-muted">
                  No variables matching "{searchQuery}".
                </td>
              </tr>
            {/if}
          </tbody>
        </table>
      </div>

      <p class="mt-3 text-[11px] text-text-muted leading-relaxed">
        Use <code class="font-mono text-text-secondary">{'{{variableName}}'}</code> in URL, Params, Headers, Body, or Authorization to inject values from the active environment.
      </p>
    </div>
  </section>
{/if}
