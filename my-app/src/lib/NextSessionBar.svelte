<script lang="ts">
  import { api } from '$lib/api';
  import Modal from '$lib/Modal.svelte';
  import { now, refreshNextSessions } from '$lib/nextSessions';
  import { timeLeft, sessionLabel } from '$lib/countdown';
  import { clock, dayKey } from '$lib/calendar';
  import Calendar from '$lib/Calendar.svelte';
  import TimeSelect from '$lib/TimeSelect.svelte';

  export let gameId: string;
  export let isDm = false;
  /** When the next session starts, or null */
  export let at: string | null = null;
  /** Ask the players for a date */
  export let onFindDate: () => void;

  let editing = false;
  let day = '';
  let time = '18:00';
  let busy = false;
  let error = '';

  function edit() {
    const next = at ? new Date(at) : new Date();
    if (!at) {
      next.setDate(next.getDate() + 7);
      next.setHours(18, 0, 0, 0);
    }
    day = dayKey(next);
    time = clock(next);
    error = '';
    editing = true;
  }

  async function save(method: 'PUT' | 'DELETE') {
    busy = true;
    error = '';
    try {
      const res = await api(`/api/games/${gameId}/next-session`, {
        method,
        ...(method === 'PUT' ? { body: JSON.stringify({ at: new Date(`${day}T${time}`).toISOString() }) } : {})
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        at = data.at;
        editing = false;
        refreshNextSessions(true);
      } else error = data.message || 'Could not save the date.';
    } catch {
      error = 'Could not reach the server.';
    }
    busy = false;
  }
</script>

<section class="bar" class:planned={at} aria-label="Next session">
  {#if at}
    <div class="when">
      <span class="eyebrow">Next session</span>
      <strong>{sessionLabel(at)}</strong>
    </div>
    <span class="timer" role="timer">{new Date(at).getTime() <= $now ? 'Happening now' : timeLeft(at, $now, true)}</span>
    {#if isDm}<button class="btn btn-ghost btn-sm" on:click={edit}>Change</button>{/if}
  {:else}
    <span class="muted">No session planned yet.</span>
    <div class="actions">
      {#if isDm}<button class="btn btn-ghost btn-sm" on:click={edit}>Set date</button>{/if}
      <button class="btn btn-outline btn-sm" on:click={onFindDate}>Ask who can when</button>
    </div>
  {/if}
</section>

{#if editing}
  <Modal title="Next session" size="sm" onClose={() => (editing = false)}>
    <form class="stack" on:submit|preventDefault={() => save('PUT')}>
      {#if error}<div class="alert alert-error" role="alert">{error}</div>{/if}
      <Calendar selected={[day]} min={dayKey(new Date())} onPick={(d) => (day = d)} />
      <div class="start"><span class="field-label">Starts at</span><TimeSelect bind:value={time} label="Start time" /></div>
      <p class="hint">Everyone in the campaign sees the countdown, in their own time zone.</p>
      <div class="row-end">
        {#if at}<button type="button" class="btn btn-danger remove" disabled={busy} on:click={() => save('DELETE')}>Remove date</button>{/if}
        <button type="button" class="btn btn-ghost" on:click={() => (editing = false)}>Cancel</button>
        <button class="btn btn-primary" disabled={busy}>Save</button>
      </div>
    </form>
  </Modal>
{/if}

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-5);
    min-height: 55px;
    margin-bottom: var(--sp-4);
    padding: var(--sp-2) var(--sp-4);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  .bar.planned { border-color: var(--primary-text); }
  .when { display: flex; flex-direction: column; }
  .timer { margin-left: auto; font-size: var(--fs-md); font-weight: 700; font-variant-numeric: tabular-nums; color: var(--primary-text); }
  .actions { display: flex; gap: var(--sp-2); margin-left: auto; }
  .start { display: flex; align-items: center; gap: var(--sp-3); }
  .remove { margin-right: auto; }
</style>
