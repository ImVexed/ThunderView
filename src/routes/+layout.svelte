<script lang="ts">
	import '@fontsource-variable/archivo/standard.css';
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import meta from '#lib/generated/meta.json';
	import { PAGES } from '#lib/pages.ts';

	let { children }: { children: Snippet } = $props();

	function flip() {
		const root = document.documentElement;
		root.dataset.polarity = root.dataset.polarity === 'white-hot' ? 'black-hot' : 'white-hot';
		localStorage.polarity = root.dataset.polarity;
	}
</script>

<header>
	<a class="brand" href="/">ThunderView</a>
	<nav aria-label="Pages">
		{#each PAGES as { path, title } (path)}
			<a href={path} aria-current={page.url.pathname === path ? 'page' : undefined}>{title}</a>
		{/each}
	</nav>
	<p class="version num" title="Read from the game files on {meta.datamineDate.slice(0, 10)}">Game {meta.version}</p>
	<button type="button" class="button polarity" onclick={flip} aria-label="Switch between dark and light">
		<span class="white">White hot</span><span class="black">Black hot</span>
	</button>
</header>

<main>{@render children()}</main>

<footer>
	<p>
		Every number comes from the <a href="https://github.com/gszabi99/War-Thunder-Datamine">War Thunder datamine</a>, read again each night. Site on
		<a href="https://github.com/ImVexed/ThunderView">GitHub</a>.
	</p>
	<p>Vehicle pictures belong to Gaijin Entertainment, who have no part in this site.</p>
</footer>

<style>
	header {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px 28px;
		padding: 10px var(--gutter);
		border-bottom: 1px solid var(--line);
	}
	:global(:root) {
		--gutter: clamp(14px, 2.2vw, 36px);
	}
	.brand {
		font-weight: 760;
		font-stretch: 125%;
		font-size: 1.15rem;
		letter-spacing: -0.02em;
		text-decoration: none;
	}
	nav {
		display: flex;
		gap: 2px;
		margin-right: auto;
		overflow-x: auto;
		scrollbar-width: none;
	}
	nav a {
		padding: 7px 11px;
		border-radius: 6px;
		color: var(--ink-2);
		text-decoration: none;
		white-space: nowrap;
	}
	nav a:hover {
		color: var(--ink);
	}
	nav a[aria-current] {
		background: var(--raised);
		color: var(--ink);
	}
	.version {
		color: var(--ink-3);
		font-size: 13px;
	}
	.polarity {
		font-size: 13px;
	}
	:global([data-polarity='white-hot']) .black,
	:global([data-polarity='black-hot']) .white {
		display: none;
	}
	main {
		padding: 26px var(--gutter) 64px;
		min-height: 80vh;
	}
	footer {
		padding: 20px var(--gutter) 32px;
		border-top: 1px solid var(--line);
		color: var(--ink-3);
		font-size: 13px;
	}
	@media (max-width: 760px) {
		nav {
			order: 3;
			width: calc(100% + 2 * var(--gutter));
			margin: 0 calc(-1 * var(--gutter));
			padding: 0 var(--gutter);
		}
		.version {
			display: none;
		}
		.polarity {
			margin-left: auto;
		}
	}
</style>
