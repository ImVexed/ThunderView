<script lang="ts">
	import { NATION_LABEL } from '#lib/model/labels.ts';
	import { NATIONS } from '#lib/model/types.ts';
	import Flag from './Flag.svelte';

	/** Nations switched off. An empty list shows all of them. */
	let { hidden = $bindable() }: { hidden: string[] } = $props();
	const toggle = (nation: string) => (hidden = hidden.includes(nation) ? hidden.filter((other) => other !== nation) : [...hidden, nation]);
</script>

<div role="group" aria-label="Nations">
	{#each NATIONS as nation (nation)}
		<button type="button" aria-pressed={!hidden.includes(nation)} title={NATION_LABEL[nation]} onclick={() => toggle(nation)}><Flag country={nation} size={22} /></button>
	{/each}
	<button type="button" class="word" disabled={!hidden.length} onclick={() => (hidden = [])}>All</button>
	<button type="button" class="word" disabled={hidden.length === NATIONS.length} onclick={() => (hidden = [...NATIONS])}>None</button>
</div>

<style>
	div {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1px;
	}
	button {
		display: grid;
		place-items: center;
		height: 28px;
		padding: 0 4px;
		border: 0;
		border-bottom: 2px solid var(--ink);
		background: none;
	}
	button[aria-pressed='false'] {
		border-color: transparent;
	}
	button[aria-pressed='false'] :global(img) {
		opacity: 0.25;
		filter: grayscale(1);
	}
	button:hover {
		background: var(--raised);
	}
	.word {
		border-color: transparent;
		padding: 0 7px;
		color: var(--ink-2);
	}
	.word:disabled {
		color: var(--ink-3);
		opacity: 0.5;
		cursor: default;
		background: none;
	}
</style>
