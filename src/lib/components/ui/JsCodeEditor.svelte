<script lang="ts">
  import { tick } from 'svelte';
  import type { EnvironmentVar } from '$lib/services/tauri';
  import {
    applyScriptHint,
    getScriptHints,
    type ScriptEditorMode,
    type ScriptHintContext,
    type ScriptHintItem,
    type ScriptHintKind
  } from '$lib/utils/scriptHints';
  import { getTextareaCaretCoords } from '$lib/utils/caretPosition';

  export let value = '';
  export let placeholder = '';
  export let mode: ScriptEditorMode = 'pre-request';
  export let envVars: EnvironmentVar[] = [];
  export let heightClass = 'h-48';
  export let onChange: (nextValue: string) => void = () => {};

  const kindLabelMap: Record<ScriptHintKind, string> = {
    object: 'obj',
    method: 'fn',
    property: 'prp',
    env: 'env',
    variable: 'var',
    keyword: 'kw'
  };

  const kindClassMap: Record<ScriptHintKind, string> = {
    object: 'hint-kind-object',
    method: 'hint-kind-method',
    property: 'hint-kind-property',
    env: 'hint-kind-env',
    variable: 'hint-kind-variable',
    keyword: 'hint-kind-keyword'
  };

  let textareaEl: HTMLTextAreaElement | undefined;
  let gutterEl: HTMLDivElement | undefined;
  let hintListEl: HTMLDivElement | undefined;

  let hintCtx: ScriptHintContext | null = null;
  let activeHintIndex = 0;
  let hintTop = 0;
  let hintLeft = 0;

  $: lineCount = Math.max(1, value.split('\n').length);
  $: activeHintItem = hintCtx ? (hintCtx.items[activeHintIndex] ?? null) : null;

  /**
   * Focuses the underlying script textarea and positions the caret at the specified index.
   * @param {number} [cursorPos] - Optional caret index; defaults to the end of the text.
   * @returns {Promise<void>}
   */
  export async function focusAt(cursorPos?: number): Promise<void> {
    hintCtx = null;
    await tick();
    if (!textareaEl) return;
    const pos = cursorPos ?? textareaEl.value.length;
    textareaEl.focus();
    textareaEl.setSelectionRange(pos, pos);
  }

  /**
   * Closes any visible JavaScript IntelliSense suggestion popover.
   * @returns {void}
   */
  export function dismissHints(): void {
    hintCtx = null;
  }

  /**
   * Computes viewport-clamped coordinates right beneath the active textarea caret.
   * @returns {void}
   */
  function updateHintMenuPosition(): void {
    if (!textareaEl) return;
    const pos = textareaEl.selectionStart ?? textareaEl.value.length;
    const coords = getTextareaCaretCoords(textareaEl, pos);
    const menuWidth = 310;
    const menuHeight = 250;

    const spaceBelow = window.innerHeight - (coords.top + coords.lineHeight);
    const openAbove = spaceBelow < menuHeight && coords.top > menuHeight;

    hintTop = openAbove
      ? Math.max(8, coords.top - menuHeight - 4)
      : coords.top + coords.lineHeight + 4;
    hintLeft = Math.max(8, Math.min(coords.left, window.innerWidth - menuWidth - 8));
  }

  /**
   * Refreshes JavaScript IntelliSense suggestions at the current caret offset.
   * @param {boolean} [explicit=false] - Whether manually triggered via `Ctrl+Space`.
   * @returns {void}
   */
  function refreshHints(explicit = false): void {
    if (!textareaEl) {
      hintCtx = null;
      return;
    }
    const cursorPos = textareaEl.selectionStart ?? textareaEl.value.length;
    const nextCtx = getScriptHints(textareaEl.value, cursorPos, envVars, explicit, mode);
    hintCtx = nextCtx;
    activeHintIndex = 0;

    if (nextCtx) {
      updateHintMenuPosition();
    }
  }

  /**
   * Inserts the chosen JavaScript hint into the editor and positions the caret accurately.
   * @param {ScriptHintItem} item - Selected autocomplete suggestion.
   * @returns {Promise<void>}
   */
  async function selectHint(item: ScriptHintItem): Promise<void> {
    if (!hintCtx || !textareaEl) return;
    const result = applyScriptHint(textareaEl.value, hintCtx, item);
    hintCtx = null;
    onChange(result.nextValue);

    await tick();
    textareaEl.focus();
    textareaEl.setSelectionRange(result.nextCursor, result.nextCursor);

    if (item.insertText.includes('""')) {
      refreshHints(false);
    }
  }

  /**
   * Scrolls the highlighted suggestion item into view within the floating hint list.
   * @returns {void}
   */
  function scrollActiveHintIntoView(): void {
    const el = hintListEl?.querySelector(`[data-hint-idx="${activeHintIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }

  /**
   * Synchronizes the line-number gutter scroll offset with the code textarea.
   * @returns {void}
   */
  function handleEditorScroll(): void {
    if (gutterEl && textareaEl) {
      gutterEl.scrollTop = textareaEl.scrollTop;
    }
    if (hintCtx) {
      updateHintMenuPosition();
    }
  }

  /**
   * Emits the updated script value and refreshes IntelliSense hints on every keystroke.
   * @param {Event} e - Native input event from the script textarea.
   * @returns {void}
   */
  function handleEditorInput(e: Event): void {
    const el = e.currentTarget as HTMLTextAreaElement;
    onChange(el.value);
    refreshHints(false);
  }

  /**
   * Handles IntelliSense navigation (`Ctrl+Space`, arrows, Enter/Tab, Esc) and 2-space Tab indentation.
   * @param {KeyboardEvent} e - Keydown event fired by the script textarea.
   * @returns {Promise<void>}
   */
  async function handleEditorKeydown(e: KeyboardEvent): Promise<void> {
    if (!textareaEl) return;

    if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
      e.preventDefault();
      refreshHints(true);
      return;
    }

    if (hintCtx && hintCtx.items.length > 0) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        hintCtx = null;
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeHintIndex = (activeHintIndex + 1) % hintCtx.items.length;
        await tick();
        scrollActiveHintIntoView();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeHintIndex = (activeHintIndex - 1 + hintCtx.items.length) % hintCtx.items.length;
        await tick();
        scrollActiveHintIntoView();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = hintCtx.items[activeHintIndex];
        if (chosen) {
          await selectHint(chosen);
        }
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const start = textareaEl.selectionStart;
      const end = textareaEl.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);

      await tick();
      textareaEl.setSelectionRange(start + 2, start + 2);
    }
  }

  /**
   * Refreshes hints when moving the caret horizontally with navigation keys.
   * @param {KeyboardEvent} e - Keyup event fired by the script textarea.
   * @returns {void}
   */
  function handleEditorKeyup(e: KeyboardEvent): void {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      refreshHints(false);
    }
  }
</script>

<div class="code-editor-wrap {heightClass}">
  <div bind:this={gutterEl} class="code-editor-gutter" aria-hidden="true">
    {#each Array(lineCount) as _, idx}
      <div>{idx + 1}</div>
    {/each}
  </div>

  <textarea
    bind:this={textareaEl}
    {value}
    on:input={handleEditorInput}
    on:keydown={(e) => void handleEditorKeydown(e)}
    on:keyup={handleEditorKeyup}
    on:scroll={handleEditorScroll}
    on:click={() => refreshHints(false)}
    on:blur={() => (hintCtx = null)}
    spellcheck="false"
    autocomplete="off"
    autocapitalize="off"
    {placeholder}
    class="code-editor-textarea"
  ></textarea>
</div>

{#if hintCtx && hintCtx.items.length > 0}
  <div
    class="var-suggest-menu w-[310px] max-h-none overflow-hidden"
    role="listbox"
    aria-label="JavaScript code suggestions"
    style="top: {hintTop}px; left: {hintLeft}px;"
  >
    <div class="var-suggest-header">
      <span>{hintCtx.scopeTitle}</span>
      <span>Tab / Enter</span>
    </div>

    <div bind:this={hintListEl} class="max-h-[170px] overflow-y-auto flex flex-col gap-0.5">
      {#each hintCtx.items as item, idx (item.kind + ':' + item.label)}
        <button
          type="button"
          role="option"
          data-hint-idx={idx}
          aria-selected={idx === activeHintIndex}
          on:mouseenter={() => (activeHintIndex = idx)}
          on:mousedown|preventDefault={() => void selectHint(item)}
          class="var-suggest-item {idx === activeHintIndex ? 'var-suggest-item-active' : ''}"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="hint-kind-badge {kindClassMap[item.kind]}">
              {kindLabelMap[item.kind]}
            </span>
            <span class="font-mono font-medium text-text-main truncate">{item.label}</span>
          </div>
          <span class="var-suggest-val max-w-[140px]">{item.detail}</span>
        </button>
      {/each}
    </div>

    {#if activeHintItem}
      <div class="mt-0.5 px-2.5 py-1.5 border-t border-border/70 bg-bg-main/60 rounded-b-md">
        <div class="text-[11px] text-text-secondary leading-snug">
          {activeHintItem.description}
        </div>
      </div>
    {/if}
  </div>
{/if}
