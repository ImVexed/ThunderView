<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { km } from '#lib/model/labels.ts';
	import Glyph from '#lib/charts/Glyph.svelte';
	import SpeedChart from '#lib/charts/SpeedChart.svelte';
	import Carriers from '#lib/compare/Carriers.svelte';
	import CompareTable, { type Column } from '#lib/compare/CompareTable.svelte';
	import { fielded, matches } from '#lib/compare/filter.ts';
	import PickBar from '#lib/compare/PickBar.svelte';
	import { pickedRows } from '#lib/compare/picks.ts';
	import { revolve, type Point } from '#lib/scene/solids.ts';
	import Stage from '#lib/scene/Stage.svelte';
	import { CEILING, JET_MACH, outline, reachAt, shoot, type Heading } from '#lib/sim/reach.ts';
	import { atmosphere } from '#lib/sim/atmosphere.ts';
	import { jet } from '#lib/state/jet.svelte.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { TOP_RANK } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import NationFilter from '#lib/ui/NationFilter.svelte';

	let { data } = $props();
	type Row = (typeof data.sams)[number];

	const view = query({ search: '', hide: [] as string[], from: 0, to: TOP_RANK, picks: ['9m331', 'vt1', '95ya6'], only: 'no', heading: 'in' });
	const heading = $derived<Heading>(view.heading === 'in' ? -1 : view.heading === 'out' ? 1 : 0);
	let hovered = $state<string>();

	const listed = $derived(
		data.sams.flatMap((sam) => {
			const carriers = fielded(sam.carriers, view.hide, view.from, view.to);
			if (!carriers.length || !matches(view.search, sam.name, sam.guidance, ...carriers.map(({ name }) => name))) return [];
			return view.only === 'yes' && !view.picks.includes(sam.id) ? [] : [{ ...sam, carriers }];
		})
	);
	const shots = $derived(new Map(data.sams.map((sam) => [sam.id, shoot(sam.flight, sam.maxRange, jet, heading)])));
	const time = (sam: Row) => {
		const shot = shots.get(sam.id)!;
		return shot.hits ? shot.time : null;
	};
	const inKm = (points: [number, number][]) => points.map(([x, y]): Point => [x / 1000, y / 1000]);
	const spot = $derived<Point>([jet.distance / 1000, jet.altitude / 1000]);
	const envelopeFor = (sam: Row) => (heading === 1 ? sam.running : sam.incoming);

	const picked = $derived(pickedRows(data.sams, view.picks));
	/** A hovered row is shown beside the picked ones without taking a colour. */
	const shown = $derived([...picked, ...data.sams.filter(({ id }) => id === hovered && !view.picks.includes(id)).map((row) => ({ row, colour: 'var(--ink-2)' }))]);
	const extent = $derived(Math.max((jet.distance / 1000) * 1.15, ...picked.map(({ row }) => row.maxRange / 1000), 5) * 1.06);
	const height = $derived(Math.min(CEILING / 1000, Math.max(extent * 0.9, (jet.altitude / 1000) * 1.1)));
	const solids = $derived(
		shown.toSorted((a, b) => b.row.maxRange - a.row.maxRange).flatMap(({ row, colour }) => [
			revolve(inKm(outline(row.incoming, height * 1000)), { colour, face: 0.1, skin: 0.07 }),
			revolve(inKm(outline(row.running, height * 1000)), { colour, face: 0.3, skin: 0, dashed: true })
		])
	);
	const STEP = 0.1;
	const flights = $derived(picked.map(({ row, colour }) => ({ row, colour, shot: shoot(row.flight, row.maxRange, jet, heading, { step: 0.02, sampleEvery: STEP }) })));
	const length = $derived(Math.max(1, ...flights.filter(({ shot }) => shot.hits).map(({ shot }) => shot.time)));
	const pace = $derived(Math.max(1, length / 8));
	const trails = $derived([
		// The jet flies on while the missiles climb towards it.
		...(heading ? [{ colour: 'var(--ink-2)', hit: false, step: length, path: [spot, [spot[0] + (heading * JET_MACH * atmosphere(jet.altitude).sound * length) / 1000, spot[1]]] as Point[] }] : []),
		...flights.map(({ colour, shot }) => ({ colour, hit: shot.hits, step: STEP, path: shot.samples.map(({ x, y }): Point => [x / 1000, y / 1000]) }))
	]);

	function move(across: number, up: number) {
		jet.distance = Math.min(130_000, Math.max(300, Math.abs(across) * 1000));
		jet.altitude = Math.min(CEILING, Math.max(30, up * 1000));
	}

	const columns: Column<Row>[] = [
		{ key: 'name', label: 'Missile', value: (sam) => sam.name },
		{ key: 'carriers', label: 'Fired by', value: (sam) => sam.carriers[0].name, cell: carriersCell },
		{ key: 'br', label: 'BR', value: (sam) => Math.min(...sam.carriers.map(({ br }) => br)), text: (sam) => formatBr(Math.min(...sam.carriers.map(({ br }) => br))), hint: 'Lowest battle rating that fields it' },
		{ key: 'guidance', label: 'Guidance', value: (sam) => sam.guidance, hint: 'IR: heat seeker. ARH: own radar. SACLOS: steered by the launcher. Beam: rides a laser or radar beam. IOG: inertial. DL: datalink.' },
		{ key: 'glyph', label: 'Your jet', value: (sam) => time(sam), cell: glyphCell, hint: 'What the missile reaches around your jet. The dot is filled when it can be hit.' },
		{ key: 'time', label: 'Hits in', unit: 's', value: time, text: (sam) => time(sam)!.toFixed(1), better: 'low', hint: 'Seconds from launch until it hits your jet' },
		{ key: 'range', label: 'Range', unit: 'km', value: (sam) => sam.maxRange, text: (sam) => km(sam.maxRange), better: 'high', hint: 'Range limit in the game files' },
		{ key: 'running', label: 'Chasing', unit: 'km', value: (sam) => Math.round(reachAt(sam.running, jet.altitude)) || null, text: (sam) => km(reachAt(sam.running, jet.altitude)), better: 'high', hint: 'How close a jet at this altitude flying away at Mach 0.9 has to be at launch. Simulated.' },
		{ key: 'speed', label: 'Top speed', unit: 'm/s', value: (sam) => sam.topSpeed, better: 'high', hint: 'Simulated on a shot at seven tenths of its range' },
		{ key: 'overload', label: 'Pull', unit: 'G', value: (sam) => sam.overload, better: 'high' },
		{ key: 'tvc', label: 'TVC', value: (sam) => (sam.thrustVectoring ? 'yes' : null), hint: 'Steers with its motor as well as its fins' },
		{ key: 'burn', label: 'Motor', unit: 's', value: (sam) => sam.burn, text: (sam) => sam.burn.toFixed(1), better: 'high', hint: 'Seconds of thrust' },
		{ key: 'tnt', label: 'Warhead', unit: 'kg TNT', value: (sam) => sam.tnt, text: (sam) => sam.tnt.toFixed(1), better: 'high' },
		{ key: 'fuse', label: 'Fuse', unit: 'm', value: (sam) => sam.fuse || null, text: (sam) => `${+sam.fuse.toFixed(1)}`, better: 'high', hint: 'Passing this close sets it off. A dash means it has to touch.' },
		{ key: 'active', label: 'Seeker on', unit: 'km', value: (sam) => sam.view?.radar?.activates || null, text: (sam) => km(sam.view!.radar!.activates), better: 'high', hint: 'Distance to the jet at which its own radar switches on' },
		{ key: 'mass', label: 'Mass', unit: 'kg', value: (sam) => sam.mass, text: (sam) => sam.mass.toFixed(0) }
	];
