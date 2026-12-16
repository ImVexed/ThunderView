<script lang="ts">
	import type { Snippet } from 'svelte';
	import Flag from './Flag.svelte';

	interface Item {
		id: string;
		label: string;
		detail: string;
		country?: string;
	}
	let { items, label, onpick, children }: { items: Item[]; label: string; onpick: (id: string) => void; children: Snippet } = $props();

	let open = $state(false);
	let search = $state('');
	let root = $state<HTMLElement>();
	const found = $derived.by(() => {
		const words = search.toLowerCase().split(/\s+/).filter(Boolean);
		return items.filter((item) => words.every((word) => `${item.label} ${item.detail}`.toLowerCase().includes(word))).slice(0, 80);
	});

	function pick(id: string) {
		onpick(id);
		open = false;
		search = '';
		root?.querySelector('button')?.focus();
	}
</script>

<div
	class="picker"
	role="presentation"
	bind:this={root}
	onfocusout={(event) => {
		if (!root?.contains(event.relatedTarget as Node | null)) open = false;
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') open = false;
	}}
>
	<button type="button" class="opener" aria-expanded={open} aria-label={label} onclick={() => (open = !open)}>{@render children()}</button>
	{#if open}
		<div class="menu">
			<!-- svelte-ignore a11y_autofocus -->
			<input
				class="field"
				type="search"
				placeholder="Search"
				aria-label="Search"
				autofocus
				bind:value={search}
				onkeydown={(event) => {
					if (event.key === 'Enter' && found[0]) pick(found[0].id);
				}}
			/>
			<ul>
				{#each found as item (item.id)}
					<li>
						<button type="button" onclick={() => pick(item.id)}>
							{#if item.country}<Flag country={item.country} size={16} />{/if}
							<span>{item.label}</span>
							<span class="detail num">{item.detail}</span>
						</button>
					</li>
				{:else}
					<li class="none">Nothing found</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.picker {
		position: relative;
	}
	.opener {
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		text-align: inherit;
	}
	.menu {
		position: absolute;
		z-index: 5;
		top: calc(100% + 6px);
		left: 0;
		width: max(100%, 300px);
		padding: 8px;
		border: 1px solid var(--line-strong);
		border-radius: 8px;
		background: var(--raised);
		box-shadow: 0 12px 32px rgb(var(--shade) / 0.45);
	}
	.field {
		width: 100%;
	}
	ul {
		max-height: 320px;
		margin-top: 6px;
		overflow-y: auto;
	}
	li button {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		padding: 6px 8px;
		border: 0;
		border-radius: 5px;
		background: none;
		text-align: left;
	}
	li button:hover,
	li button:focus-visible {
		background: var(--panel);
	}
	.detail {
		margin-left: auto;
		color: var(--ink-3);
		font-size: 13px;
	}
	.none {
		padding: 10px 8px;
		color: var(--ink-2);
	}
</style>
