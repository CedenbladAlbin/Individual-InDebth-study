<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';
  import Avatar from '$lib/Avatar.svelte';

  export let gameId: string;
  /** The DM also manages the invite link and can remove players */
  export let isDm = false;

  type Player = { userId: string; name: string; avatar: string | null };
  let people: { me: string; dm: string; dmId: string; dmAvatar: string | null; players: Player[]; inviteCode?: string | null; invitations?: { _id: string; email: string }[] } | null = null;
  let email = '';
  let error = '';
  let info = '';
  let busy = false;

  $: myAvatar = people && (people.me === people.dmId ? people.dmAvatar : people.players.find((p) => p.userId === people?.me)?.avatar);
  $: link = people?.inviteCode ? `${location.origin}/join/${people.inviteCode}` : '';

  /** Call the API; returns the answer, or null after showing what went wrong */
  async function call(path: string, method: string, body?: object): Promise<any | null> {
    busy = true;
    error = info = '';
    try {
      const res = await api(`/api/games/${gameId}/${path}`, { method, body: body && JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;
      error = data.message || 'Something went wrong.';
    } catch {
      error = 'Could not reach the server.';
    } finally {
      busy = false;
    }
    return null;
  }

  onMount(async () => {
    people = await call('members', 'GET');
  });

  async function invite() {
    const data = await call('invitations', 'POST', { email });
    if (!data || !people) return;
    email = '';
    people = { ...people, invitations: [...(people.invitations ?? []).filter((i) => i._id !== data._id), { _id: data._id, email: data.email }] };
    info = data.emailed
      ? `Invitation sent to ${data.email}.`
      : `${data.email} is invited and will see it under My games. No email was sent, so tell them yourself.`;
  }

  async function cancelInvitation(i: { _id: string; email: string }) {
    const done = await call(`invitations/${i._id}`, 'DELETE');
    if (done && people) people = { ...people, invitations: people.invitations?.filter((x) => x._id !== i._id) };
  }

  async function setInvite(method: 'POST' | 'DELETE') {
    if (method === 'POST' && link && !confirm('Create a new link? The old one stops working.')) return;
    const data = await call('invite', method);
    if (data && people) people = { ...people, inviteCode: data.inviteCode };
  }

  async function copy() {
    error = info = '';
    try {
      await navigator.clipboard.writeText(link);
      info = 'Link copied.';
    } catch {
      error = 'Could not copy. Select the link and copy it yourself.';
    }
  }

  async function removePlayer(p: Player) {
    if (!confirm(`Remove ${p.name} from the campaign? Their messages stay.`)) return;
    const data = await call(`members/${p.userId}`, 'DELETE');
    if (!data || !people) return;
    if (data.inviteCode) info = 'Removed. The invite link was replaced, so the old one no longer works.';
    people = { ...people, inviteCode: data.inviteCode, players: people.players.filter((x) => x.userId !== p.userId) };
  }

  async function leave() {
    if (!confirm('Leave this campaign? You need an invite link to come back.')) return;
    if (await call('members/me', 'DELETE')) await goto('/my-games');
  }
</script>

<div class="stack-lg">
  {#if error}<div class="alert alert-error" role="alert">{error}</div>{/if}
  {#if info}<div class="alert alert-success" role="status">{info}</div>{/if}

  {#if people}
    {#if isDm}
      <section class="card stack">
        <h2 class="card-title">Invite players</h2>
        <p class="small muted">Players see the chat and what you choose to show them, never your notes.</p>
        <form class="stack" on:submit|preventDefault={invite}>
          <label class="field">
            <span class="field-label">Player's email</span>
            <input class="input" type="email" maxlength="254" autocomplete="off" placeholder="player@example.com" bind:value={email} required />
          </label>
          <button class="btn btn-primary" disabled={busy || !email.trim()}>Invite player</button>
        </form>
        <h3 class="field-label or">Or share a link</h3>
        {#if link}
          <p class="small muted">Anyone with this link can join.</p>
          <input class="input" readonly value={link} aria-label="Invite link" on:focus={(e) => e.currentTarget.select()} />
          <div class="row">
            <button class="btn btn-outline btn-sm" on:click={copy}>Copy link</button>
            <button class="btn btn-ghost btn-sm" disabled={busy} on:click={() => setInvite('POST')}>New link</button>
            <button class="btn btn-ghost btn-sm" disabled={busy} on:click={() => setInvite('DELETE')}>Turn off</button>
          </div>
        {:else}
          <div class="row"><button class="btn btn-outline btn-sm" disabled={busy} on:click={() => setInvite('POST')}>Create invite link</button></div>
        {/if}
      </section>
    {/if}

    <section class="card">
      <h2 class="card-title">At the table</h2>
      <ul>
        <li><Avatar name={people.dm} seed={people.dmId} avatar={people.dmAvatar} /><span class="name">{people.dm}</span><span class="badge badge-primary">DM</span></li>
        {#each people.players as p (p.userId)}
          <li>
            <Avatar name={p.name} seed={p.userId} avatar={p.avatar} />
            <span class="name">{p.name}</span>
            {#if isDm}
              <button class="btn btn-danger btn-sm" disabled={busy} aria-label={`Remove ${p.name}`} on:click={() => removePlayer(p)}>Remove</button>
            {/if}
          </li>
        {/each}
        {#each people.invitations ?? [] as i (i._id)}
          <li>
            <span class="name muted">{i.email}</span>
            <span class="row">
              <span class="badge">Invited</span>
              <button class="btn btn-ghost btn-sm" disabled={busy} aria-label={`Cancel the invitation to ${i.email}`} on:click={() => cancelInvitation(i)}>Cancel</button>
            </span>
          </li>
        {/each}
      </ul>
      {#if people.players.length === 0}<p class="small muted">No players have joined yet.</p>{/if}
      <p class="small picture"><a href="/account">{myAvatar ? 'Change your profile picture' : 'Add a profile picture'}</a></p>
      {#if !isDm}<button class="btn btn-danger btn-sm leave" disabled={busy} on:click={leave}>Leave campaign</button>{/if}
    </section>
  {/if}
</div>

<style>
  .card-title { margin-bottom: 0; }
  .or { padding-top: var(--sp-4); border-top: 1px solid var(--border); }
  li .row { flex: none; flex-wrap: nowrap; }
  ul { display: grid; gap: var(--sp-2); margin: var(--sp-3) 0 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: var(--sp-3); min-height: var(--control-h); }
  .picture { margin-top: var(--sp-3); }
  .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .leave { margin-top: var(--sp-4); }
</style>
