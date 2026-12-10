<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import TabBar, { type TabItem } from '$lib/components/ui/TabBar.svelte';
  import KeyValueTable, { type KeyValueRow } from './KeyValueTable.svelte';
  import BodyEditor from './BodyEditor.svelte';
  import AuthEditor from './AuthEditor.svelte';
  import {
    AUTH_TYPES,
    BODY_TYPES,
    activeTab,
    saveActiveTab,
    updateActiveParams,
    updateActiveTab
  } from '$lib/stores/requests';

  let activeSection = 'params';
  let saving = false;

  $: activeParamsCount = ($activeTab?.params ?? []).filter((r) => r.enabled && r.key.trim()).length;
  $: activeHeadersCount = ($activeTab?.headers ?? []).filter((r) => r.enabled && r.key.trim()).length;
  $: bodyBadge = BODY_TYPES.find((b) => b.id === $activeTab?.bodyType)?.short || undefined;
  $: authBadge = AUTH_TYPES.find((a) => a.id === $activeTab?.auth?.authType)?.short || undefined;

  $: tabs = [
    { id: 'params', label: 'Params', badge: activeParamsCount || undefined },
    { id: 'headers', label: 'Headers', badge: activeHeadersCount || undefined },
    { id: 'body', label: 'Body', badge: bodyBadge },
    { id: 'auth', label: 'Authorization', badge: authBadge },
    { id: 'pre-request', label: 'Pre-request Script' },
    { id: 'tests', label: 'Tests' },
    { id: 'settings', label: 'Settings' }
  ] as TabItem[];

  /**
   * Appends a new enabled row to either the query parameters or request headers table.
   * @param {'params' | 'headers'} field - Target key-value table field on the active tab.
   * @returns {void}
   */
  function addRow(field: 'params' | 'headers') {
    if (!$activeTab) return;
    const next: KeyValueRow[] = [
      ...$activeTab[field],
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        enabled: true,
        key: '',
        value: '',
        description: ''
      }
    ];
    if (field === 'params') {
      updateActiveParams(next);
    } else {
      updateActiveTab({ headers: next });
    }
  }

  /**
   * Saves the currently active request tab to SQLite while guarding against concurrent saves.
   * @returns {Promise<void>}
   */
  async function handleSave() {
    if (!$activeTab || saving) return;
    saving = true;
    try {
      await saveActiveTab();
    } finally {
      saving = false;
    }
  }
</script>

<TabBar {tabs} bind:activeTab={activeSection}>
  <svelte:fragment slot="actions">
    <button type="button" on:click={handleSave} disabled={saving} class="btn-chip">
      <Icon name="save" size={13} className="text-text-secondary" />
      <span>{saving ? 'Saving...' : 'Save'}</span>
    </button>
    <IconButton icon="more" title="More Options" />
  </svelte:fragment>
</TabBar>

<div class="flex-1 bg-bg-main p-4 overflow-y-auto">
  {#if activeSection === 'params'}
    <div class="flex items-center gap-2 mb-3">
      <span class="font-semibold text-text-main text-[13px]">Query Parameters</span>
      <button
        type="button"
        on:click={() => addRow('params')}
        class="btn-chip py-0.5 px-2 text-text-secondary hover:text-text-main ml-2"
      >
        <Icon name="plus" size={13} />
        <span>Add</span>
      </button>
    </div>

    <KeyValueTable
      rows={$activeTab?.params ?? []}
      onChange={(next) => updateActiveParams(next)}
    />
  {:else if activeSection === 'headers'}
    <div class="flex items-center gap-2 mb-3">
      <span class="font-semibold text-text-main text-[13px]">Request Headers</span>
      <button
        type="button"
        on:click={() => addRow('headers')}
        class="btn-chip py-0.5 px-2 text-text-secondary hover:text-text-main ml-2"
      >
        <Icon name="plus" size={13} />
        <span>Add</span>
      </button>
    </div>

    <KeyValueTable
      rows={$activeTab?.headers ?? []}
      onChange={(next) => updateActiveTab({ headers: next })}
    />
  {:else if activeSection === 'body'}
    <BodyEditor />
  {:else if activeSection === 'auth'}
    <AuthEditor />
  {:else}
    <div class="empty-dashed-box">
      Configuration for this section is coming soon.
    </div>
  {/if}
</div>
