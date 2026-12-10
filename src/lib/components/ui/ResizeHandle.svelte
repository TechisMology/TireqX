<script lang="ts">
  export let orientation: 'horizontal' | 'vertical' = 'vertical';
  export let onResize: (delta: number) => void;
  export let onResizeStart: (() => void) | undefined = undefined;
  export let onResizeEnd: (() => void) | undefined = undefined;
  export let onReset: (() => void) | undefined = undefined;

  let active = false;
  let startPos = 0;

  function handlePointerDown(e: PointerEvent) {
    e.preventDefault();
    active = true;
    startPos = orientation === 'vertical' ? e.clientX : e.clientY;
    onResizeStart?.();
  }

  function handlePointerMove(e: PointerEvent) {
    if (!active) return;
    const currentPos = orientation === 'vertical' ? e.clientX : e.clientY;
    onResize(currentPos - startPos);
  }

  function handlePointerUp() {
    if (!active) return;
    active = false;
    onResizeEnd?.();
  }
</script>

<svelte:window
  on:pointermove={handlePointerMove}
  on:pointerup={handlePointerUp}
  on:pointercancel={handlePointerUp}
/>

<div
  role="separator"
  aria-orientation={orientation}
  tabindex="-1"
  on:pointerdown={handlePointerDown}
  on:dblclick={() => onReset?.()}
  title="Geser untuk ubah ukuran (klik 2x untuk reset)"
  class="{orientation === 'vertical' ? 'resize-handle-x' : 'resize-handle-y'} {active ? 'resize-handle-active' : ''}"
></div>
