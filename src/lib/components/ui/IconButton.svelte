<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';

  export let icon: string;
  export let size: number = 15;
  export let title: string | undefined = undefined;
  export let ariaLabel: string | undefined = undefined;
  export let variant: 'ghost' | 'outline' | 'primary' = 'ghost';
  export let className: string = '';

  const variantClasses: Record<typeof variant, string> = {
    ghost: 'btn-icon',
    outline: 'btn-icon-outline',
    primary: 'btn-icon-primary'
  };
</script>

<button
  type="button"
  on:click
  {title}
  aria-label={ariaLabel ?? title}
  class="{variantClasses[variant]} {className}"
>
  <Icon name={icon} {size} />
</button>
