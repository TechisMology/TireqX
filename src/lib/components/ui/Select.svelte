<script module lang="ts">
  export interface SelectOption {
    value: string;
    label: string;
  }
</script>

<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '$lib/components/ui/Icon.svelte';

  export let id: string | undefined = undefined;
  export let value: string = '';
  export let options: SelectOption[] = [];
  export let placeholder: string = 'Select...';
  export let icon: string | undefined = undefined;
  export let disabled: boolean = false;
  export let size: 'md' | 'sm' | 'xs' = 'md';
  export let className: string = '';
  export let onChange: ((nextValue: string) => void) | undefined = undefined;

  let open = false;
  let triggerEl: HTMLButtonElement | undefined;
  let menuEl: HTMLDivElement | undefined;
  let menuStyle = '';

  $: selectedOption = options.find((opt) => opt.value === value) ?? null;
  $: displayLabel = selectedOption?.label ?? placeholder;

  $: triggerSizeClass =
    size === 'xs'
      ? 'px-2 py-0.5 text-[11px] rounded gap-1.5 bg-bg-surface-subtle hover:bg-bg-surface'
      : size === 'sm'
        ? 'px-2.5 py-1.5 text-[12px] rounded-lg gap-2 bg-bg-surface hover:bg-bg-surface-subtle/60'
        : 'px-3 py-1.5 text-[13px] rounded-lg gap-2 bg-bg-surface hover:bg-bg-surface-subtle/50';

  /**
   * Computes fixed viewport coordinates for the floating listbox so it is never clipped by modals or tables.
   * Automatically flips above the trigger when there is insufficient space below.
   * @returns {void}
   */
  function updateMenuPosition(): void {
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 32 + 12, 240);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight + 12 && rect.top > estimatedHeight + 12;

    const top = openUpward ? Math.max(8, rect.top - estimatedHeight - 4) : rect.bottom + 4;
    const width = Math.max(rect.width, 132);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));

    menuStyle = `top: ${Math.round(top)}px; left: ${Math.round(left)}px; min-width: ${Math.round(width)}px;`;
  }

  /**
   * Toggles the custom select popover and recalculates its viewport placement.
   * @returns {Promise<void>}
   */
  async function toggleOpen(): Promise<void> {
    if (disabled) return;
    open = !open;
    if (open) {
      updateMenuPosition();
      await tick();
      updateMenuPosition();
    }
  }

  /**
   * Selects an option, updates the bound value, notifies `onChange`, and closes the menu.
   * @param {string} nextValue - Chosen option value.
   * @returns {void}
   */
  function pickOption(nextValue: string): void {
    value = nextValue;
    onChange?.(nextValue);
    open = false;
  }

  /**
   * Closes the listbox when clicking outside the trigger or menu.
   * @param {PointerEvent} e - Window pointerdown event.
   * @returns {void}
   */
  function handleWindowPointerDown(e: PointerEvent): void {
    if (!open) return;
    const target = e.target as Node | null;
    if (triggerEl?.contains(target) || menuEl?.contains(target)) return;
    open = false;
  }

  /**
   * Closes the listbox on Escape without dismissing an enclosing modal.
   * @param {KeyboardEvent} e - Window keydown event.
   * @returns {void}
   */
  function handleWindowKeydown(e: KeyboardEvent): void {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      open = false;
      triggerEl?.focus();
    }
  }

  /**
   * Keeps the floating menu aligned on viewport resize or closes on external scroll.
   * @returns {void}
   */
  function handleViewportChange(): void {
    if (open) updateMenuPosition();
  }
</script>

<svelte:window
  on:pointerdown={handleWindowPointerDown}
  on:keydown={handleWindowKeydown}
  on:resize={handleViewportChange}
/>

<button
  bind:this={triggerEl}
  {id}
  type="button"
  {disabled}
  on:click={() => void toggleOpen()}
  aria-haspopup="listbox"
  aria-expanded={open}
  class="w-full flex items-center justify-between border transition-all cursor-pointer text-left outline-none disabled:opacity-50 disabled:cursor-not-allowed {open
    ? 'border-primary ring-1 ring-primary/20'
    : 'border-border'} {triggerSizeClass} {className}"
>
  <span class="flex items-center gap-2 min-w-0 flex-1">
    {#if icon}
      <Icon name={icon} size={size === 'xs' ? 12 : 14} className="text-text-muted shrink-0" />
    {/if}
    <span class="truncate {selectedOption ? 'text-text-main' : 'text-text-muted'}">
      {displayLabel}
    </span>
  </span>
  <Icon
    name="chevron-down"
    size={size === 'xs' ? 12 : 14}
    className="text-text-muted shrink-0 transition-transform duration-150 {open ? 'rotate-180' : ''}"
  />
</button>

{#if open}
  <div
    bind:this={menuEl}
    role="listbox"
    style={menuStyle}
    class="fixed z-[60] max-h-60 overflow-y-auto bg-bg-surface border border-border rounded-lg shadow-lg p-1 flex flex-col gap-0.5"
  >
    {#each options as opt (opt.value)}
      <button
        type="button"
        role="option"
        aria-selected={opt.value === value}
        on:click={() => pickOption(opt.value)}
        class="dropdown-item {opt.value === value ? 'dropdown-item-active' : ''}"
      >
        <span class="truncate">{opt.label}</span>
        {#if opt.value === value}
          <Icon name="check" size={13} className="text-primary shrink-0" />
        {/if}
      </button>
    {/each}
  </div>
{/if}
