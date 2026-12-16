<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';

  export let data;

  let error = '';
  let joining = false;
  $: next = encodeURIComponent(`/join/${data.code}`);

  async function join() {
    joining = true;
    error = '';
    try {
      const res = await api(`/api/invites/${data.code}`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        await goto(body.role === 'dm' ? `/game/${body.gameId}/chat` : `/play/${body.gameId}`);
        return;
      }
      error = body.message || 'Could not join the campaign.';
    } catch {
      error = 'Could not reach the server. Try again.';
    }
    joining = false;
  }
</script>

<svelte:head>
  <title>Join {data.gameName} · DnD Session Manager</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main class="auth">
  <div class="auth-card card">
    <div class="auth-head">
      <span class="eyebrow">You're invited</span>
      <h1>{data.gameName}</h1>
      <p class="muted">{data.dm} wants you at the table. Join to ask questions, share your reactions after a session and plan the next one.</p>
    </div>
    {#if error}<div class="alert alert-error" role="alert">{error}</div>{/if}
    {#if data.user}
      <button class="btn btn-primary btn-lg btn-block" disabled={joining} on:click={join}>{joining ? 'Joining…' : 'Join as a player'}</button>
      <p class="small muted">You join as {data.user.name}. The others in the campaign can see that name.</p>
    {:else}
      <a class="btn btn-primary btn-lg btn-block" href={`/signup?next=${next}`}>Create an account</a>
      <a class="btn btn-outline btn-lg btn-block" href={`/login?next=${next}`}>I already have an account</a>
    {/if}
  </div>
</main>

<style>
  .auth { display: grid; place-items: start center; padding: var(--sp-8) var(--sp-4); }
  .auth-card { display: flex; flex-direction: column; gap: var(--sp-5); width: min(var(--w-auth), 100%); padding: var(--sp-6) var(--sp-5); }
  .auth-head { display: flex; flex-direction: column; gap: var(--sp-2); }
  .auth-head h1 { font-size: var(--fs-lg); overflow-wrap: anywhere; }
  @media (max-width: 610px) { .auth { padding: var(--sp-6) var(--sp-4); } }
</style>
