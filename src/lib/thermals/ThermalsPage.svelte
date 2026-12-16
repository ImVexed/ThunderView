<script lang="ts">
	import type { OpticsUnit, Station, UnitClass } from '#lib/model/types.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { TOP_RANK, within } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import NationFilter from '#lib/ui/NationFilter.svelte';
	import Legend from './Legend.svelte';
	import NationLists from './NationLists.svelte';

	let { title, units, stations, classes }: { title: string; units: OpticsUnit[]; stations: readonly Station[]; classes: { value: UnitClass | 'all'; label: string }[] } = $props();

	const view = query({ search: '', from: 0, to: TOP_RANK, kind: 'all', sight: 'any', hide: [] as string[] });

	const shown = $derived.by(() => {
		const words = view.search.toLowerCase().trim();
		return units.filter(
			(unit) =>
				!view.hide.includes(unit.nation) &&
				within(unit.br, view.from, view.to) &&
				(view.kind === 'all' || unit.cls === view.kind) &&
				(view.sight === 'any' || Object.values(unit.optics).some(({ kind }) => kind === 'thermal') === (view.sight === 'thermal')) &&
				unit.name.toLowerCase().includes(words)
		);
	});
</script>

<svelte:head>
	<title>{title} | ThunderView</title>
	<meta name="description" content="War Thunder {title.toLowerCase()}: the thermal and night-vision generation of every vehicle, by nation and battle rating." />
</svelte:head>

<div class="top">
	<Legend />
	<div class="toolbar">
		<h1>{title}</h1>
		<input class="field" type="search" placeholder="Find a vehicle" aria-label="Find a vehicle" bind:value={view.search} />
		<NationFilter bind:hidden={view.hide} />
		<BrRange bind:from={view.from} bind:to={view.to} />
		<Choice label="Vehicle type" options={classes} bind:value={view.kind} />
		<Choice label="Sights" options={[{ value: 'any', label: 'Any sight' }, { value: 'thermal', label: 'Thermal' }, { value: 'nv', label: 'Night vision only' }]} bind:value={view.sight} />
		<span class="count num">{shown.length} of {units.length}</span>
	</div>
</div>

<NationLists units={shown} {stations} />

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 24px;
		align-items: end;
	}
	.toolbar {
		flex: 1 1 600px;
		min-width: 0;
	}
	@media (max-width: 700px) {
		.toolbar {
			flex-basis: 100%;
		}
	}
</style>
