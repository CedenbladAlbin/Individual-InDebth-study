<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import { api } from '$lib/api';
  import Avatar from '$lib/Avatar.svelte';
  import { prepareAvatar } from '$lib/avatar';

  let profile: { id: string; avatar: string | null; email: string; name: string; createdAt: string | null; games: number } | null = null;
  let loadError = '';

  let name = '';
  let nameMsg = '';
  let nameErr = '';
  let savingName = false;

  let fileInput: HTMLInputElement;
  let pictureErr = '';
  let savingPicture = false;

  let currentPassword = '';
  let newPassword = '';
  let repeatPassword = '';
  let pwMsg = '';
  let pwErr = '';
  let savingPw = false;

  let deletePassword = '';
  let deleteConfirm = '';
  let deleteErr = '';
  let deleting = false;

  onMount(async () => {
    const res = await api('/api/account');
    if (!res.ok) {
      loadError = 'Could not load your account.';
      return;
    }
    profile = await res.json();
    name = profile?.name ?? '';
  });

  const message = async (res: Response, fallback: string) => {
    const data = await res.json().catch(() => ({}));
    return data.message || data.error || fallback;
  };

  async function saveName() {
    savingName = true;
    nameMsg = nameErr = '';
    const res = await api('/api/account', { method: 'PATCH', body: JSON.stringify({ name }) });
    savingName = false;
    if (!res.ok) {
      nameErr = await message(res, 'Could not save.');
      return;
    }
    nameMsg = 'Saved.';
    if (profile) profile.name = name.trim();
    await invalidateAll();
  }

  /** Save a new picture, or remove it when no file is given */
  async function savePicture(file?: File) {
    savingPicture = true;
    pictureErr = '';
    try {
      const res = await api('/api/account/avatar', file ? { method: 'PUT', body: await prepareAvatar(file) } : { method: 'DELETE' });
      if (!res.ok) pictureErr = await message(res, 'Could not save the picture.');
      else if (profile) profile.avatar = (await res.json()).avatar;
    } catch (e) {
      // fetch() throws a TypeError when the server can't be reached
      pictureErr = e instanceof Error && !(e instanceof TypeError) ? e.message : 'Could not reach the server.';
    } finally {
      savingPicture = false;
    }
  }

  function choosePicture() {
    const file = fileInput.files?.[0];
    // So the same file can be chosen again
    fileInput.value = '';
    if (file) savePicture(file);
  }

  async function changePassword() {
    pwMsg = pwErr = '';
    if (newPassword !== repeatPassword) {
      pwErr = 'The new passwords do not match.';
      return;
    }
    savingPw = true;
    const res = await api('/api/account/password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
    savingPw = false;
    if (!res.ok) {
      pwErr = await message(res, 'Could not change the password.');
      return;
    }
    currentPassword = newPassword = repeatPassword = '';
    pwMsg = 'Password changed.';
  }

  async function deleteAccount() {
    deleting = true;
    deleteErr = '';
    const res = await api('/api/account', { method: 'DELETE', body: JSON.stringify({ password: deletePassword }) });
    if (!res.ok) {
      deleteErr = await message(res, 'Could not delete the account.');
      deleting = false;
      return;
    }
    window.location.href = '/?deleted=1';
  }
</script>

<svelte:head>
  <title>Account · DnD Session Manager</title>
</svelte:head>

<main class="page page-narrow stack-lg">
  <header class="page-header">
    <div>
      <h1>Your account</h1>
      {#if profile}<p class="muted lead">{profile.email} · {profile.games} {profile.games === 1 ? 'campaign' : 'campaigns'}</p>{/if}
    </div>
  </header>

  {#if loadError}
    <div class="alert alert-error" role="alert">{loadError}</div>
  {:else if !profile}
    <p class="muted">Loading…</p>
  {:else}
    <section class="card stack">
      <h2 class="eyebrow">Profile</h2>
      {#if pictureErr}<div class="alert alert-error" role="alert">{pictureErr}</div>{/if}
      <div class="picture">
        <Avatar name={profile.name} seed={profile.id} avatar={profile.avatar} size={89} />
        <div class="stack">
          <p class="small muted">Your picture is shown in the chat, to the people you play with.</p>
          <div class="row">
            <button class="btn btn-outline btn-sm" disabled={savingPicture} on:click={() => fileInput.click()}>
              {savingPicture ? 'Saving…' : profile.avatar ? 'Change picture' : 'Choose picture'}
            </button>
            {#if profile.avatar}<button class="btn btn-ghost btn-sm" disabled={savingPicture} on:click={() => savePicture()}>Remove picture</button>{/if}
          </div>
          <input bind:this={fileInput} type="file" accept="image/*" hidden aria-label="Profile picture" on:change={choosePicture} />
        </div>
      </div>
      {#if nameMsg}<div class="alert alert-success" role="status">{nameMsg}</div>{/if}
      {#if nameErr}<div class="alert alert-error" role="alert">{nameErr}</div>{/if}
      <form class="stack" on:submit|preventDefault={saveName}>
        <label class="field">
          <span class="field-label">Display name</span>
          <input class="input" bind:value={name} maxlength="100" autocomplete="name" required />
        </label>
        <div class="row"><span class="spacer"></span><button class="btn btn-primary" disabled={savingName || !name.trim()}>Save name</button></div>
      </form>
    </section>

    <section class="card stack">
      <h2 class="eyebrow">Password</h2>
      {#if pwMsg}<div class="alert alert-success" role="status">{pwMsg}</div>{/if}
      {#if pwErr}<div class="alert alert-error" role="alert">{pwErr}</div>{/if}
      <form class="stack" on:submit|preventDefault={changePassword}>
        <input type="email" autocomplete="username" value={profile.email} hidden readonly />
        <label class="field">
          <span class="field-label">Current password</span>
          <input class="input" type="password" autocomplete="current-password" bind:value={currentPassword} required />
        </label>
        <div class="form-grid">
          <label class="field">
            <span class="field-label">New password <span class="faint">(8–72 characters)</span></span>
            <input class="input" type="password" autocomplete="new-password" minlength="8" maxlength="72" bind:value={newPassword} required />
          </label>
          <label class="field">
            <span class="field-label">Repeat new password</span>
            <input class="input" type="password" autocomplete="new-password" bind:value={repeatPassword} required />
          </label>
        </div>
        <div class="row"><span class="spacer"></span><button class="btn btn-primary" disabled={savingPw}>Change password</button></div>
      </form>
    </section>

    <section class="card stack">
      <h2 class="eyebrow">Your data</h2>
      <p class="small muted">Download everything you have stored (campaigns, sessions, NPCs, players, items, scenes, maps, notes and your chat messages) as a JSON file.</p>
      <div class="row"><a class="btn btn-outline" href="/api/account/export" download>⤓ Download my data</a></div>
    </section>

    <section class="card stack danger">
      <h2 class="eyebrow">Delete account</h2>
      <p class="small muted">
        Permanently deletes your account, all your campaigns and your chat messages in other campaigns. This cannot be undone. Download your data first if you want to keep it.
      </p>
      {#if deleteErr}<div class="alert alert-error" role="alert">{deleteErr}</div>{/if}
      <form class="stack" on:submit|preventDefault={deleteAccount}>
        <div class="form-grid">
          <label class="field">
            <span class="field-label">Password</span>
            <input class="input" type="password" autocomplete="current-password" bind:value={deletePassword} required />
          </label>
          <label class="field">
            <span class="field-label">Type DELETE to confirm</span>
            <input class="input" bind:value={deleteConfirm} placeholder="DELETE" />
          </label>
        </div>
        <div class="row">
          <span class="spacer"></span>
          <button class="btn btn-danger" disabled={deleting || deleteConfirm !== 'DELETE' || !deletePassword}>
            {deleting ? 'Deleting…' : 'Delete my account'}
          </button>
        </div>
      </form>
    </section>
  {/if}
</main>

<style>
  .picture { display: flex; align-items: center; gap: var(--sp-5); }
  .danger { border-color: rgba(240, 96, 93, 0.35); }
</style>
