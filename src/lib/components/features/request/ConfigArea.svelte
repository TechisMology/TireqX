<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import IconButton from '$lib/components/ui/IconButton.svelte';
  import Dropdown from '$lib/components/ui/Dropdown.svelte';
  import Modal from '$lib/components/ui/Modal.svelte';
  import TabBar, { type TabItem } from '$lib/components/ui/TabBar.svelte';
  import KeyValueTable, { type KeyValueRow } from './KeyValueTable.svelte';
  import BodyEditor from './BodyEditor.svelte';
  import AuthEditor from './AuthEditor.svelte';
  import PreRequestEditor from './PreRequestEditor.svelte';
  import TestsEditor from './TestsEditor.svelte';
  import RequestSettingsEditor from './RequestSettingsEditor.svelte';
  import ManageCookiesModal from './ManageCookiesModal.svelte';
  import {
    AUTH_TYPES,
    BODY_TYPES,
    activeEnvironment,
    activeTab,
    clearActiveResponse,
    cookies,
    countActiveRequestSettings,
    isSavingTab,
    lastSavedTabId,
    openSaveAsModal,
    removeSavedRequest,
    requestSaveActiveTab,
    resetActiveRequest,
    updateActiveParams,
    updateActiveTab
  } from '$lib/stores/requests';
  import { appSettings } from '$lib/stores/settings';
  import { showToast } from '$lib/stores/toast';
  import { buildResolvedRequestUrl, generateCurlCommand } from '$lib/utils/curl';

  let activeSection = 'params';
  let moreOpen = false;
  let cookiesModalOpen = false;
  let resetModalOpen = false;
  let deleteModalOpen = false;
  let deletingRequest = false;

  $: activeParamsCount = ($activeTab?.params ?? []).filter((r) => r.enabled && r.key.trim()).length;
  $: activeHeadersCount = ($activeTab?.headers ?? []).filter((r) => r.enabled && r.key.trim()).length;
  $: bodyBadge = BODY_TYPES.find((b) => b.id === $activeTab?.bodyType)?.short || undefined;
  $: authBadge = AUTH_TYPES.find((a) => a.id === $activeTab?.auth?.authType)?.short || undefined;
  $: hasPreRequest = Boolean($activeTab?.preRequestScript?.trim());
  $: hasTestScript = Boolean($activeTab?.testScript?.trim());
  $: testResults = $activeTab?.testResults ?? [];
  $: passedTestsCount = testResults.filter((r) => r.passed).length;
  $: failedTestsCount = testResults.length - passedTestsCount;
  $: hasTestError = Boolean($activeTab?.testError);
  $: testTabBadge =
    testResults.length > 0
      ? `${passedTestsCount}/${testResults.length}`
      : hasTestError
        ? 'ERR'
        : hasTestScript
          ? 'JS'
          : undefined;
  $: testTabBadgeClass =
    hasTestError || failedTestsCount > 0
      ? '!bg-red-500/15 !text-red-500 font-semibold'
      : testResults.length > 0
        ? '!bg-[#DCFCE7] !text-[#166534] font-semibold'
        : undefined;
  $: requestSettingsCount = countActiveRequestSettings($activeTab?.settings);
  $: justSaved = $lastSavedTabId !== null && $lastSavedTabId === $activeTab?.id;
  $: hasResponseOrOutput = Boolean(
    $activeTab?.response ||
      $activeTab?.error ||
      ($activeTab?.testResults?.length ?? 0) > 0 ||
      ($activeTab?.preRequestLogs?.length ?? 0) > 0 ||
      ($activeTab?.testLogs?.length ?? 0) > 0
  );

  $: tabs = [
    { id: 'params', label: 'Params', badge: activeParamsCount || undefined },
    { id: 'headers', label: 'Headers', badge: activeHeadersCount || undefined },
    { id: 'body', label: 'Body', badge: bodyBadge },
    { id: 'auth', label: 'Authorization', badge: authBadge },
    { id: 'pre-request', label: 'Pre-request Script', badge: hasPreRequest ? 'JS' : undefined },
    { id: 'tests', label: 'Tests', badge: testTabBadge, badgeClass: testTabBadgeClass },
    { id: 'settings', label: 'Settings', badge: requestSettingsCount || undefined }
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
   * Triggers the save workflow for the active tab (immediate save or Save Request dialog for new tabs).
   * @returns {Promise<void>}
   */
  async function handleSave(): Promise<void> {
    await requestSaveActiveTab();
  }

  /**
   * Opens the Save Request dialog in "Save As" mode to create a new saved copy of the active request.
   * @returns {void}
   */
  function handleSaveAs(): void {
    moreOpen = false;
    openSaveAsModal();
  }

  /**
   * Builds a lookup map of enabled variables from the currently active environment.
   * @returns {Record<string, string>} Key-value map of active environment variables.
   */
  function getActiveEnvMap(): Record<string, string> {
    const envVars: Record<string, string> = {};
    for (const v of $activeEnvironment?.variables ?? []) {
      if (v.enabled && v.key.trim()) {
        envVars[v.key.trim()] = v.value;
      }
    }
    return envVars;
  }

  /**
   * Copies the active request's resolved full URL (with environment variables and query params) to clipboard.
   * @returns {Promise<void>}
   */
  async function handleCopyResolvedUrl(): Promise<void> {
    moreOpen = false;
    if (!$activeTab) return;

    const resolvedUrl = buildResolvedRequestUrl($activeTab, getActiveEnvMap());
    if (!resolvedUrl.trim()) {
      showToast({
        title: 'URL is empty',
        variant: 'info',
        durationMs: 2200
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(resolvedUrl);
      showToast({
        title: 'Copied resolved URL',
        message: resolvedUrl,
        variant: 'success',
        durationMs: 2500
      });
    } catch {
      showToast({
        title: 'Copy failed',
        message: 'Unable to access the system clipboard.',
        variant: 'error',
        durationMs: 3000
      });
    }
  }

  /**
   * Generates a `curl` command from the active request and copies it to the system clipboard.
   * @returns {Promise<void>}
   */
  async function handleCopyCurl(): Promise<void> {
    moreOpen = false;
    if (!$activeTab) return;

    const curl = generateCurlCommand($activeTab, getActiveEnvMap(), $appSettings);
    try {
      await navigator.clipboard.writeText(curl);
      showToast({
        title: 'Copied as cURL',
        message: 'Command copied to clipboard.',
        variant: 'success',
        durationMs: 2500
      });
    } catch {
      showToast({
        title: 'Copy failed',
        message: 'Unable to access the system clipboard.',
        variant: 'error',
        durationMs: 3000
      });
    }
  }

  /**
   * Clears response data, errors, and script/test logs on the active tab.
   * @returns {void}
   */
  function handleClearResponse(): void {
    moreOpen = false;
    clearActiveResponse();
  }

  /**
   * Prompts the user to confirm resetting all fields of the active request tab.
   * @returns {void}
   */
  function handleRequestReset(): void {
    moreOpen = false;
    if (!$activeTab) return;
    resetModalOpen = true;
  }

  /**
   * Confirms and resets all request inputs, scripts, settings, and response on the active tab.
   * @returns {void}
   */
  function handleConfirmReset(): void {
    resetActiveRequest();
    resetModalOpen = false;
    showToast({
      title: 'Request reset',
      variant: 'info',
      durationMs: 2200
    });
  }

  /**
   * Prompts the user to confirm deleting the currently saved request from its collection.
   * @returns {void}
   */
  function handleRequestDelete(): void {
    moreOpen = false;
    if (!$activeTab?.savedRequestId) return;
    deleteModalOpen = true;
  }

  /**
   * Deletes the currently saved request from SQLite and detaches the active tab.
   * @returns {Promise<void>}
   */
  async function handleConfirmDelete(): Promise<void> {
    const savedId = $activeTab?.savedRequestId;
    const savedName = $activeTab?.name ?? 'Request';
    if (!savedId || deletingRequest) return;

    deletingRequest = true;
    try {
      await removeSavedRequest(savedId);
      deleteModalOpen = false;
      showToast({
        title: 'Request deleted',
        message: `"${savedName}" removed from collection.`,
        variant: 'success',
        durationMs: 2500
      });
    } finally {
      deletingRequest = false;
    }
  }
</script>

<TabBar {tabs} bind:activeTab={activeSection}>
  <svelte:fragment slot="actions">
    <button
      type="button"
      on:click={() => (cookiesModalOpen = true)}
      title="Manage Cookies"
      class="btn-chip"
    >
      <Icon name="cookie" size={13} className="text-text-secondary" />
      <span>Cookies</span>
      {#if $cookies.length > 0}
        <span class="tab-badge">{$cookies.length}</span>
      {/if}
    </button>

    <button
      type="button"
      on:click={handleSave}
      disabled={$isSavingTab || !$activeTab}
      title="Save Request (Ctrl+S)"
      class="btn-chip disabled:opacity-60"
    >
      <Icon
        name={justSaved ? 'check' : 'save'}
        size={13}
        className={justSaved ? 'text-emerald-600' : 'text-text-secondary'}
      />
      <span>{$isSavingTab ? 'Saving...' : justSaved ? 'Saved' : 'Save'}</span>
    </button>

    <Dropdown bind:open={moreOpen} align="right" menuClass="min-w-[192px]">
      <svelte:fragment slot="trigger">
        <IconButton
          icon="more"
          title="Request Options"
          on:click={() => (moreOpen = !moreOpen)}
        />
      </svelte:fragment>

      <button
        type="button"
        role="menuitem"
        disabled={!$activeTab}
        on:click={handleSaveAs}
        class="dropdown-item justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="save" size={13} className="text-text-muted shrink-0" />
        <span>Save As...</span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={!$activeTab}
        on:click={() => void handleCopyCurl()}
        class="dropdown-item justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="code" size={13} className="text-text-muted shrink-0" />
        <span>Copy as cURL</span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={!$activeTab || !$activeTab.url.trim()}
        on:click={() => void handleCopyResolvedUrl()}
        class="dropdown-item justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="copy" size={13} className="text-text-muted shrink-0" />
        <span>Copy Resolved URL</span>
      </button>

      <div class="dropdown-divider"></div>

      <button
        type="button"
        role="menuitem"
        disabled={!hasResponseOrOutput}
        on:click={handleClearResponse}
        class="dropdown-item justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="refresh" size={13} className="text-text-muted shrink-0" />
        <span>Clear Response</span>
      </button>

      <button
        type="button"
        role="menuitem"
        disabled={!$activeTab}
        on:click={handleRequestReset}
        class="dropdown-item dropdown-item-danger justify-start disabled:opacity-45 disabled:cursor-not-allowed"
      >
        <Icon name="trash" size={13} className="shrink-0" />
        <span>Reset Request</span>
      </button>

      {#if $activeTab?.savedRequestId}
        <button
          type="button"
          role="menuitem"
          on:click={handleRequestDelete}
          class="dropdown-item dropdown-item-danger justify-start"
        >
          <Icon name="trash" size={13} className="shrink-0" />
          <span>Delete from Collection</span>
        </button>
      {/if}
    </Dropdown>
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
  {:else if activeSection === 'pre-request'}
    <PreRequestEditor />
  {:else if activeSection === 'tests'}
    <TestsEditor />
  {:else if activeSection === 'settings'}
    <RequestSettingsEditor />
  {/if}
</div>

<ManageCookiesModal bind:open={cookiesModalOpen} />

<Modal bind:open={resetModalOpen} title="Reset Request">
  <p class="text-[13px] text-text-secondary leading-relaxed">
    Clear the URL, parameters, headers, body, authorization, scripts, and per-request settings on
    <span class="font-semibold text-text-main">{$activeTab?.name ?? 'this tab'}</span>?
  </p>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (resetModalOpen = false)}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="button"
      on:click={handleConfirmReset}
      class="bg-red-600 hover:bg-red-700 text-white rounded-lg py-1.5 px-4 text-[12px] font-medium transition-colors cursor-pointer"
    >
      Reset Request
    </button>
  </svelte:fragment>
</Modal>

<Modal bind:open={deleteModalOpen} title="Delete Saved Request">
  <p class="text-[13px] text-text-secondary leading-relaxed">
    Remove <span class="font-semibold text-text-main">{$activeTab?.name ?? 'this request'}</span>
    from its collection permanently? The current tab will remain open as an unsaved draft.
  </p>

  <svelte:fragment slot="footer">
    <button
      type="button"
      on:click={() => (deleteModalOpen = false)}
      disabled={deletingRequest}
      class="btn-secondary text-[12px] py-1.5 px-3"
    >
      Cancel
    </button>
    <button
      type="button"
      on:click={() => void handleConfirmDelete()}
      disabled={deletingRequest}
      class="bg-red-600 hover:bg-red-700 text-white rounded-lg py-1.5 px-4 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-60"
    >
      {deletingRequest ? 'Deleting...' : 'Delete Request'}
    </button>
  </svelte:fragment>
</Modal>
