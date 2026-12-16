<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { km } from '#lib/model/labels.ts';
	import type { GroundRadarSet, UnitRef } from '#lib/model/types.ts';
	import Glyph from '#lib/charts/Glyph.svelte';
	import Carriers from '#lib/compare/Carriers.svelte';
	import CompareTable, { type Column } from '#lib/compare/CompareTable.svelte';
	import { fielded, matches } from '#lib/compare/filter.ts';
	import PickBar from '#lib/compare/PickBar.svelte';
	import { pickedRows } from '#lib/compare/picks.ts';
	import { look, TARGET_SIZES, type Look } from '#lib/radar/see.ts';
	import SightCell from '#lib/radar/SightCell.svelte';
	import { beamProfile, revolve, type Point } from '#lib/scene/solids.ts';
	import Stage from '#lib/scene/Stage.svelte';
	import { CEILING } from '#lib/sim/reach.ts';
	import { jet } from '#lib/state/jet.svelte.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { TOP_RANK } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import NationFilter from '#lib/ui/NationFilter.svelte';

	let { data } = $props();
	interface Row extends GroundRadarSet {
		radar: string;
		look: Look;
	}

	const view = query({ search: '', hide: [] as string[], from: 0, to: TOP_RANK, picks: ['su_9k_330_search', 'su_1rs1', 'us_adats_search'], only: 'no' });
	let hovered = $state<string>();

	/** Known by the vehicle rather than the radar, whose name few players would recognise. */
	const rowOf = (radar: GroundRadarSet, carriers: UnitRef[]): Row => ({ ...radar, carriers, radar: radar.name, name: carriers[0].name, look: look(radar, jet) });
	const all = $derived(data.radars.map((radar) => rowOf(radar, radar.carriers)));
	const listed = $derived(
		data.radars.flatMap((radar) => {
			const carriers = fielded(radar.carriers, view.hide, view.from, view.to);
			if (!carriers.length || !matches(view.search, radar.name, ...carriers.map(({ name }) => name))) return [];
			return view.only === 'yes' && !view.picks.includes(radar.id) ? [] : [rowOf(radar, carriers)];
		})
	);
	const lowest = (row: Row) => Math.min(...row.carriers.map(({ br }) => br));
	const spot = $derived<Point>([jet.distance / 1000, jet.altitude / 1000]);
	const profileOf = (row: Row, ceiling: number) => beamProfile(row.patterns[0].elevation, row.look.range / 1000, ceiling);

	const picked = $derived(pickedRows(all, view.picks));
	const shown = $derived([...picked, ...all.filter(({ id }) => id === hovered && !view.picks.includes(id)).map((row) => ({ row, colour: 'var(--ink-2)' }))]);
	const extent = $derived(Math.max(spot[0] * 1.15, ...picked.map(({ row }) => row.look.range / 1000), 5) * 1.04);
	const height = $derived(Math.min(CEILING / 1000, Math.max(extent * 0.9, spot[1] * 1.1)));
	const solids = $derived(
		shown.toSorted((a, b) => b.row.look.range - a.row.look.range).map(({ row, colour }) => revolve(profileOf(row, height), { colour, face: 0.2, skin: 0.08 }))
	);
	const sweeps = $derived(picked.map(({ row, colour }) => ({ colour, profile: profileOf(row, height), half: row.patterns[0].halfAzimuth, period: row.patterns[0].sweep })));

	function move(across: number, up: number) {
		jet.distance = Math.min(250_000, Math.max(300, Math.abs(across) * 1000));
		jet.altitude = Math.min(CEILING, Math.max(30, up * 1000));
	}
	const ORDER = { seen: 0, above: 1, below: 2, aside: 3, far: 4 };
	const trackRange = (row: Row) => row.track?.range ?? null;

	const columns: Column<Row>[] = [
		{ key: 'vehicle', label: 'Vehicle', value: (row) => row.name, cell: vehicleCell },
		{ key: 'br', label: 'BR', value: lowest, text: (row) => formatBr(lowest(row)), hint: 'Lowest battle rating that fields it' },
		{ key: 'radar', label: 'Radar', value: (row) => row.radar },
		{ key: 'glyph', label: 'Your jet', value: (row) => ORDER[row.look.sight], cell: glyphCell, hint: 'The beam from the side, around your jet. The dot is filled when the radar sees it.' },
		{ key: 'sight', label: 'Sees it', value: (row) => ORDER[row.look.sight], cell: sightCell },
		{ key: 'range', label: 'Sees at', unit: 'km', value: (row) => row.look.range, text: (row) => km(row.look.range), better: 'high', hint: 'Farthest distance at which it finds a target of the size picked above' },
		{ key: 'low', label: 'Beam from', unit: '°', value: (row) => Math.round(row.patterns[0].elevation[0]), hint: 'Lowest elevation the search covers' },
		{ key: 'high', label: 'to', unit: '°', value: (row) => Math.round(row.patterns[0].elevation[1]), better: 'high', hint: 'Highest elevation the search covers. Fly above it and the search radar is blind.' },
		{ key: 'refresh', label: 'Looks every', unit: 's', value: (row) => row.patterns[0].refresh, text: (row) => row.patterns[0].refresh.toFixed(1), better: 'low', hint: 'Seconds between two looks at the same spot' },
		{ key: 'width', label: 'Sweep', unit: '°', value: (row) => Math.min(360, Math.round(row.patterns[0].halfAzimuth * 2)), better: 'high' },
		{ key: 'clutter', label: 'Low targets', value: (row) => (row.beam.lookDown ? 'yes' : null), hint: 'Filters out the ground, so it finds jets flying low' },
		{ key: 'track', label: 'Radar track', unit: 'km', value: trackRange, text: (row) => km(trackRange(row)!), better: 'high', hint: 'Range of the tracking radar, which sets off your warning receiver' },
		{ key: 'optical', label: 'Optical track', unit: 'km', value: (row) => row.optical || null, text: (row) => km(row.optical), better: 'high', hint: 'Range of the optical or infrared tracker, which gives no warning' },
		{ key: 'passive', label: 'Silent search', value: (row) => (row.passive ? 'yes' : null), hint: 'Searches by heat, so your warning receiver stays quiet' }
	];
