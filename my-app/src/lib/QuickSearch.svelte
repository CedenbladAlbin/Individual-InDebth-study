<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Modal from '$lib/Modal.svelte';
  import { buildIndex, searchCampaign, type CampaignData, type Hit, type HitType } from '$lib/quickSearch';
  import { formatSessionDate } from '$lib/sessions';

  export let data: CampaignData;
  export let onOpen: (type: HitType, id: string) => void;
  export let onClose: () => void;

  const ONE: Record<HitType, string> = { item: 'Item', npc: 'NPC', player: 'Player', scene: 'Scene', session: 'Session' };
  const MAX_LINKS = 5;

  let query = '';
  let active = 0;
  let input: HTMLInputElement;
  let listEl: HTMLElement;

  $: index = buildIndex(data);
  $: result = searchCampaign(index, query);
  $: hits = result.hits;
  $: if (active >= hits.length) active = Math.max(0, hits.length - 1);

  onMount(() => setTimeout(() => input?.focus()));

  async function onKeydown(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = Math.max(0, Math.min(hits.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1)));
      await tick();
      listEl?.querySelector('.hit.active')?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const h = hits[active];
      if (h) onOpen(h.type, h.id);
    }
  }

  const meta = (h: Hit) => (h.type === 'session' ? formatSessionDate(h.entity) : h.meta);
</script>

<Modal title="Search the campaign" {onClose}>
  <div class="search">
    <input
      bind:this={input}
      class="input"
      type="search"
      placeholder="An item, a person, a place, something that happened…"
      autocomplete="off"
      bind:value={query}
      on:keydown={onKeydown}
      on:input={() => (active = 0)}
      aria-label="Search the campaign"
    />
    <p class="hint" aria-live="polite">
      {#if !query.trim()}
        Search an item to see who has it, or combine words: "sword kara". Notes and sessions are included.
      {:else if !hits.length}
        Nothing matches "{query}".
      {:else}
        {result.total > hits.length ? `Showing the ${hits.length} best of ${result.total}.` : `${result.total} found.`}
        <span class="keys">↑ ↓ to move, Enter to open.</span>
      {/if}
    </p>

    {#if hits.length}
      <ul bind:this={listEl}>
        {#each hits as h, i (h.type + h.id)}
          <li class="hit" class:active={i === active} data-type={h.type} on:mousemove={() => (active = i)}>
            <button type="button" class="main" on:click={() => onOpen(h.type, h.id)}>
              <span class="dot"></span>
              <span class="name">{h.name}</span>
              <span class="faint meta">{[ONE[h.type], meta(h)].filter(Boolean).join(' · ')}</span>
            </button>
            {#if h.links.length}
              <div class="links">
                {#each h.links as group}
                  <span class="faint small">{group.label}</span>
                  {#each group.links.slice(0, MAX_LINKS) as l (l.id)}
                    <span class="chip" data-type={l.type}>
                      <span class="dot"></span>
                      <button type="button" class="chip-label chip-link" on:click={() => onOpen(l.type, l.id)}>{l.name}</button>
                    </span>
                  {/each}
                  {#if group.links.length > MAX_LINKS}<span class="faint small">+{group.links.length - MAX_LINKS} more</span>{/if}
                {/each}
              </div>
            {:else if h.type === 'item'}
              <div class="links"><span class="faint small">Nobody has it</span></div>
            {/if}
            {#if h.snippet}<p class="snippet muted">{h.snippet}</p>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</Modal>

<style>
  /* Fixed height so the dialog does not jump while typing */
  .search { display: flex; flex-direction: column; gap: var(--sp-3); height: min(610px, 60vh); }
  @media (hover: none) { .keys { display: none; } }
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    margin: 0 calc(-1 * var(--sp-2));
    padding: 0 var(--sp-2);
    list-style: none;
  }
  .hit {
    flex: none;
    padding: var(--sp-3);
    border: 1px solid transparent;
    border-radius: var(--r-md);
  }
  .hit.active { background: var(--surface-2); border-color: var(--border); }
  .main {
    display: grid;
    grid-template-columns: auto minmax(0, auto) minmax(0, 1fr);
    align-items: baseline;
    gap: var(--sp-3);
    width: 100%;
    padding: 0;
    border: none;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .name { font-weight: 600; overflow-wrap: anywhere; }
  .meta { font-size: var(--fs-xs); text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .links, .snippet { margin: var(--sp-2) 0 0 calc(8px + var(--sp-3)); }
  .links { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); }
  .snippet { font-size: var(--fs-xs); overflow-wrap: anywhere; }
</style>
