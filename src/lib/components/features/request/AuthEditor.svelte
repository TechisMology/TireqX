<script lang="ts">
  import Icon from '$lib/components/ui/Icon.svelte';
  import { AUTH_TYPES, activeTab, updateActiveAuth } from '$lib/stores/requests';
  import type { AuthType } from '$lib/services/tauri';

  let showPassword = false;

  $: auth = $activeTab?.auth;
  $: authType = auth?.authType ?? 'none';

  /**
   * Switches the active request's authorization scheme.
   * @param {AuthType} type - Target authorization type (`none`, `bearer`, `basic`, or `api-key`).
   * @returns {void}
   */
  function selectAuthType(type: AuthType): void {
    updateActiveAuth({ authType: type });
  }

  /**
   * Toggles plaintext visibility for password and API key inputs.
   * @returns {void}
   */
  function togglePasswordVisibility(): void {
    showPassword = !showPassword;
  }
</script>

<div class="flex flex-wrap items-center justify-between gap-2 mb-3">
  <div class="flex flex-wrap items-center gap-2">
    <span class="font-semibold text-text-main text-[13px]">Authorization</span>
    <div class="segmented-group ml-1">
      {#each AUTH_TYPES as item}
        <button
          type="button"
          on:click={() => selectAuthType(item.id)}
          class="segmented-btn {authType === item.id ? 'segmented-btn-active' : ''}"
        >
          {item.label}
        </button>
      {/each}
    </div>
  </div>
</div>

{#if authType === 'none'}
  <div class="empty-dashed-box">
    This request does not use any authorization. Select Bearer Token, Basic Auth, or API Key above.
  </div>
{:else if authType === 'bearer'}
  <div class="config-card space-y-3">
    <div class="flex flex-col gap-1.5">
      <label for="auth-bearer-token" class="text-[12px] font-medium text-text-secondary">
        Token
      </label>
      <div class="input-box">
        <Icon name="lock" size={14} className="shrink-0 text-text-muted" />
        <input
          id="auth-bearer-token"
          type={showPassword ? 'text' : 'password'}
          value={auth?.token ?? ''}
          on:input={(e) => updateActiveAuth({ token: e.currentTarget.value })}
          placeholder="Enter Bearer token or {'{{token}}'}"
          class="input-base w-full font-mono text-[13px]"
        />
        <button
          type="button"
          on:click={togglePasswordVisibility}
          title={showPassword ? 'Hide token' : 'Show token'}
          class="btn-ghost p-1 text-text-muted hover:text-text-main shrink-0"
        >
          <Icon name={showPassword ? 'eye-off' : 'eye'} size={14} />
        </button>
      </div>
    </div>

    <p class="text-[11px] text-text-muted leading-relaxed">
      Sent as <code class="font-mono text-text-secondary">Authorization: Bearer &lt;token&gt;</code>.
      Environment <code class="font-mono text-text-secondary">{'{{variable}}'}</code> placeholders are supported, and explicit Headers override this value.
    </p>
  </div>
{:else if authType === 'basic'}
  <div class="config-card space-y-3">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div class="flex flex-col gap-1.5">
        <label for="auth-basic-user" class="text-[12px] font-medium text-text-secondary">
          Username
        </label>
        <div class="input-box">
          <input
            id="auth-basic-user"
            type="text"
            value={auth?.username ?? ''}
            on:input={(e) => updateActiveAuth({ username: e.currentTarget.value })}
            placeholder="Username or {'{{username}}'}"
            class="input-base w-full font-mono text-[13px]"
          />
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="auth-basic-pass" class="text-[12px] font-medium text-text-secondary">
          Password
        </label>
        <div class="input-box">
          <input
            id="auth-basic-pass"
            type={showPassword ? 'text' : 'password'}
            value={auth?.password ?? ''}
            on:input={(e) => updateActiveAuth({ password: e.currentTarget.value })}
            placeholder="Password or {'{{password}}'}"
            class="input-base w-full font-mono text-[13px]"
          />
          <button
            type="button"
            on:click={togglePasswordVisibility}
            title={showPassword ? 'Hide password' : 'Show password'}
            class="btn-ghost p-1 text-text-muted hover:text-text-main shrink-0"
          >
            <Icon name={showPassword ? 'eye-off' : 'eye'} size={14} />
          </button>
        </div>
      </div>
    </div>

    <p class="text-[11px] text-text-muted leading-relaxed">
      Credentials are Base64-encoded into <code class="font-mono text-text-secondary">Authorization: Basic ...</code>.
      Explicit <code class="font-mono text-text-secondary">Authorization</code> headers in the Headers tab take precedence.
    </p>
  </div>
{:else if authType === 'api-key'}
  <div class="config-card space-y-3">
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div class="flex flex-col gap-1.5">
        <label for="auth-apikey-name" class="text-[12px] font-medium text-text-secondary">
          Key
        </label>
        <div class="input-box">
          <input
            id="auth-apikey-name"
            type="text"
            value={auth?.apiKeyName ?? ''}
            on:input={(e) => updateActiveAuth({ apiKeyName: e.currentTarget.value })}
            placeholder="e.g. X-API-Key or api_key"
            class="input-base w-full font-mono text-[13px]"
          />
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label for="auth-apikey-value" class="text-[12px] font-medium text-text-secondary">
          Value
        </label>
        <div class="input-box">
          <input
            id="auth-apikey-value"
            type={showPassword ? 'text' : 'password'}
            value={auth?.apiKeyValue ?? ''}
            on:input={(e) => updateActiveAuth({ apiKeyValue: e.currentTarget.value })}
            placeholder="API key value or {'{{apiKey}}'}"
            class="input-base w-full font-mono text-[13px]"
          />
          <button
            type="button"
            on:click={togglePasswordVisibility}
            title={showPassword ? 'Hide value' : 'Show value'}
            class="btn-ghost p-1 text-text-muted hover:text-text-main shrink-0"
          >
            <Icon name={showPassword ? 'eye-off' : 'eye'} size={14} />
          </button>
        </div>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2 pt-1">
      <span class="text-[12px] font-medium text-text-secondary">Add to</span>
      <div class="segmented-group">
        <button
          type="button"
          on:click={() => updateActiveAuth({ apiKeyIn: 'header' })}
          class="segmented-btn {(auth?.apiKeyIn ?? 'header') === 'header' ? 'segmented-btn-active' : ''}"
        >
          Header
        </button>
        <button
          type="button"
          on:click={() => updateActiveAuth({ apiKeyIn: 'query' })}
          class="segmented-btn {auth?.apiKeyIn === 'query' ? 'segmented-btn-active' : ''}"
        >
          Query Params
        </button>
      </div>
    </div>

    <p class="text-[11px] text-text-muted leading-relaxed">
      {#if auth?.apiKeyIn === 'query'}
        Appended to the request URL as a query parameter when sending. Environment <code class="font-mono text-text-secondary">{'{{variable}}'}</code> placeholders are supported.
      {:else}
        Sent as a request header when sending. Explicit headers with the same name in the Headers tab take precedence.
      {/if}
    </p>
  </div>
{/if}
