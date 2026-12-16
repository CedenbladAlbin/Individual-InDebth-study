<script lang="ts">
  import Calendar from '$lib/Calendar.svelte';
  import { dayLabel } from '$lib/calendar';

  /** YYYY-MM-DD, or '' for no date */
  export let value = '';
  export let label: string;
  export let onChange: () => void = () => {};

  let open = false;
  function set(day: string) {
    value = day;
    open = false;
    onChange();
  }
</script>

<div class="field">
  <span class="field-label">{label}</span>
  <button type="button" class="input" aria-label={`${label}: ${value ? dayLabel(value) : 'no date'}`} aria-expanded={open} on:click={() => (open = !open)}>
    <span class:faint={!value}>{value ? dayLabel(value) : 'Choose a date'}</span>
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="4" width="15" height="13" rx="2" /><path d="M2.5 8h15M6.5 2.5v3M13.5 2.5v3" /></svg>
  </button>
  {#if open}
    <Calendar selected={value ? [value] : []} onPick={set} />
    {#if value}<button type="button" class="btn btn-ghost btn-sm clear" on:click={() => set('')}>Clear date</button>{/if}
  {/if}
</div>

<style>
  button.input { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); text-align: left; cursor: pointer; }
  .clear { align-self: flex-start; }
</style>