</script>

<svelte:head>
	<title>SAMs | ThunderView</title>
	<meta name="description" content="War Thunder surface-to-air missiles compared: reach, time to hit, pull, warhead, motor and fuse." />
</svelte:head>

{#snippet carriersCell(sam: Row)}<Carriers units={sam.carriers} />{/snippet}
{#snippet glyphCell(sam: Row)}<Glyph shapes={[inKm(outline(envelopeFor(sam), CEILING))]} jet={spot} inside={time(sam) !== null} />{/snippet}

<div class="toolbar">
	<h1>SAMs</h1>
	<input class="field" type="search" placeholder="Find a missile or vehicle" aria-label="Find a missile or vehicle" bind:value={view.search} />
	<NationFilter bind:hidden={view.hide} />
	<BrRange bind:from={view.from} bind:to={view.to} />
	<span class="count num">{listed.length} of {data.sams.length}</span>
</div>

<div class="split">
	<CompareTable rows={listed} {columns} sort={{ key: 'range', descending: true }} caption="Surface-to-air missiles" bind:picks={view.picks} bind:hovered />
	<div class="panel">
		<PickBar {picked} bind:picks={view.picks} bind:only={view.only} />
		<Stage
			label="What the picked missiles reach, cut open down the middle"
			cut="side"
			{extent}
			{height}
			{solids}
			{trails}
			{length}
			{pace}
			jet={spot}
			away={heading === 1}
			caption="{km(jet.distance)} km, {Math.round(jet.altitude).toLocaleString('en')} m"
			onmove={move}
		>
			{#snippet controls()}
				<Choice label="Your jet" options={[{ value: 'in', label: 'Jet flying in' }, { value: 'hover', label: 'Hovering' }, { value: 'out', label: 'Flying away' }]} bind:value={view.heading} />
			{/snippet}
		</Stage>
		<p class="key"><i></i>hits a jet flying in <i class="inner"></i>hits a jet flying away</p>
		<SpeedChart lines={flights.map(({ row, colour, shot }) => ({ name: row.name, colour, samples: shot.samples, hit: shot.hits }))} title="Speed on the way to your jet, m/s" />
	</div>
</div>

<style>
	.key {
		display: flex;
		align-items: center;
		gap: 6px;
		color: var(--ink-2);
	}
	i {
		width: 22px;
		height: 12px;
		border: 2px solid var(--ink-2);
		background: rgb(var(--heat) / 0.08);
	}
	.inner {
		margin-left: 12px;
		border-style: dashed;
		background: rgb(var(--heat) / 0.3);
	}
</style>
