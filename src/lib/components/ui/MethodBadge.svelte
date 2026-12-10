<script lang="ts">
  export let method: string;
  export let size: 'xs' | 'sm' | 'md' = 'xs';
  export let fixedWidth: boolean = false;
  export let short: boolean | undefined = undefined;

  const methodClassMap: Record<string, string> = {
    GET: 'method-get',
    POST: 'method-post',
    PUT: 'method-put',
    PATCH: 'method-patch',
    DEL: 'method-del',
    DELETE: 'method-del',
    HEAD: 'method-head',
    OPTIONS: 'method-options'
  };

  const shortMethodMap: Record<string, string> = {
    DELETE: 'DEL',
    OPTIONS: 'OPT'
  };

  const sizeClassMap: Record<typeof size, string> = {
    xs: 'text-[10px]',
    sm: 'text-[11px]',
    md: 'text-[13px]'
  };

  const fixedWidthClassMap: Record<typeof size, string> = {
    xs: 'w-7 shrink-0',
    sm: 'w-8 shrink-0',
    md: 'w-11 shrink-0'
  };

  $: upperMethod = method.toUpperCase();
  $: colorClass = methodClassMap[upperMethod] ?? 'text-text-secondary';
  $: useShort = short ?? fixedWidth;
  $: displayMethod = useShort ? (shortMethodMap[upperMethod] ?? upperMethod) : method;
</script>

<span
  title={method}
  class="inline-block whitespace-nowrap font-mono font-bold {sizeClassMap[size]} {fixedWidth ? fixedWidthClassMap[size] : ''} {colorClass}"
>
  {displayMethod}
</span>
