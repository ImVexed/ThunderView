<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { km } from '#lib/model/labels.ts';
	import Glyph from '#lib/charts/Glyph.svelte';
	import Carriers from '#lib/compare/Carriers.svelte';
	import CompareTable, { type Column } from '#lib/compare/CompareTable.svelte';
	import { fielded, matches } from '#lib/compare/filter.ts';
	import PickBar from '#lib/compare/PickBar.svelte';
	import { pickedRows } from '#lib/compare/picks.ts';
	import { look, TARGET_SIZES } from '#lib/radar/see.ts';
	import SightCell from '#lib/radar/SightCell.svelte';
	import { beamProfile, type Point, type Point3, type Solid } from '#lib/scene/solids.ts';
	import Stage from '#lib/scene/Stage.svelte';
	import { atmosphere } from '#lib/sim/atmosphere.ts';
	import { CEILING, JET_MACH, outline, reachAt, shoot, type Heading } from '#lib/sim/reach.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { TOP_RANK } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import NationFilter from '#lib/ui/NationFilter.svelte';

	let { data } = $props();
	type System = (typeof data.systems)[number];

	const view = query({ search: '', hide: [] as string[], from: 0, to: TOP_RANK, picks: [] as string[], only: 'no', way: 'in', show: 'both', arms: 'all', size: 5 });
	const heading = $derived<Exclude<Heading, 0>>(view.way === 'out' ? 1 : -1);
	let hovered = $state<string>();
	/** Where the target was put, in kilometres around the launcher. */
	let put = $state.raw<Point3>([14, 5, 3]);
	let dragging = $state(false);
	/** How far out and up the target was when last let go, so that the scale holds still during a drag. */
	let held = $state.raw({ away: 14, up: 5 });
	$effect(() => {
		if (!dragging) held = { away: Math.hypot(put[0], put[2]), up: put[1] };
	});

	const rowOf = (system: System, at: { distance: number; altitude: number }) => {
		const shot = system.sam && shoot(system.sam.flight, system.sam.maxRange, at, heading);
		return { ...system, look: system.radar && look(system.radar, { ...at, rcs: view.size }), time: shot?.hits ? shot.time : null };
	};
	type Row = ReturnType<typeof rowOf>;

	const systems = $derived(
		data.systems.flatMap((system) => {
			const carriers = fielded(system.carriers, view.hide, view.from, view.to);
			if (!carriers.length || (view.arms !== 'all' && !!system.sam !== (view.arms === 'missiles'))) return [];
			if (!matches(view.search, system.sam?.name ?? '', system.sam?.guidance ?? '', system.radar?.name ?? '', ...carriers.map(({ name }) => name))) return [];
			return view.only === 'yes' && !view.picks.includes(system.id) ? [] : [{ ...system, carriers }];
		})
	);
	/** Nothing is picked at first, so the scene shows the row under the pointer, or a common one. */
	const OPENING = '95ya6.su_1rs1';
	const chosen = $derived(pickedRows(data.systems, view.picks));
	const opening = $derived(systems.find(({ id }) => id === OPENING) ?? systems[0]);
	const pointed = $derived(data.systems.find(({ id }) => id === hovered && !view.picks.includes(id)));
	const preview = $derived(pointed ?? (chosen.length ? undefined : opening));
	const shown = $derived([...chosen, ...(preview ? [{ row: preview, colour: chosen.length ? 'var(--ink-2)' : 'var(--s1)' }] : [])]);

	const radarReach = (system: System) => (system.radar ? look(system.radar, { distance: 1, altitude: 1, rcs: view.size }).range / 1000 : 0);
	const scaled = $derived(chosen.length ? chosen.map(({ row }) => row) : preview ? [preview] : []);
	const widthOf = (system: System) => Math.max(view.show === 'radar' ? 0 : (system.sam?.maxRange ?? 0) / 1000, view.show === 'missile' ? 0 : radarReach(system));
	const extent = $derived(Math.max(5, held.away * 1.04, ...scaled.map((system) => widthOf(system) * 1.06)));
	const height = $derived(Math.min(CEILING / 1000, Math.max(extent * 0.9, held.up * 1.04)));
	const spot = $derived({ distance: Math.hypot(put[0], put[2]) * 1000, altitude: put[1] * 1000 });
	const rows = $derived(systems.map((system) => rowOf(system, spot)));

	const inKm = (points: [number, number][]) => points.map(([x, y]): Point => [x / 1000, y / 1000]);
	const reachOf = (system: System) => system.sam && (heading === 1 ? system.sam.running : system.sam.incoming);
	const beamOf = (system: System, ceiling: number) => beamProfile(system.radar!.patterns[0].elevation, radarReach(system), ceiling);
	const solids = $derived(
		shown.flatMap(({ row, colour }): Solid[] => {
			const reach = view.show !== 'radar' && reachOf(row);
			const beam = view.show !== 'missile' && row.radar && beamOf(row, height);
			return [...(beam ? [{ kind: 'dome' as const, profile: beam, colour, skin: view.show === 'radar' ? 0.08 : 0.025, face: view.show === 'radar' ? 0.18 : 0.05, dashed: true }] : []), ...(reach ? [{ kind: 'dome' as const, profile: inKm(outline(reach, height * 1000)), colour, skin: 0.09, face: 0.26 }] : [])];
		})
	);
	const sweeps = $derived(
		view.show === 'missile' ? [] : shown.flatMap(({ row, colour }) => (row.radar ? [{ colour, profile: beamOf(row, height), half: row.radar.patterns[0].halfAzimuth, period: row.radar.patterns[0].sweep }] : []))
	);
	const STEP = 0.1;
	const flights = $derived(
		shown.flatMap(({ row, colour }) => {
			if (!row.sam) return [];
			const shot = shoot(row.sam.flight, row.sam.maxRange, spot, heading, { step: 0.02, sampleEvery: STEP });
			return shot.hits ? [{ id: row.id, colour, shot }] : [];
		})
	);
	const trails = $derived(view.show === 'radar' ? [] : flights.map(({ colour, shot }) => ({ colour, step: STEP, path: shot.samples.map(({ x, y }): Point => [x / 1000, y / 1000]) })));
	const target = $derived({ at: put, heading: [(heading * put[0] * 1000) / spot.distance, (heading * put[2] * 1000) / spot.distance] as [number, number], speed: (JET_MACH * atmosphere(spot.altitude).sound) / 1000 });
	const readout = $derived(shown.map(({ row, colour }) => ({ colour, row: rowOf(row, spot), arrival: flights.find(({ id }) => id === row.id)?.shot.samples.at(-1)?.speed })));

	function move([x, y, z]: Point3) {
		const away = Math.max(0.01, Math.hypot(x, z));
		const share = Math.max(0.3, Math.min(extent * 0.97, away)) / away;
		put = [x * share, Math.max(0.03, Math.min(CEILING / 1000, height, y)), z * share];
	}

	const ORDER = { seen: 0, above: 1, below: 2, aside: 3, far: 4 };
	const lowest = (row: Row) => Math.min(...row.carriers.map(({ br }) => br));
	const round = (metres: number | null | undefined) => (metres ? km(metres) : '–');
	const pattern = (row: Row) => row.radar?.patterns[0];
	const columns: Column<Row>[] = $derived([
		{ key: 'vehicle', label: 'Vehicle', value: (row) => row.carriers[0].name, cell: carriersCell },
		{ key: 'br', label: 'BR', value: lowest, text: (row) => formatBr(lowest(row)), hint: 'Lowest battle rating that fields it' },

		{ key: 'name', group: 'Missile', label: 'Name', value: (row) => row.sam?.name ?? null },
		{ key: 'guidance', group: 'Missile', label: 'Guidance', value: (row) => row.sam?.guidance ?? null, hint: 'IR: heat seeker. ARH: own radar. SACLOS: steered by the launcher. Beam: rides a laser or radar beam. IOG: inertial. DL: datalink.' },
		{ key: 'range', group: 'Missile', label: 'Range', unit: 'km', value: (row) => row.sam?.maxRange ?? null, text: (row) => round(row.sam?.maxRange), better: 'high', hint: 'Range limit in the game files' },
		{ key: 'running', group: 'Missile', label: 'Chasing', unit: 'km', value: (row) => (row.sam && Math.round(reachAt(row.sam.running, spot.altitude))) || null, text: (row) => round(reachAt(row.sam!.running, spot.altitude)), better: 'high', hint: 'How close a jet at the target’s altitude, flying away at Mach 0.9, has to be at launch. Simulated.' },
		{ key: 'speed', group: 'Missile', label: 'Top speed', unit: 'm/s', value: (row) => row.sam?.topSpeed ?? null, better: 'high', hint: 'Simulated on a shot at seven tenths of its range' },
		{ key: 'overload', group: 'Missile', label: 'Pull', unit: 'G', value: (row) => row.sam?.overload ?? null, better: 'high', hint: 'Limit in the game files' },
		{ key: 'tvc', group: 'Missile', label: 'TVC', value: (row) => (row.sam?.thrustVectoring ? 'yes' : null), hint: 'Steers with its motor as well as its fins' },
		{ key: 'burn', group: 'Missile', label: 'Motor', unit: 's', value: (row) => row.sam?.burn ?? null, text: (row) => row.sam!.burn.toFixed(1), better: 'high', hint: 'Seconds of thrust' },
		{ key: 'tnt', group: 'Missile', label: 'Warhead', unit: 'kg TNT', value: (row) => row.sam?.tnt ?? null, text: (row) => row.sam!.tnt.toFixed(1), better: 'high' },
		{ key: 'fuse', group: 'Missile', label: 'Fuse', unit: 'm', value: (row) => row.sam?.fuse || null, text: (row) => `${+row.sam!.fuse.toFixed(1)}`, better: 'high', hint: 'Passing this close sets it off. A dash means it has to touch.' },
		{ key: 'active', group: 'Missile', label: 'Goes active', unit: 'km', value: (row) => row.sam?.view?.radar?.activates || null, text: (row) => round(row.sam!.view!.radar!.activates), better: 'high', hint: 'Distance to the target at which its own radar switches on' },

		{ key: 'radar', group: 'Radar', label: 'Name', value: (row) => row.radar?.name ?? null },
		{ key: 'sees', group: 'Radar', label: 'Sees at', unit: 'km', value: (row) => row.look?.range ?? null, text: (row) => round(row.look?.range), better: 'high', hint: 'Farthest distance at which it finds a target of the size picked above' },
		{ key: 'high', group: 'Radar', label: 'Beam top', unit: '°', value: (row) => (row.radar ? Math.round(pattern(row)!.elevation[1]) : null), better: 'high', hint: 'Highest elevation the search covers. Fly above it and the search radar is blind.' },
		{ key: 'refresh', group: 'Radar', label: 'Looks every', unit: 's', value: (row) => pattern(row)?.refresh ?? null, text: (row) => pattern(row)!.refresh.toFixed(1), better: 'low', hint: 'Seconds between two looks at the same spot' },
		{ key: 'clutter', group: 'Radar', label: 'Low targets', value: (row) => (row.radar?.beam.lookDown ? 'yes' : null), hint: 'Filters out the ground, so it finds jets flying low' },
		{ key: 'track', group: 'Radar', label: 'Tracks', unit: 'km', value: (row) => row.radar?.track?.range ?? null, text: (row) => round(row.radar?.track?.range), better: 'high', hint: 'Range of the tracking radar, which sets off a warning receiver' },
		{ key: 'optical', group: 'Radar', label: 'Optical', unit: 'km', value: (row) => row.radar?.optical || null, text: (row) => round(row.radar?.optical), better: 'high', hint: 'Range of the optical or infrared tracker, which gives no warning' },
		{ key: 'passive', group: 'Radar', label: 'Silent', value: (row) => (row.radar?.passive ? 'yes' : null), hint: 'Searches by heat, so warning receivers stay quiet' },

		{ key: 'glyph', group: 'Target in the 3D view', label: 'Side view', value: (row) => row.time, cell: glyphCell, hint: 'Filled: what the missile reaches. Line: what the radar sees. The dot is the target, filled when the missile can hit it.' },
		{ key: 'sight', group: 'Target in the 3D view', label: 'Radar', value: (row) => (row.look ? ORDER[row.look.sight] : null), cell: sightCell },
		{ key: 'time', group: 'Target in the 3D view', label: 'Hit after', unit: 's', value: (row) => row.time, text: (row) => row.time!.toFixed(1), better: 'low', hint: 'Seconds from launch until the missile hits the target. Simulated.' }
	]);
