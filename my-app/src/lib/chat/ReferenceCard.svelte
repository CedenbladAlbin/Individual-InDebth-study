<script lang="ts">
  import { api } from '$lib/api';
  import Modal from '$lib/Modal.svelte';
  import type { Ref } from './shared';

  export let gameId: string;
  export let ref: Ref;
  export let isDm = false;
  export let onClose: () => void;

  const ONE = { npc: 'NPC', player: 'Player', item: 'Item', scene: 'Scene' };
  type Card = Ref & { shared: boolean; text: string; facts: string; holder: Ref | null; carries: Ref[] };
  let card: Card | null = null;
  let error = '';

  $: load(ref);
  async function load(r: Ref) {
    card = null;
    error = '';
    try {
      const res = await api(`/api/games/${gameId}/refs/${r.type}/${r.id}`);
      if (r !== ref) return;
      if (res.ok) card = await res.json();
      else error = isDm ? 'This has been deleted from the campaign.' : 'Your DM no longer shares this.';
    } catch {
      error = 'Could not reach the server.';
    }
  }
</script>

<Modal title={card?.name ?? ref.name} size="sm" {onClose}>
  <span slot="eyebrow" class="eyebrow type" data-type={ref.type}><span class="dot"></span>{ONE[ref.type]}</span>
  <div class="stack">
    {#if error}
      <p class="muted">{error}</p>
    {:else if !card}
      <p class="muted">Loading…</p>
    {:else}
      {#if !card.shared}<div class="alert alert-info">Hidden: players can't open this.</div>{/if}
      {#if card.facts}<p><strong>{card.facts}</strong></p>{/if}
      <p class="text" class:muted={!card.text}>{card.text || (isDm ? "You haven't written anything for the players about this." : 'Nothing more is known yet.')}</p>
      {#if card.holder || card.carries.length}
        <div class="links">
          <span class="faint small">{card.holder ? 'Held by' : 'Carries'}</span>
          {#each card.holder ? [card.holder] : card.carries as l (l.id)}
            <span class="chip" data-type={l.type}><span class="dot"></span><button class="chip-label chip-link" on:click={() => (ref = l)}>{l.name}</button></span>
          {/each}
        </div>
      {/if}
      {#if isDm}
        <p class="hint">This is all the players see. <a href={`/game/${gameId}?open=${card.type}:${card.id}`}>Open in the campaign</a> to change it.</p>
      {/if}
    {/if}
  </div>
</Modal>

<style>
  .type { display: inline-flex; align-items: center; gap: var(--sp-2); }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; }
  .links { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); }
</style>
