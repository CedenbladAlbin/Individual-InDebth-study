<script lang="ts">
  import { api } from '$lib/api';

  export let gameId: string;
  export let type: string;
  export let entity: any;
  export let onSaved: () => void;

  let shared = type === 'player' ? entity.shared !== false : entity.shared === true;
  let text: string = entity.playerText ?? '';
  let saved = text;
  let state: '' | 'saving' | 'saved' | 'error' = '';

  async function save() {
    state = 'saving';
    const body = { type, ids: [entity._id], shared, text };
    try {
      const res = await api(`/api/games/${gameId}/refs`, { method: 'PATCH', body: JSON.stringify(body) });
      if (!res.ok) throw new Error();
      saved = body.text;
      state = 'saved';
      onSaved();
    } catch {
      state = 'error';
    }
  }
</script>

<section class="stack">
  <h3 class="eyebrow">What the players know</h3>
  <label class="toggle">
    <input type="checkbox" bind:checked={shared} on:change={save} />
    <span>Players know about this and can mention it in the chat</span>
  </label>
  {#if shared}
    <textarea class="input" rows="2" maxlength="2000" aria-label="What the players know" placeholder="Written for the players, e.g. what they saw or were told…" bind:value={text}></textarea>
  {/if}
  <div class="foot">
    <span class="hint" aria-live="polite">
      {#if state === 'error'}Could not save. Try again.
      {:else if shared}Players see the name and this text{type === 'player' ? ', plus class and level' : ''}. Never your description or notes.
      {:else}Hidden from the players.{/if}
    </span>
    {#if shared && text.trim() !== saved.trim()}<button class="btn btn-outline btn-sm" disabled={state === 'saving'} on:click={save}>Save</button>
    {:else if state === 'saved'}<span class="faint small">Saved</span>{/if}
  </div>
</section>

<style>
  .toggle { display: flex; align-items: center; gap: var(--sp-3); cursor: pointer; }
  .toggle input { width: 16px; height: 16px; flex: none; accent-color: var(--primary); }
  .foot { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); }
</style>
