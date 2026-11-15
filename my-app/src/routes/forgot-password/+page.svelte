<script lang="ts">
  let email = '';
  let sent = false;
  let error = '';
  let loading = false;

  async function submit() {
    loading = true;
    error = '';
    try {
      const res = await fetch('/api/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      if (res.ok) sent = true;
      else error = (await res.json().catch(() => ({}))).message || 'Something went wrong. Try again.';
    } catch {
      error = 'Could not reach the server. Try again.';
    }
    loading = false;
  }
</script>

<svelte:head>
  <title>Forgot password · DnD Session Manager</title>
</svelte:head>

<main class="auth">
  <div class="auth-card card">
    <div class="auth-head">
      <h1>Forgot your password?</h1>
      <p class="muted">Enter your email and we'll send you a link to choose a new one.</p>
    </div>

    {#if sent}
      <div class="alert alert-success" role="status">
        If there is an account for <strong>{email}</strong>, a reset link is on its way. It works for one hour. Check your spam folder if it doesn't show up.
      </div>
    {:else}
      {#if error}<div class="alert alert-error" role="alert">{error}</div>{/if}
      <form class="stack" on:submit|preventDefault={submit}>
        <label class="field">
          <span class="field-label">Email</span>
          <input class="input" type="email" autocomplete="email" bind:value={email} required />
        </label>
        <button type="submit" class="btn btn-primary btn-lg btn-block" disabled={loading}>
          {loading ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    {/if}

    <p class="auth-switch muted"><a href="/login">Back to sign in</a></p>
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
