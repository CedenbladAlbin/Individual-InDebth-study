<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '$lib/api';
  import Modal from '$lib/Modal.svelte';
  import { coverUrl, prepareCover } from '$lib/cover';

  export let game: any;
  export let onClose: () => void;
  export let onSaved: (game: any) => void;
  /** The cover is saved right away, without closing the settings */
  export let onCover: (cover: string | null) => void;

  let name = game.name ?? '';
  let description = game.description ?? '';
  let confirmName = '';
  let saving = false;
  let deleting = false;
  let error = '';

  let fileInput: HTMLInputElement;
  let savingCover = false;

  /** Save a new cover, or remove it when no file is given */
  async function saveCover(file?: File) {
    savingCover = true;
    error = '';
    try {
      const res = await api(`/api/games/${game._id}/cover`, file ? { method: 'PUT', body: await prepareCover(file) } : { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) onCover(data.cover);
      else error = data.message || 'Could not save the picture.';
    } catch (e) {
      // fetch() throws a TypeError when the server can't be reached
      error = e instanceof Error && !(e instanceof TypeError) ? e.message : 'Could not reach the server.';
    } finally {
      savingCover = false;
    }
  }

  function chooseCover() {
    const file = fileInput.files?.[0];
    // So the same file can be chosen again
    fileInput.value = '';
    if (file) saveCover(file);
  }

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

    <section class="part stack">
      <h3 class="eyebrow">Cover picture</h3>
      <p class="small muted">The background of the campaign's card on My games, for you and your players.</p>
      {#if game.cover}<img class="cover" src={coverUrl(game._id, game.cover)} alt="Current cover" />{/if}
      <div class="row">
        <button class="btn btn-outline btn-sm" disabled={savingCover} on:click={() => fileInput.click()}>
          {savingCover ? 'Saving…' : game.cover ? 'Change picture' : 'Choose picture'}
        </button>
        {#if game.cover}<button class="btn btn-ghost btn-sm" disabled={savingCover} on:click={() => saveCover()}>Remove picture</button>{/if}
      </div>
      <input bind:this={fileInput} type="file" accept="image/*" hidden aria-label="Cover picture" on:change={chooseCover} />
    </section>

    <section class="part stack">
      <h3 class="eyebrow">Delete campaign</h3>
      <p class="small muted">
        Deletes the campaign with all its scenes, NPCs, players, items, sessions, maps, notes and the player chat. This cannot be undone.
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
  .part {
    padding-top: var(--sp-4);
    border-top: 1px solid var(--border);
  }
  .cover { display: block; width: min(100%, 377px); aspect-ratio: 1.618 / 1; object-fit: cover; border-radius: var(--r-lg); background: var(--surface-3); }
</style>
