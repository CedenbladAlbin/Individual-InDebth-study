<script lang="ts">
  import ChatLayout from '$lib/chat/ChatLayout.svelte';

  export let data;
</script>

<svelte:head>
  <title>{data.gameName} · DnD Session Manager</title>
</svelte:head>

<main class="page">
  <a href="/my-games" class="back-link">← My games</a>
  <header class="page-header">
    <div class="row">
      <h1>{data.gameName}</h1>
      <span class="badge">Player</span>
    </div>
  </header>
  {#key data.gameId}<ChatLayout gameId={data.gameId} />{/key}
</main>

<style>
  .page { padding-top: var(--sp-5); }
  .page-header { margin-bottom: var(--sp-4); }
</style>
