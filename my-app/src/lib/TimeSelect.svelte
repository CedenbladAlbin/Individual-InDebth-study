<script lang="ts">
  /** HH:MM, 24-hour clock */
  export let value = '18:00';
  export let label = 'Time';
  export let onChange: (value: string) => void = () => {};

  function set(next: string) {
    value = next;
    onChange(next);
  }

  const two = (n: number) => String(n).padStart(2, '0');
  const HOURS = Array.from({ length: 24 }, (_, h) => two(h));
  $: [hour, minute] = value.split(':');
  // Every five minutes, plus whatever the time already was
  $: minutes = [...new Set([...Array.from({ length: 12 }, (_, i) => two(i * 5)), minute])].sort();
</script>

<span class="time" role="group" aria-label={label}>
  <select class="input" aria-label={`${label}, hour`} value={hour} on:change={(e) => set(`${e.currentTarget.value}:${minute}`)}>
    {#each HOURS as h}<option value={h}>{h}</option>{/each}
  </select>
  <span aria-hidden="true">:</span>
  <select class="input" aria-label={`${label}, minute`} value={minute} on:change={(e) => set(`${hour}:${e.currentTarget.value}`)}>
    {#each minutes as m}<option value={m}>{m}</option>{/each}
  </select>
</span>

<style>
  .time { display: inline-flex; align-items: center; gap: var(--sp-1); }
  .time select { width: auto; min-width: 64px; }
</style>
