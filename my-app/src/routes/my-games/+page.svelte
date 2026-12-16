<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';
  import { nextSessions, now } from '$lib/nextSessions';
  import { coverUrl } from '$lib/cover';
  import { LOCALE } from '$lib/calendar';
  import { timeLeft, sessionLabel } from '$lib/countdown';

  let games: any[] = [];
  /** Campaigns the user plays in, run by someone else */
  let playing: { _id: string; name: string; dm: string; cover: string | null }[] = [];
  let unread: Record<string, number> = {};
  let invitations: { _id: string; name: string; dm: string }[] = [];
  /** When the next session starts, per campaign */
  $: planned = Object.fromEntries($nextSessions.map((s) => [s.gameId, s.at]));
  let answering = false;
  let inviteError = '';

  async function answer(id: string, accept: boolean) {
    answering = true;
    inviteError = '';
    try {
      const res = await api(`/api/invitations/${id}`, { method: accept ? 'POST' : 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && accept) await goto(`/play/${data.gameId}`);
      else if (res.ok) invitations = invitations.filter((i) => i._id !== id);
      else inviteError = data.message || 'Could not answer the invitation.';
    } catch {
      inviteError = 'Could not reach the server. Try again.';
    }
    answering = false;
  }
  let loading = true;
  let error = '';

  onMount(async () => {
    try {
      const [res, playRes] = await Promise.all([api('/api/games'), api('/api/playing')]);
      if (res.ok && playRes.ok) {
        games = await res.json();
        ({ games: playing, unread, invitations } = await playRes.json());
      } else error = 'Failed to load your games.';
    } catch {
      error = 'Failed to load your games.';
    }
    loading = false;
  });

  const unreadLabel = (n: number) => `${n > 99 ? '99+' : n} new ${n === 1 ? 'message' : 'messages'}`;

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString(LOCALE, { year: 'numeric', month: 'short', day: 'numeric' });
</script>

<svelte:head>
  <title>My games · DnD Session Manager</title>
</svelte:head>

<main class="page">
  <header class="page-header">
    <div>
      <h1>My games</h1>
      {#if !loading && !error}
        <p class="muted">{games.length + playing.length} {games.length + playing.length === 1 ? 'campaign' : 'campaigns'}</p>
      {/if}
    </div>
    {#if games.length + playing.length > 0}
        <a href="/games" class="btn btn-primary">+ New game</a>
    {/if}
  </header>

  {#if loading}
    <p class="muted">Loading…</p>
  {:else if error}
    <div class="alert alert-error" role="alert">{error}</div>
  {:else}
    {#if inviteError}<div class="alert alert-error invite" role="alert">{inviteError}</div>{/if}
    {#each invitations as i (i._id)}
      <section class="card invite" aria-label={`Invitation to ${i.name}`}>
        <div>
          <span class="eyebrow">Invitation</span>
          <h2>{i.name}</h2>
          <p class="muted">{i.dm} wants you to join as a player.</p>
        </div>
        <div class="row">
          <button class="btn btn-ghost" disabled={answering} on:click={() => answer(i._id, false)}>Decline</button>
          <button class="btn btn-primary" disabled={answering} on:click={() => answer(i._id, true)}>Accept</button>
        </div>
      </section>
    {/each}
    {#if games.length + playing.length + invitations.length === 0}
      <div class="empty-state">
        <h3>No campaigns yet</h3>
        <p>Create your first game to start adding scenes, NPCs, players and sessions. Playing in someone else's campaign? Ask your DM to invite the email address you signed up with.</p>
        <a href="/games" class="btn btn-primary">+ Create your first game</a>
      </div>
    {/if}
    {#if games.length > 0}
      {#if playing.length > 0}<h2 class="section-title">You run</h2>{/if}
      <ul class="game-grid">
        {#each games as game (game._id)}
          <li>
            <a class="game-card" class:has-cover={game.cover} href={`/game/${game._id}`}>
              {#if game.cover}<img class="cover" src={coverUrl(game._id, game.cover)} alt="" on:error={() => { game.cover = null; }} />{/if}
              <h2>{game.name}</h2>
              {#if game.description}
                <p class="desc muted">{game.description}</p>
              {/if}
              <span class="meta faint">
                Created {formatDate(game.createdAt)}
                {#if planned[game._id]}<span class="badge" title={sessionLabel(planned[game._id])}>Session: {timeLeft(planned[game._id], $now)}</span>{/if}
                {#if unread[game._id]}<span class="badge badge-primary">{unreadLabel(unread[game._id])}</span>{/if}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
    {#if playing.length > 0}
      <h2 class="section-title">You play in</h2>
      <ul class="game-grid">
        {#each playing as game (game._id)}
          <li>
            <a class="game-card" class:has-cover={game.cover} href={`/play/${game._id}`}>
              {#if game.cover}<img class="cover" src={coverUrl(game._id, game.cover)} alt="" on:error={() => { game.cover = null; }} />{/if}
              <h2>{game.name}</h2>
              <p class="desc muted">DM: {game.dm}</p>
              <span class="meta faint">
                Player
                {#if planned[game._id]}<span class="badge" title={sessionLabel(planned[game._id])}>Session: {timeLeft(planned[game._id], $now)}</span>{/if}
                {#if unread[game._id]}<span class="badge badge-primary">{unreadLabel(unread[game._id])}</span>{/if}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</main>

<style>
  .invite { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-4); margin-bottom: var(--sp-5); }
  section.invite { border-color: var(--primary-text); }
  .invite h2 { font-size: var(--fs-md); overflow-wrap: anywhere; }
  .game-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 288px), 1fr));
    gap: var(--sp-5);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* Each card is a golden rectangle */
  .game-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    height: 100%;
    aspect-ratio: 1.618 / 1;
    padding: var(--sp-5);
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    color: var(--text);
    text-decoration: none;
    transition: border-color 0.15s, transform 0.15s, background-color 0.15s;
  }
  .game-card::before {
    content: '';
    position: absolute;
    inset: 0 0 auto 0;
    height: 3px;
    background: linear-gradient(90deg, var(--primary), var(--primary-text));
    opacity: 0;
    transition: opacity 0.15s;
  }
  .game-card:hover {
    border-color: var(--border-strong);
    background: var(--surface-2);
    transform: translateY(-2px);
  }
  .game-card:hover::before { opacity: 1; }
  .game-card h2 { font-size: var(--fs-md); }
  /* With a cover the text moves to the bottom, where the picture is darkened so it can be read */
  .cover { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 0.3s; }
  .game-card:hover .cover { transform: scale(1.03); }
  .has-cover::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(rgba(18, 20, 25, 0.2), rgba(18, 20, 25, 0.65) 45%, rgba(18, 20, 25, 0.93));
  }
  .has-cover > :not(.cover) { z-index: 1; color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8); }
  .has-cover::before { z-index: 1; }
  .has-cover h2 { margin-top: auto; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .has-cover .desc { -webkit-line-clamp: 1; line-clamp: 1; }
  .has-cover .meta { margin-top: 0; }
  .has-cover .badge { background: rgba(18, 20, 25, 0.8); }
  .has-cover .badge-primary { background: var(--primary); color: #fff; text-shadow: none; }
  .desc {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .meta { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--sp-2); margin-top: auto; font-size: var(--fs-xs); }
  .section-title { margin-bottom: var(--sp-4); font-size: var(--fs-md); }
  :global(.game-grid) + .section-title { margin-top: var(--sp-6); }
</style>
