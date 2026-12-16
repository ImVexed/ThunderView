<script lang="ts">
	import '@fontsource-variable/archivo/standard.css';
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { PAGES } from '#lib/pages.ts';

	let { children, data }: { children: Snippet; data: { version: string; counts: Record<string, number> } } = $props();
	/** The first page is also served at the bare address. */
	const current = $derived(page.url.pathname === '/' ? PAGES[0].path : page.url.pathname);

	function flip() {
		const root = document.documentElement;
		root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
		localStorage.theme = root.dataset.theme;
	}
</script>

<header>
	<a class="brand" href="/">ThunderView</a>
	<nav aria-label="Pages">
		{#each PAGES as { path, title, rows } (path)}
			<a href={path} aria-current={current === path ? 'page' : undefined}>{title} <span class="num">{data.counts[rows]}</span></a>
		{/each}
	</nav>
	<p class="num"><a href="https://github.com/gszabi99/War-Thunder-Datamine">Datamine {data.version}</a></p>
	<button type="button" class="button" onclick={flip}><span class="dark">Light</span><span class="light">Dark</span></button>
</header>

<main>{@render children()}</main>

<footer>
	<a href="https://github.com/ImVexed/ThunderView">Source</a>
	<span>Vehicle images © Gaijin Entertainment</span>
</footer>

<style>
	header {
		display: flex;
		align-items: stretch;
		gap: 0 18px;
		padding: 0 var(--gutter);
		border-bottom: 1px solid var(--line-strong);
		background: var(--panel);
	}
	header > * {
		align-self: center;
	}
	.brand {
		font-weight: 760;
		font-stretch: 112%;
		font-size: 16px;
		text-decoration: none;
	}
	nav {
		display: flex;
		align-self: stretch;
		margin-right: auto;
		overflow-x: auto;
		scrollbar-width: none;
		border-left: 1px solid var(--line);
	}
	nav a {
		display: flex;
		align-items: center;
		gap: 7px;
		padding: 0 15px;
		height: 42px;
		border-right: 1px solid var(--line);
		border-bottom: 3px solid transparent;
		font-weight: 560;
		text-decoration: none;
		white-space: nowrap;
	}
	nav a span {
		color: var(--ink-3);
		font-size: 12px;
		font-weight: 400;
	}
	nav a:hover {
		background: var(--raised);
	}
	nav a[aria-current] {
		border-bottom-color: var(--you);
		background: var(--ground);
	}
	p {
		font-size: 12px;
		color: var(--ink-3);
		white-space: nowrap;
	}
	p a {
		text-decoration: none;
	}
	:global([data-theme='light']) .dark,
	:global([data-theme='dark']) .light {
		display: none;
	}
	main {
		padding: 10px var(--gutter) 24px;
		min-height: calc(100dvh - 90px);
	}
	footer {
		display: flex;
		gap: 18px;
		padding: 8px var(--gutter) 14px;
		color: var(--ink-3);
		font-size: 12px;
	}
	@media (max-width: 900px) {
		header {
			flex-wrap: wrap;
			padding-top: 8px;
		}
		nav {
			order: 3;
			width: calc(100% + 2 * var(--gutter));
			margin: 6px calc(-1 * var(--gutter)) 0;
			border-top: 1px solid var(--line);
		}
		p {
			margin-left: auto;
		}
	}
</style>
