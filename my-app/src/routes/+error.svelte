<script lang="ts">
  import { page } from '$app/stores';

  $: status = $page.status;
  $: heading = status === 404 ? 'Page not found' : status === 403 ? 'Not allowed' : status === 429 ? 'Slow down' : 'Something went wrong';
</script>

<svelte:head>
  <title>{heading} · DnD Session Manager</title>
</svelte:head>

<main class="page page-narrow stack">
  <span class="eyebrow">Error {status}</span>
  <h1>{heading}</h1>
  <p class="lead">{status === 404 ? "This page doesn't exist, or it was moved." : $page.error?.message}</p>
  {#if $page.error?.errorId}
    <p class="faint small">If you report this, mention code <code>{$page.error.errorId}</code>.</p>
  {/if}
  <div class="row">
    <a class="btn btn-primary" href="/my-games">My games</a>
    <a class="btn btn-ghost" href="/">Home</a>
  </div>
</main>
