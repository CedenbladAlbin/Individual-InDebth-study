<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';
  import Modal from '$lib/Modal.svelte';

  export let game: any;
  export let onClose: () => void;
  export let onSaved: (game: any) => void;

  let name = game.name ?? '';
  let description = game.description ?? '';
  let confirmName = '';
  let saving = false;
  let deleting = false;
  let error = '';

  async function save() {
    saving = true;
    error = '';
    const res = await api(`/api/games/${game._id}`, { method: 'PATCH', body: JSON.stringify({ name, description }) });
    const data = await res.json().catch(() => ({}));
    saving = false;
    if (!res.ok) {
      error = data.message || data.error || 'Could not save.';
      return;
    }
    onSaved(data);
  }

  async function remove() {
    deleting = true;
    error = '';
    const res = await api(`/api/games/${game._id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      error = data.message || data.error || 'Could not delete the game.';
      deleting = false;
      return;
    }
    await goto('/my-games');
  }
</script>

<Modal title="Campaign settings" {onClose}>
  <div class="stack-lg">
    {#if error}<div class="alert alert-error" role="alert">{error}</div>{/if}
    <form class="stack" on:submit|preventDefault={save}>
      <label class="field">
        <span class="field-label">Name</span>
        <input class="input" bind:value={name} maxlength="200" required />
      </label>
      <label class="field">
        <span class="field-label">Description</span>
        <textarea class="input" rows="3" bind:value={description} maxlength="5000"></textarea>
      </label>
      <div class="row">
        <span class="spacer"></span>
        <button class="btn btn-primary" type="submit" disabled={saving || !name.trim()}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>

    <section class="danger stack">
      <h3 class="eyebrow">Delete campaign</h3>
      <p class="small muted">
        Deletes the campaign with all its scenes, NPCs, players, items, sessions, maps and notes. This cannot be undone.
        Type <strong>{game.name}</strong> to confirm.
      </p>
      <input class="input" bind:value={confirmName} placeholder={game.name} aria-label="Type the campaign name to confirm" />
      <div class="row">
        <span class="spacer"></span>
        <button class="btn btn-danger" disabled={deleting || confirmName.trim() !== String(game.name).trim()} on:click={remove}>
          {deleting ? 'Deleting…' : 'Delete campaign'}
        </button>
      </div>
    </section>
  </div>
</Modal>

<style>
  .danger {
    padding-top: var(--sp-4);
    border-top: 1px solid var(--border);
  }
</style>
