<script lang="ts">
  import { LOCALE, WEEKDAYS, dayKey, dayLabel, monthWeeks, shiftMonth } from '$lib/calendar';

  /** Chosen days, as YYYY-MM-DD */
  export let selected: string[] = [];
  /** Days before this can't be chosen */
  export let min = '';
  export let onPick: (day: string) => void;

  const today = dayKey(new Date());
  let month = (selected[0] || today).slice(0, 7);
  $: title = new Date(`${month}-01T00:00:00Z`).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' });
</script>

<div class="calendar">
  <div class="head">
    <button type="button" class="btn btn-ghost btn-icon" aria-label="Previous month" disabled={!!min && month <= min.slice(0, 7)} on:click={() => (month = shiftMonth(month, -1))}>‹</button>
    <strong aria-live="polite">{title}</strong>
    <button type="button" class="btn btn-ghost btn-icon" aria-label="Next month" on:click={() => (month = shiftMonth(month, 1))}>›</button>
  </div>
  <div class="grid">
    {#each WEEKDAYS as name}<span class="weekday">{name}</span>{/each}
    {#each monthWeeks(month).flat() as day (day)}
      <button
        type="button"
        class="day"
        class:other={day.slice(0, 7) !== month}
        class:today={day === today}
        aria-label={dayLabel(day)}
        aria-pressed={selected.includes(day)}
        disabled={!!min && day < min}
        on:click={() => onPick(day)}
      >{Number(day.slice(8))}</button>
    {/each}
  </div>
</div>

<style>
  .calendar { width: 100%; max-width: 377px; padding: var(--sp-3); background: var(--surface-2); border: 1px solid var(--border); border-radius: var(--r-md); }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: var(--sp-2); }
  .head .btn { font-size: var(--fs-md); }
  .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; }
  .weekday { padding: var(--sp-1) 0; color: var(--text-faint); font-size: var(--fs-xs); font-weight: 600; text-align: center; }
  .day { min-height: 36px; padding: 0; border: 1px solid transparent; border-radius: var(--r-md); background: none; font-variant-numeric: tabular-nums; cursor: pointer; }
  .day:hover:not(:disabled) { background: var(--surface-3); }
  .day:disabled { color: var(--text-faint); opacity: 0.45; cursor: default; }
  .day.other { color: var(--text-faint); }
  .day.today { border-color: var(--border-strong); }
  .day[aria-pressed='true'] { background: var(--primary); color: #fff; font-weight: 700; opacity: 1; }
</style>
