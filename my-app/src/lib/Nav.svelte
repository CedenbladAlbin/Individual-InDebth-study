<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { page } from '$app/stores';
  import { signOut } from '$lib/api';
  import { nextSessions, refreshNextSessions, now } from '$lib/nextSessions';
  import { timeLeft, sessionLabel } from '$lib/countdown';
  import favicon from '$lib/assets/favicon.svg';

  let menuOpen = false;
  afterNavigate(() => {
    menuOpen = false;
    if (user) refreshNextSessions();
  });

  // Comes from the session cookie via +layout.server.js
  $: user = $page.data.user;
  $: signedIn = !!user;
  $: path = $page.url.pathname;
  $: inGames = path.startsWith('/my-games') || path.startsWith('/game/') || path.startsWith('/session/') || path.startsWith('/play/');
</script>

<header class="topbar">
  <div class="topbar-inner">
    <a href={signedIn ? '/my-games' : '/'} class="brand">
      <img src={favicon} alt="" width="26" height="26" />
      <span>DnD Session Manager</span>
    </a>

    {#if signedIn && $nextSessions.length}
      {@const next = $nextSessions[0]}
      <a class="countdown" href={next.isDm ? `/game/${next.gameId}/chat` : `/play/${next.gameId}`} title={`Next session: ${next.name}, ${sessionLabel(next.at)}`} aria-label={`Next session in ${next.name}: ${sessionLabel(next.at)}`}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6" /><path d="M8 4.8V8l2.2 1.6" /></svg>
        <span class="game">{next.name}</span>
        <strong>{timeLeft(next.at, $now)}</strong>
      </a>
    {/if}

    <button
      class="btn btn-ghost btn-icon menu-toggle"
      aria-label="Menu"
      aria-expanded={menuOpen}
      aria-controls="main-nav"
      on:click={() => (menuOpen = !menuOpen)}
    >
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        {#if menuOpen}
          <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        {:else}
          <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        {/if}
      </svg>
    </button>

    <nav id="main-nav" class="nav" class:open={menuOpen} aria-label="Main">
      {#if signedIn}
        <a href="/my-games" class="nav-link" aria-current={inGames ? 'page' : undefined}>My games</a>
        <a href="/games" class="btn btn-primary btn-sm" aria-current={path === '/games' ? 'page' : undefined}>+ New game</a>
        <a href="/account" class="nav-link" aria-current={path === '/account' ? 'page' : undefined} title="Account settings">{user?.name || 'Account'}</a>
        <button class="btn btn-ghost btn-sm" on:click={signOut}>Sign out</button>
      {:else}
        <a href="/login" class="nav-link" aria-current={path === '/login' ? 'page' : undefined}>Sign in</a>
        <a href="/signup" class="btn btn-primary btn-sm">Get started</a>
      {/if}
    </nav>
  </div>
</header>

<style>
  .topbar {
    position: sticky;
    top: 0;
    z-index: 50;
    background: rgba(18, 20, 25, 0.86);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--border);
  }
  .topbar-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-4);
    max-width: var(--w-page);
    height: var(--sp-7);
    margin: 0 auto;
    padding: 0 var(--sp-5);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-3);
    color: var(--text);
    font-weight: 700;
    letter-spacing: -0.01em;
    text-decoration: none;
  }
  .countdown {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-width: 0;
    min-height: var(--control-h-sm);
    margin-left: auto;
    padding: 0 var(--sp-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-pill);
    color: var(--primary-text);
    font-size: var(--fs-xs);
    font-variant-numeric: tabular-nums;
    text-decoration: none;
    white-space: nowrap;
  }
  .countdown:hover { background: var(--surface-2); }
  .countdown .game { max-width: 144px; overflow: hidden; text-overflow: ellipsis; color: var(--text-muted); }
  .nav {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
  }
  .nav-link {
    position: relative;
    display: inline-flex;
    align-items: center;
    height: var(--sp-7);
    color: var(--text-muted);
    font-weight: 600;
    text-decoration: none;
  }
  .nav-link:hover,
  .nav-link[aria-current='page'] {
    color: var(--text);
  }
  .nav-link[aria-current='page']::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: -1px;
    height: 2px;
    background: var(--primary-text);
  }
  .menu-toggle {
    display: none;
  }

  @media (max-width: 610px) {
    .topbar-inner { padding: 0 var(--sp-4); }
    .menu-toggle { display: inline-flex; }
    .countdown .game { display: none; }
    .topbar-inner { gap: var(--sp-2); }
    .topbar-inner:has(.countdown) .brand span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .brand { min-width: 0; }
    .nav {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      display: none;
      flex-direction: column;
      align-items: stretch;
      gap: var(--sp-3);
      padding: var(--sp-4);
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      box-shadow: var(--shadow-lg);
    }
    .nav.open { display: flex; }
    .nav .btn { min-height: var(--control-h); font-size: var(--fs-base); }
    .nav-link { height: auto; padding: var(--sp-2) 0; }
    .nav-link[aria-current='page']::after { display: none; }
  }
</style>
