<script lang="ts">
  import Modal from '$lib/Modal.svelte';
  import Calendar from '$lib/Calendar.svelte';
  import TimeSelect from '$lib/TimeSelect.svelte';
  import { dayKey, dayLabel } from '$lib/calendar';

  export let onCreate: (text: string, dates: string[]) => Promise<string>;
  export let onClose: () => void;

  const MAX = 10;
  let text = 'When can you play?';
  let dates: { day: string; time: string }[] = [];
  let busy = false;
  let error = '';

  /** Choosing a day again removes it */
  function toggle(day: string) {
    error = '';
    if (dates.some((d) => d.day === day)) dates = dates.filter((d) => d.day !== day);
    else if (dates.length >= MAX) error = `A poll can have at most ${MAX} dates.`;
    // New days start at the same time as the last one chosen
    else dates = [...dates, { day, time: dates[dates.length - 1]?.time ?? '18:00' }];
  }
  $: sorted = [...dates].sort((a, b) => (a.day < b.day ? -1 : 1));

  async function create() {
    busy = true;
    error = await onCreate(text, sorted.map((d) => new Date(`${d.day}T${d.time}`).toISOString()));
    busy = false;
  }
</script>

<Modal title="Who can play when?" size="sm" {onClose}>
  <form class="stack" on:submit|preventDefault={create}>
    {#if error}<div class="alert alert-error" role="alert">{error}</div>{/if}
    <label class="field">
      <span class="field-label">Question</span>
      <input class="input" maxlength="200" bind:value={text} />
    </label>
    <div class="field">
      <span class="field-label">Choose the days to ask about</span>
      <Calendar selected={dates.map((d) => d.day)} min={dayKey(new Date())} onPick={toggle} />
    </div>
    {#if sorted.length}
      <ul>
        {#each sorted as d (d.day)}
          <li>
            <span class="day">{dayLabel(d.day)}</span>
            <TimeSelect label={`Time on ${dayLabel(d.day)}`} value={d.time} onChange={(time) => (dates = dates.map((x) => (x.day === d.day ? { ...x, time } : x)))} />
            <button type="button" class="btn btn-ghost btn-icon" aria-label={`Remove ${dayLabel(d.day)}`} on:click={() => toggle(d.day)}>×</button>
          </li>
        {/each}
      </ul>
    {/if}
    <p class="hint">{dates.length < 2 ? 'Choose at least two days.' : 'The poll is posted in Planning. The DM picks the final date, and the countdown starts.'}</p>
    <div class="row-end">
      <button type="button" class="btn btn-ghost" on:click={onClose}>Cancel</button>
      <button class="btn btn-primary" disabled={busy || dates.length < 2}>Post poll</button>
    </div>
  </form>
</Modal>

<style>
  ul { display: flex; flex-direction: column; gap: var(--sp-2); margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: var(--sp-2); }
  .day { flex: 1; min-width: 0; font-weight: 600; }
</style>
