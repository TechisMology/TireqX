<script lang="ts">
  export let variant: 'full' | 'icon' | 'app-icon' | 'wordmark' = 'full';
  export let size: number = 28;
  export let className: string = '';
</script>

<div class="flex items-center gap-2.5 select-none {className}">
  {#if variant === 'full' || variant === 'icon' || variant === 'app-icon'}
    <img 
      src="/tireqx.png" 
      alt="TireqX" 
      width={size} 
      height={size} 
      class="shrink-0 object-contain rounded-md"
      style="width: {size}px; height: {size}px;"
    />
  {/if}

  {#if variant === 'full' || variant === 'wordmark'}
    <!-- Wordmark -->
    <div class="flex flex-col justify-center leading-none">
      <span class="font-brand font-bold text-[20px] text-text-main tracking-tight">TireqX</span>
    </div>
  {/if}
</div>