</script>

<svelte:head>
	<title>Ground radars | ThunderView</title>
	<meta name="description" content="War Thunder anti-air radars compared: range, beam height, sweep time and tracking." />
</svelte:head>

{#snippet vehicleCell(row: Row)}<Carriers units={row.carriers} />{/snippet}
{#snippet glyphCell(row: Row)}<Glyph shapes={[profileOf(row, CEILING / 1000)]} jet={spot} inside={row.look.sight === 'seen'} />{/snippet}
{#snippet sightCell(row: Row)}<SightCell sight={row.look.sight} />{/snippet}

<div class="toolbar">
	<h1>Ground radars</h1>
	<input class="field" type="search" placeholder="Find a vehicle or radar" aria-label="Find a vehicle or radar" bind:value={view.search} />
	<NationFilter bind:hidden={view.hide} />
	<BrRange bind:from={view.from} bind:to={view.to} />
	<span>Target size</span>
	<Choice label="Target size" options={TARGET_SIZES} bind:value={jet.rcs} />
	<span class="count num">{listed.length} of {data.radars.length}</span>
</div>

<div class="split">
	<CompareTable rows={listed} {columns} sort={{ key: 'range', descending: true }} caption="Ground radars" bind:picks={view.picks} bind:hovered />
	<div class="panel">
		<PickBar {picked} bind:picks={view.picks} bind:only={view.only} />
		<Stage
			label="What the picked radars see, cut open down the middle"
			cut="side"
			{extent}
			{height}
			{solids}
			{sweeps}
			jet={spot}
			caption="{km(jet.distance)} km, {Math.round(jet.altitude).toLocaleString('en')} m"
			onmove={move}
		/>
		<ul>
			{#each picked as { row, colour } (row.id)}
				<li><i style:background={colour}></i><b>{row.name}</b> <SightCell sight={row.look.sight} /><span class="num">sees it inside {km(row.look.range)} km, up to {Math.round(row.patterns[0].elevation[1])}°</span></li>
			{/each}
		</ul>
	</div>
</div>

<style>
	li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 2px 0;
	}
	li i {
		width: 11px;
		height: 11px;
		border-radius: 2px;
	}
	li b {
		min-width: 130px;
	}
	li .num {
		color: var(--ink-2);
	}
</style>
