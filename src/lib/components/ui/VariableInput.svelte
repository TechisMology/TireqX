<script lang="ts">
  import { tick } from 'svelte';
  import { activeEnvironment, globalVariables } from '$lib/stores/requests';
  import {
    extractVariableTrigger,
    filterEnvironmentVariables,
    insertVariableSuggestion,
    mergeScopedVariables,
    type VariableTrigger
  } from '$lib/utils/variables';

  export let value: string = '';
  export let id: string | undefined = undefined;
  export let type: 'text' | 'password' = 'text';
  export let multiline: boolean = false;
  export let placeholder: string = '';
  export let className: string = '';
  export let onInput: ((val: string) => void) | undefined = undefined;
  export let onKeydown: ((e: KeyboardEvent) => void) | undefined = undefined;

  let inputEl: HTMLInputElement | HTMLTextAreaElement | undefined;
  let trigger: VariableTrigger | null = null;
  let activeIndex = 0;
  let menuTop = 0;
  let menuLeft = 0;
  let menuWidth = 260;

  $: envVars = mergeScopedVariables($globalVariables, $activeEnvironment?.variables ?? []);
  $: suggestions = trigger ? filterEnvironmentVariables(envVars, trigger.query) : [];
  $: if (activeIndex >= suggestions.length) {
    activeIndex = 0;
  }

  /**
   * Computes viewport-clamped floating coordinates for the variable suggestion menu.
   * @returns {void}
   */
  function updateMenuPosition(): void {
    if (!inputEl) return;
    const rect = inputEl.getBoundingClientRect();
    const estimatedHeight = 220;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < estimatedHeight && rect.top > estimatedHeight;

    menuTop = openAbove ? Math.max(8, rect.top - estimatedHeight - 4) : rect.bottom + 4;
    menuLeft = Math.max(8, Math.min(rect.left, window.innerWidth - 280));
    menuWidth = Math.max(240, Math.min(rect.width, 340));
  }

  /**
   * Refreshes the active `{{variable` trigger based on the current input value and caret offset.
   * @returns {void}
   */
  function syncTriggerFromCursor(): void {
    if (!inputEl) {
      trigger = null;
      return;
    }
    const cursorPos = inputEl.selectionStart ?? inputEl.value.length;
    const nextTrigger = extractVariableTrigger(inputEl.value, cursorPos);
    trigger = nextTrigger;
    if (nextTrigger) {
      activeIndex = 0;
      updateMenuPosition();
    }
  }

  /**
   * Handles input events, propagating the updated text and updating autocomplete suggestions.
   * @param {Event} e - Native input event from `<input>` or `<textarea>`.
   * @returns {void}
   */
  function handleInput(e: Event): void {
    const el = e.currentTarget as HTMLInputElement | HTMLTextAreaElement;
    const nextVal = el.value;
    onInput?.(nextVal);
    syncTriggerFromCursor();
  }

  /**
   * Inserts the chosen environment variable placeholder at the active `{{` trigger position.
   * @param {string} key - Variable name to insert inside `{{...}}`.
   * @returns {Promise<void>}
   */
  async function applySuggestion(key: string): Promise<void> {
    if (!trigger || !inputEl) return;
    const result = insertVariableSuggestion(inputEl.value, trigger, key);
    trigger = null;
    onInput?.(result.nextValue);

    await tick();
    inputEl.focus();
    inputEl.setSelectionRange(result.nextCursor, result.nextCursor);
  }

  /**
   * Handles keyboard navigation within the suggestion popup before delegating to `onKeydown`.
   * @param {KeyboardEvent} e - Native keydown event.
   * @returns {void}
   */
  function handleKeydown(e: KeyboardEvent): void {
    if (trigger) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        trigger = null;
        return;
      }

      if (suggestions.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          activeIndex = (activeIndex + 1) % suggestions.length;
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          activeIndex = (activeIndex - 1 + suggestions.length) % suggestions.length;
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          const chosen = suggestions[activeIndex];
          if (chosen) {
            void applySuggestion(chosen.key);
          }
          return;
        }
      }
    }

    onKeydown?.(e);
  }

  /**
   * Updates trigger tracking when the user moves the caret with arrow keys.
   * @param {KeyboardEvent} e - Native keyup event.
   * @returns {void}
   */
  function handleKeyup(e: KeyboardEvent): void {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      syncTriggerFromCursor();
    }
  }

  /**
   * Dismisses the suggestion popup when the input loses focus.
   * @returns {void}
   */
  function handleBlur(): void {
    trigger = null;
  }
</script>

{#if multiline}
  <textarea
    bind:this={inputEl}
    {id}
    {value}
    {placeholder}
    on:input={handleInput}
    on:keydown={handleKeydown}
    on:keyup={handleKeyup}
    on:click={syncTriggerFromCursor}
    on:blur={handleBlur}
    class={className}
  ></textarea>
{:else}
  <input
    bind:this={inputEl}
    {id}
    {type}
    {value}
    {placeholder}
    on:input={handleInput}
    on:keydown={handleKeydown}
    on:keyup={handleKeyup}
    on:click={syncTriggerFromCursor}
    on:blur={handleBlur}
    class={className}
  />
{/if}

{#if trigger}
  <div
    class="var-suggest-menu"
    role="listbox"
    aria-label="Environment variable suggestions"
    style="top: {menuTop}px; left: {menuLeft}px; min-width: {menuWidth}px;"
  >
    <div class="var-suggest-header">
      <span>Variables</span>
      <span class="truncate max-w-[160px]">
        {$activeEnvironment
          ? `${$activeEnvironment.name}${$globalVariables.some((v) => v.enabled && v.key.trim()) ? ' + Globals' : ''}`
          : $globalVariables.some((v) => v.enabled && v.key.trim())
            ? 'Globals'
            : 'No Environment'}
      </span>
    </div>

    {#if envVars.length === 0}
      <div class="px-2.5 py-2 text-[11px] text-text-muted">
        Select an active environment or add Global variables to use placeholders.
      </div>
    {:else if suggestions.length === 0}
      <div class="px-2.5 py-2 text-[11px] text-text-muted">
        No matching variables found.
      </div>
    {:else}
      {#each suggestions as item, idx (item.id)}
        <button
          type="button"
          role="option"
          aria-selected={idx === activeIndex}
          on:mouseenter={() => (activeIndex = idx)}
          on:mousedown|preventDefault={() => void applySuggestion(item.key)}
          class="var-suggest-item {idx === activeIndex ? 'var-suggest-item-active' : ''}"
        >
          <span class="flex items-center gap-1.5 min-w-0 shrink-0">
            <span class="var-suggest-token">{'{{'}{item.key.trim()}{'}}'}</span>
            {#if item.scope === 'global'}
              <span class="text-[9px] uppercase tracking-wider px-1 py-0.5 rounded bg-bg-surface-subtle text-text-muted">
                Global
              </span>
            {/if}
          </span>
          <span class="var-suggest-val">
            {item.secret ? '••••••••' : (item.value || '(empty)')}
          </span>
        </button>
      {/each}
    {/if}
  </div>
{/if}
