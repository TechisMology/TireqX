<script lang="ts">
  import PanelHeader from '$lib/components/ui/PanelHeader.svelte';
  import Icon from '$lib/components/ui/Icon.svelte';
  import { openSettingsView } from '$lib/stores/requests';
  import {
    APP_VERSION,
    activeSettingsSection,
    settingsOpen,
    type SettingsSectionId
  } from '$lib/stores/settings';

  const sections: ReadonlyArray<{
    id: SettingsSectionId;
    label: string;
    description: string;
    icon: string;
  }> = [
    {
      id: 'general',
      label: 'General',
      description: 'Theme & response viewer',
      icon: 'sun'
    },
    {
      id: 'request',
      label: 'Request & HTTP',
      description: 'Timeout, SSL, redirects',
      icon: 'shield'
    },
    {
      id: 'mcp',
      label: 'MCP Server',
      description: 'AI agent bridge & config',
      icon: 'code'
    },
    {
      id: 'shortcuts',
      label: 'Shortcuts',
      description: 'Keyboard shortcuts',
      icon: 'keyboard'
    },
    {
      id: 'data',
      label: 'Data & Storage',
      description: 'Local storage & cleanup',
      icon: 'database'
    }
  ];

  /**
   * Opens the Settings view in the main workspace at the chosen category.
   * @param {SettingsSectionId} id - Settings category identifier.
   * @returns {void}
   */
  function selectSection(id: SettingsSectionId): void {
    openSettingsView(id);
  }
</script>

<PanelHeader title="Settings" />

<div class="flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-0.5">
  {#each sections as section (section.id)}
    {@const isActive = $settingsOpen && $activeSettingsSection === section.id}
    <button
      type="button"
      on:click={() => selectSection(section.id)}
      class="tree-item w-full text-left py-2 px-2.5 gap-2.5 {isActive ? 'tree-item-active' : ''}"
    >
      <Icon
        name={section.icon}
        size={15}
        className="shrink-0 {isActive ? 'text-primary' : 'text-text-muted'}"
      />
      <div class="min-w-0 flex-1">
        <div class="text-[12px] font-medium text-text-main truncate">{section.label}</div>
        <div class="text-[11px] text-text-muted truncate">{section.description}</div>
      </div>
    </button>
  {/each}
</div>

<div class="px-3 py-2.5 border-t border-border text-[11px] text-text-muted flex items-center justify-between">
  <span>TireqX Desktop</span>
  <span class="font-mono">v{APP_VERSION}</span>
</div>
