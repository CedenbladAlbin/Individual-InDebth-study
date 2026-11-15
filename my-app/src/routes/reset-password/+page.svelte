<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  let token = '';
  let password = '';
  let repeat = '';
  let error = '';
  let loading = false;

  onMount(() => {
    token = new URLSearchParams(window.location.search).get('token') ?? '';
    // Keep the token out of the address bar and browser history
    if (token) history.replaceState(history.state, '', '/reset-password');
  });

  async function submit() {
    error = '';
    if (password !== repeat) {
      error = 'The passwords do not match.';
      return;
    }
    loading = true;
    try {
      const res = await fetch('/api/password-reset', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password })
      });
      if (res.ok) {
        await goto('/login?reset=1');
        return;
      }
      error = (await res.json().catch(() => ({}))).message || 'Could not change the password.';
    } catch {
      error = 'Could not reach the server. Try again.';
    }
    loading = false;
  }
</script>

<svelte:head>
  <title>Choose a new password · DnD Session Manager</title>
  <meta name="referrer" content="no-referrer" />
</svelte:head>

<main class="auth">
  <div class="auth-card card">
    <div class="auth-head">
      <h1>Choose a new password</h1>
      <p class="muted">8–72 characters.</p>
    </div>

    {#if !token}
      <div class="alert alert-error" role="alert">This link is missing its reset code. <a href="/forgot-password">Ask for a new link.</a></div>
    {:else}
      {#if error}<div class="alert alert-error" role="alert">{error}</div>{/if}
      <form class="stack" on:submit|preventDefault={submit}>
        <label class="field">
          <span class="field-label">New password</span>
          <input class="input" type="password" autocomplete="new-password" minlength="8" maxlength="72" bind:value={password} required />
        </label>
        <label class="field">
          <span class="field-label">Repeat new password</span>
          <input class="input" type="password" autocomplete="new-password" bind:value={repeat} required />
        </label>
        <button type="submit" class="btn btn-primary btn-lg btn-block" disabled={loading}>
          {loading ? 'Saving…' : 'Set new password'}
        </button>
      </form>
    {/if}

    <p class="auth-switch muted"><a href="/forgot-password">Ask for a new link</a> · <a href="/login">Sign in</a></p>
  </div>
</main>

<style>
  .auth { display: grid; place-items: start center; padding: var(--sp-8) var(--sp-4); }
  .auth-card { display: flex; flex-direction: column; gap: var(--sp-5); width: min(var(--w-auth), 100%); padding: var(--sp-6) var(--sp-5); }
  .auth-head { display: flex; flex-direction: column; gap: var(--sp-2); }
  .auth-head h1 { font-size: var(--fs-lg); }
  .auth-switch { text-align: center; font-size: var(--fs-xs); }
  @media (max-width: 610px) { .auth { padding: var(--sp-6) var(--sp-4); } }
</style>
