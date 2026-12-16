<script lang="ts">
	import type { OpticsUnit, Station, UnitClass } from '#lib/model/types.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { TOP_RANK, within } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import Matrix from './Matrix.svelte';
	import SightStrip from './SightStrip.svelte';

	let {
		title,
		lead,
		units,
		stations,
		classes,
		lowest
	}: {
		title: string;
		lead: string;
		units: OpticsUnit[];
		stations: readonly Station[];
		classes: { value: UnitClass | 'all'; label: string }[];
		lowest: number;
	} = $props();

	// svelte-ignore state_referenced_locally
	const view = query({ search: '', from: lowest, to: TOP_RANK, kind: 'all', sight: 'any', unit: '' });

	const shown = $derived.by(() => {
		const words = view.search.toLowerCase().trim();
		return units.filter((unit) => {
			const optics = Object.values(unit.optics);
			return (
				within(unit.br, view.from, view.to) &&
				(view.kind === 'all' || unit.cls === view.kind) &&
				(view.sight === 'any' || optics.some(({ kind }) => kind === 'thermal') === (view.sight === 'thermal')) &&
				unit.name.toLowerCase().includes(words)
			);
		});
	});
	const selected = $derived(units.find((unit) => unit.id === view.unit));
</script>

<svelte:head>
	<title>{title}: ThunderView</title>
	<meta name="description" content={lead} />
</svelte:head>

<div class="intro">
	<h1>{title}</h1>
	<p class="lead">{lead}</p>
	<SightStrip unit={selected} {stations} onclose={() => (view.unit = '')} />
</div>

<div class="filters">
	<input class="field" type="search" placeholder="Find a vehicle" aria-label="Find a vehicle" bind:value={view.search} />
	<BrRange bind:from={view.from} bind:to={view.to} {lowest} />
	<Choice label="Vehicle type" options={classes} bind:value={view.kind} />
	<Choice
		label="Sights"
		options={[
			{ value: 'any', label: 'Any sight' },
			{ value: 'thermal', label: 'Thermal' },
			{ value: 'nv', label: 'Night vision only' }
		]}
		bind:value={view.sight}
	/>
	<span class="count num">{shown.length} vehicles</span>
</div>

<Matrix units={shown} {stations} selected={view.unit} onselect={(id) => (view.unit = id)} />

<style>
	.intro {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 6px 48px;
	}
	.intro > :global(section) {
		margin-top: 12px;
	}
	@media (min-width: 1700px) {
		.intro {
			grid-template: auto 1fr / minmax(380px, 1fr) 1236px;
		}
		.intro > :global(section) {
			grid-area: 1 / 2 / span 2;
			margin: 0;
		}
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 20px;
		padding: 20px 0 14px;
	}
	.count {
		margin-left: auto;
		color: var(--ink-3);
	}
</style>
