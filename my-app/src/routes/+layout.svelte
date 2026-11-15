<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import Nav from '$lib/Nav.svelte';
	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<Nav />

{@render children?.()}

<footer class="site-footer faint small">
	<span>DnD Session Manager</span>
	<a href="/privacy">Privacy</a>
</footer>

<style>
	.site-footer {
		display: flex;
		justify-content: center;
		gap: var(--sp-4);
		padding: var(--sp-6) var(--sp-4) var(--sp-5);
	}
	.site-footer a { color: inherit; }
</style>
