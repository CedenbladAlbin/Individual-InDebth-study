<script lang="ts">
  import ChatLayout from '$lib/chat/ChatLayout.svelte';

  export let data;
</script>

<svelte:head>
  <title>Player chat · {data.gameName} · DnD Session Manager</title>
</svelte:head>

<main class="page">
  <a href={`/game/${data.gameId}`} class="back-link">← {data.gameName}</a>
  <header class="page-header"><h1>Player chat</h1></header>
  {#key data.gameId}<ChatLayout gameId={data.gameId} isDm />{/key}
</main>

<style>
  .page { padding-top: var(--sp-5); }
  .page-header { margin-bottom: var(--sp-4); }
</style>
