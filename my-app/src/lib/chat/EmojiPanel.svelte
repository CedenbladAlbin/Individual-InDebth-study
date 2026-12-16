<script lang="ts">
  import { onMount } from 'svelte';
  // Served from this site, so no other company sees who uses the chat
  import dataSource from 'emoji-picker-element-data/en/emojibase/data.json?url';

  export let label: string;
  export let onPick: (emoji: string) => void;
  export let onClose: () => void;

  let host: HTMLDivElement;
  let failed = false;

  onMount(() => {
    let gone = false;
    // Loaded the first time it is opened; most visits never need it
    import('emoji-picker-element')
      .then(({ Picker }) => {
        if (gone) return;
        const picker = new Picker({ dataSource, locale: 'en' });
        picker.classList.add('dark');
        picker.addEventListener('emoji-click', (e) => e.detail.unicode && onPick(e.detail.unicode));
        host.append(picker);
        // On a phone the keyboard would cover the emojis
        if (matchMedia('(hover: hover)').matches) requestAnimationFrame(() => picker.shadowRoot?.querySelector('input')?.focus());
      })
      .catch(() => (failed = true));
    return () => (gone = true);
  });
</script>

<svelte:window on:keydown={(e) => e.key === 'Escape' && onClose()} />

<div class="panel" role="dialog" aria-label={label}>
  <header>
    <span class="small muted">{label}</span>
    <button type="button" class="btn btn-ghost btn-sm" on:click={onClose}>Close</button>
  </header>
  {#if failed}<p class="muted center">The emojis could not be loaded.</p>{/if}
  <div class="host" bind:this={host}></div>
</div>

<style>
  .panel {
    position: absolute;
    right: 0;
    bottom: calc(100% + var(--sp-2));
    z-index: 5;
    display: flex;
    flex-direction: column;
    width: min(377px, 100%);
    height: min(377px, 50dvh);
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-lg);
  }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-4); }
  .host { flex: 1; min-height: 0; }
  .host :global(emoji-picker) {
    width: 100%;
    height: 100%;
    --background: var(--surface);
    --border-size: 0;
    --border-color: var(--border);
    --input-border-color: var(--border-strong);
    --input-font-color: var(--text);
    --input-placeholder-color: var(--text-faint);
    --category-font-color: var(--text-muted);
    --indicator-color: var(--primary);
    --button-hover-background: var(--surface-3);
    --button-active-background: var(--surface-3);
    --outline-color: var(--primary-text);
  }
</style>
