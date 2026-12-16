<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import NextSessionBar from '$lib/NextSessionBar.svelte';
  import CampaignChat from './CampaignChat.svelte';
  import PeoplePanel from './PeoplePanel.svelte';

  export let gameId: string;
  export let isDm = false;

  let chat: CampaignChat;
  let nextSession: string | null | undefined;

  // "Ask who can when" on the campaign page leads here
  onMount(() => { if ($page.url.searchParams.has('poll')) chat.openPoll(); });
</script>

{#if nextSession === undefined}
  <div class="waiting"></div>
{:else}
  <NextSessionBar {gameId} {isDm} bind:at={nextSession} onFindDate={() => chat.openPoll()} />
{/if}
<div class="layout">
  <CampaignChat bind:this={chat} {gameId} {isDm} bind:nextSession />
  <aside><PeoplePanel {gameId} {isDm} /></aside>
</div>

<style>
  /* As tall as the bar, so the chat doesn't move when it appears */
  .waiting { height: 55px; margin-bottom: var(--sp-4); }
  /* chat : people = φ² : 1 */
  .layout { display: grid; grid-template-columns: minmax(0, 2.618fr) minmax(233px, 1fr); gap: var(--sp-5); align-items: start; }
  @media (max-width: 987px) {
    .layout { grid-template-columns: minmax(0, 1fr); }
  }
</style>