</script>

<svelte:head>
	<title>Air defence | ThunderView</title>
	<meta name="description" content="War Thunder surface-to-air missiles and anti-air radars compared: reach, beam, time to hit, pull, warhead, motor and fuse." />
</svelte:head>

{#snippet carriersCell(row: Row)}<Carriers units={row.carriers} show={1} />{/snippet}
{#snippet glyphCell(row: Row)}
	{@const reach = reachOf(row)}
	<Glyph reach={reach ? inKm(outline(reach, CEILING)) : null} beam={row.radar ? beamOf(row, CEILING / 1000) : null} target={[spot.distance / 1000, spot.altitude / 1000]} inside={row.time !== null} />
{/snippet}
{#snippet sightCell(row: Row)}{#if row.look}<SightCell sight={row.look.sight} />{:else}<span class="none">No radar</span>{/if}{/snippet}

<div class="toolbar">
	<h1>Air defence</h1>
	<input class="field" type="search" placeholder="Find a vehicle, missile or radar" aria-label="Find a vehicle, missile or radar" bind:value={view.search} />
	<NationFilter bind:hidden={view.hide} />
	<BrRange bind:from={view.from} bind:to={view.to} />
	<Choice label="Weapon" options={[{ value: 'all', label: 'All' }, { value: 'missiles', label: 'Missiles' }, { value: 'guns', label: 'Guns only' }]} bind:value={view.arms} />
	<span class="count num">{rows.length} of {data.systems.length}</span>
</div>

<div class="split wide">
	<CompareTable {rows} {columns} sort={{ key: 'range', descending: true }} caption="Anti-air missiles and radars" bind:picks={view.picks} bind:hovered />
	<div class="panel">
		<PickBar picked={chosen} bind:picks={view.picks} bind:only={view.only} showing={preview?.name} />
		<Stage
			label="What the missiles reach and the radars see around the launcher"
			home="launcher"
			{extent}
			{height}
			{solids}
			{sweeps}
			{trails}
			{target}
			caption="{km(spot.distance)} km, {Math.round(spot.altitude).toLocaleString('en')} m"
			onmove={move}
			bind:dragging
		>
			{#snippet controls()}
				<Choice label="Show" options={[{ value: 'both', label: 'Both' }, { value: 'missile', label: 'Missile' }, { value: 'radar', label: 'Radar' }]} bind:value={view.show} />
				<Choice label="Target" options={[{ value: 'in', label: 'Target flies in' }, { value: 'out', label: 'Flies away' }]} bind:value={view.way} />
			{/snippet}
		</Stage>
		<div class="toolbar key">
			<span><i></i>missile reaches</span>
			<span><i class="beam"></i>radar sees a target of</span>
			<Choice label="Target size" options={TARGET_SIZES} bind:value={view.size} />
		</div>
		<div class="readout">
			<table class="num">
				<thead><tr><th></th><th>Radar</th><th>Missile hits after</th><th>Speed at the hit</th></tr></thead>
				<tbody>
					{#each readout as { row, colour, arrival } (row.id)}
						<tr>
							<th><i style:background={colour}></i>{row.name}</th>
							<td>{@render sightCell(row)}</td>
							<td>{row.sam ? (row.time === null ? 'Out of reach' : `${row.time.toFixed(1)} s`) : 'Guns only'}</td>
							<td>{arrival ? `${Math.round(arrival)} m/s` : '–'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</div>

<style>
	.key {
		margin: 0;
		color: var(--ink-2);
	}
	.key span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.key i {
		width: 22px;
		height: 12px;
		border: 2px solid var(--ink-2);
		background: rgb(var(--heat) / 0.3);
	}
	.key .beam {
		border-style: dashed;
		background: rgb(var(--heat) / 0.06);
	}
	.none {
		color: var(--ink-3);
	}
	.readout {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		white-space: nowrap;
	}
	th,
	td {
		padding: 3px 10px 3px 0;
		border-bottom: 1px solid var(--line);
		text-align: left;
		font-weight: 400;
	}
	thead th {
		color: var(--ink-3);
		font-size: 12px;
	}
	tbody th {
		font-weight: 620;
	}
	tbody i {
		display: inline-block;
		width: 11px;
		height: 11px;
		margin-right: 7px;
		border-radius: 2px;
	}
</style>
