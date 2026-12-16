<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { km } from '#lib/model/labels.ts';
	import { detectionRange } from '#lib/model/radar.ts';
	import SeekerCard from '#lib/charts/SeekerCard.svelte';
	import SpeedChart from '#lib/charts/SpeedChart.svelte';
	import TurnChart from '#lib/charts/TurnChart.svelte';
	import Carriers from '#lib/compare/Carriers.svelte';
	import CompareTable, { type Column } from '#lib/compare/CompareTable.svelte';
	import { fielded, matches } from '#lib/compare/filter.ts';
	import PickBar from '#lib/compare/PickBar.svelte';
	import { pickedRows } from '#lib/compare/picks.ts';
	import { markEvery, runLane, targetSpeed, turnCircle, type Lane, type Setup, type Target } from '#lib/race/race.ts';
	import Track from '#lib/race/Track.svelte';
	import { gridStep } from '#lib/scene/solids.ts';
	import { atmosphere } from '#lib/sim/atmosphere.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { TOP_RANK } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import { everyFrame, prefersStill } from '#lib/ui/frames.ts';
	import NationFilter from '#lib/ui/NationFilter.svelte';
	import Slider from '#lib/ui/Slider.svelte';

	let { data } = $props();
	type Row = (typeof data.missiles)[number];

	const view = query({
		search: '', hide: [] as string[], from: 0, to: TOP_RANK, kind: 'all', only: 'no',
		picks: ['aim-120a', 'r-77', 'mica-em', 'r-27er'],
		altitude: 5000, target: 'towards' as string, distance: 25, mach: 0.9
	});
	let hovered = $state<string>();

	const listed = $derived(
		data.missiles.flatMap((missile) => {
			const carriers = fielded(missile.carriers, view.hide, view.from, view.to);
			const heat = missile.seeker === 'ir';
			if (!carriers.length || (view.kind !== 'all' && heat !== (view.kind === 'heat')) || !matches(view.search, missile.name, missile.guidance, ...carriers.map(({ name }) => name))) return [];
			return view.only === 'yes' && !view.picks.includes(missile.id) ? [] : [{ ...missile, carriers }];
		})
	);
	const picked = $derived(pickedRows(data.missiles, view.picks));
	const level = $derived(data.altitudes.indexOf(view.altitude));

	// The race to the target.
	const setup = $derived<Setup>({ altitude: view.altitude, mach: view.mach, target: view.target as Target, targetMach: 0.9, distance: view.distance * 1000 });
	const lanes = $derived(picked.map(({ row, colour }) => ({ colour, lane: runLane({ ...row, zones: [] }, setup) })));
	const runs = $derived(lanes.map(({ lane }) => lane));
	const target = $derived(setup.target === 'none' ? null : { start: setup.distance, speed: targetSpeed(setup) });
	const longest = $derived(Math.max(1000, target?.start ?? 0, ...runs.map(({ end }) => end)) * 1.02);
	const fastest = $derived(Math.max(1, ...runs.map(({ flight }) => flight.topSpeed)));
	const finish = $derived(Math.max(1, ...runs.map(({ time }) => time)));
	const pace = $derived(Math.max(1, finish / 8));
	let clock = $state(0);
	$effect(() => {
		if (prefersStill()) {
			clock = finish;
			return;
		}
		return everyFrame((seconds) => {
			clock = clock > finish + 1.5 * pace ? 0 : clock + seconds * pace;
		});
	});
	const result = (lane: Lane) => (setup.target === 'none' ? `${km(lane.end)} km` : lane.hit ? `${lane.time.toFixed(1)} s` : 'misses');
	const ticks = $derived.by(() => {
		const step = gridStep(longest, 6);
		return Array.from({ length: Math.floor(longest / step) + 1 }, (_, i) => i * step);
	});
	/** One speed for all, so that the circles compare the pull alone. */
	const TURN_MACH = 2;
	const turns = $derived(picked.map(({ row, colour }) => ({ name: row.name, colour, ...turnCircle(row.overload, TURN_MACH * atmosphere(view.altitude).sound) })));
	const sight = (row: Row) => (row.view?.heat ? Math.max(row.view.heat.rear, row.view.heat.allAspect) : row.view?.radar ? detectionRange(row.view.radar, 5) : 0);
	const farthest = $derived(Math.max(1, ...picked.map(({ row }) => sight(row))));
	const widest = $derived(Math.max(1, ...picked.map(({ row }) => row.fuse)));

	const lowest = (row: Row) => Math.min(...row.carriers.map(({ br }) => br));
	const about = (row: Row, metres: number) => `${row.simulated ? '~' : ''}${km(metres)}`;
	const flares = (row: Row) => {
		const heat = row.view?.heat;
		if (!heat) return null;
		return heat.imaging ? 'imaging' : [heat.gate ? `gate ${heat.gate}°` : '', heat.twoColour ? 'two-colour' : ''].filter(Boolean).join(', ') || null;
	};
	const columns: Column<Row>[] = $derived([
		{ key: 'name', label: 'Missile', value: (row) => row.name },
		{ key: 'carriers', label: 'Carried by', value: (row) => row.carriers.length, cell: carriersCell },
		{ key: 'br', label: 'BR', value: lowest, text: (row) => formatBr(lowest(row)), hint: 'Lowest battle rating that carries it' },
		{ key: 'guidance', label: 'Guidance', value: (row) => row.guidance, hint: 'IR: heat seeker. SARH: follows the launching jet’s radar. ARH: own radar. IOG: inertial. DL: datalink.' },
		{ key: 'overload', label: 'Pull', unit: 'G', value: (row) => row.overload, better: 'high', hint: 'Limit in the game files' },
		{ key: 'tvc', label: 'TVC', value: (row) => (row.thrustVectoring ? 'yes' : null), hint: 'Steers with its motor as well as its fins' },
		{ key: 'delay', label: 'Steers after', unit: 's', value: (row) => row.steerDelay, text: (row) => row.steerDelay.toFixed(2), better: 'low', hint: 'Seconds of straight flight after launch' },
		{ key: 'burn', label: 'Motor', unit: 's', value: (row) => row.burn, text: (row) => row.burn.toFixed(1), better: 'high', hint: 'Seconds of thrust' },
		{ key: 'tnt', label: 'Warhead', unit: 'kg TNT', value: (row) => row.tnt, text: (row) => row.tnt.toFixed(1), better: 'high' },
		{ key: 'fuse', label: 'Fuse', unit: 'm', value: (row) => row.fuse || null, text: (row) => `${+row.fuse.toFixed(1)}`, better: 'high', hint: 'Passing this close sets it off' },
		{ key: 'head', label: 'Head-on', unit: 'km', value: (row) => row.ranges[level].head, text: (row) => about(row, row.ranges[level].head), better: 'high', hint: 'Farthest launch at a jet flying at you, both at Mach 0.9, at the altitude picked. From the launch tables in the game files; ~ marks a simulated figure.' },
		{ key: 'tail', label: 'Chasing', unit: 'km', value: (row) => row.ranges[level].tail, text: (row) => about(row, row.ranges[level].tail), better: 'high', hint: 'Farthest launch at a jet flying away' },
		{ key: 'lock', label: 'Seeker', unit: 'km', value: (row) => sight(row) || null, text: (row) => km(sight(row)), better: 'high', hint: 'How far the seeker sees: a jet’s exhaust from behind, or a 5 m² target on radar' },
		{ key: 'aspect', label: 'All-aspect', unit: 'km', value: (row) => row.view?.heat?.allAspect || null, text: (row) => km(row.view!.heat!.allAspect), better: 'high', hint: 'Heat-seeker lock range from any side. A dash means it needs to see the exhaust.' },
		{ key: 'active', label: 'Goes active', unit: 'km', value: (row) => row.view?.radar?.activates || null, text: (row) => km(row.view!.radar!.activates), better: 'high', hint: 'Distance to the target at which its own radar switches on' },
		{ key: 'angle', label: 'Off-nose', unit: '°', value: (row) => row.view?.lockAngle ?? null, better: 'high', hint: 'How far off the nose it can lock before launch' },
		{ key: 'flares', label: 'Against flares', value: flares, hint: 'Imaging seekers see a shape. A gate ignores heat outside a narrow cone. Two-colour seekers tell flares from engines.' },
		{ key: 'gimbal', label: 'Gimbal', unit: '°', value: (row) => row.view?.gimbal ?? null, better: 'high', hint: 'How far the seeker turns in flight' },
		{ key: 'rate', label: 'Track', unit: '°/s', value: (row) => row.view?.rate ?? null, better: 'high', hint: 'Fastest the seeker follows a target' },
		{ key: 'mass', label: 'Mass', unit: 'kg', value: (row) => row.mass, text: (row) => row.mass.toFixed(0), better: 'low' }
	]);
	const LINEUPS = [
		{ label: 'Dogfight', distance: 4, target: 'away', picks: ['aim-9l', 'r-73', 'aim-9x-2', 'python-4', 'iris-t'] },
		{ label: 'Long range', distance: 25, target: 'towards', picks: ['aim-120a', 'r-77', 'mica-em', 'r-27er', 'aim-54a'] }
	];
</script>

<svelte:head>
	<title>Air-to-air missiles | ThunderView</title>
	<meta name="description" content="War Thunder air-to-air missiles compared: pull, range, motor, seeker, warhead and fuse." />
</svelte:head>

{#snippet carriersCell(row: Row)}<Carriers units={row.carriers} show={1} />{/snippet}

<div class="toolbar">
	<h1>Air-to-air missiles</h1>
	<input class="field" type="search" placeholder="Find a missile or jet" aria-label="Find a missile or jet" bind:value={view.search} />
	<NationFilter bind:hidden={view.hide} />
	<BrRange bind:from={view.from} bind:to={view.to} />
	<Choice label="Seeker" options={[{ value: 'all', label: 'All' }, { value: 'heat', label: 'Heat' }, { value: 'radar', label: 'Radar' }]} bind:value={view.kind} />
	<span>Altitude</span>
	<Choice label="Altitude" options={data.altitudes.map((value) => ({ value, label: `${value / 1000} km` }))} bind:value={view.altitude} />
	<span class="count num">{listed.length} of {data.missiles.length}</span>
</div>

<div class="split">
	<CompareTable rows={listed} {columns} sort={{ key: 'overload', descending: true }} caption="Air-to-air missiles" bind:picks={view.picks} bind:hovered />
	<div class="panel">
		<div class="toolbar">
			<PickBar {picked} bind:picks={view.picks} bind:only={view.only} />
			{#each LINEUPS as lineup (lineup.label)}
				<button type="button" class="button" onclick={() => { view.picks = [...lineup.picks]; view.distance = lineup.distance; view.target = lineup.target; }}>{lineup.label}</button>
			{/each}
		</div>
		<section>
			<div class="toolbar">
				<h2>Race to the target</h2>
				<Choice label="Target" options={[{ value: 'towards', label: 'Closing' }, { value: 'away', label: 'Running' }, { value: 'none', label: 'No target' }]} bind:value={view.target} />
				{#if view.target !== 'none'}<div class="slider"><Slider label="Distance" bind:value={view.distance} min={1} max={80} text="{view.distance} km" /></div>{/if}
				<div class="slider"><Slider label="Launch speed" bind:value={view.mach} min={0.4} max={2} step={0.1} text="Mach {view.mach.toFixed(1)}" /></div>
			</div>
			{#each lanes as { lane, colour } (lane.missile.id)}
				<div class="lane">
					<span class="name"><i style:background={colour}></i>{lane.missile.name}</span>
					<Track {lane} {clock} {longest} {fastest} {target} every={markEvery(runs)} />
					<b class="num">{result(lane)}</b>
				</div>
			{/each}
			<div class="lane axis num"><span></span><span class="ticks">{#each ticks as tick (tick)}<small style:left="{(tick / longest) * 100}%">{tick / 1000}{tick ? '' : ' km'}</small>{/each}</span><span></span></div>
			<p class="key"><i class="dot hot"></i>motor burning <i class="dot"></i>coasting, one mark every {markEvery(runs)} s <i class="bar"></i>own radar on</p>
		</section>
		<div class="pair">
			<SpeedChart lines={lanes.map(({ lane, colour }) => ({ name: lane.missile.name, colour, samples: lane.samples, hit: lane.hit }))} />
			<section>
				<h2>Turn at the pull limit <small>all at Mach {TURN_MACH}: radius, seconds to turn around</small></h2>
				<TurnChart {turns} />
			</section>
		</div>
		<section>
			<h2>Seeker, fuse and warhead <small>dashed: before launch. Filled: any side. Pale: from behind, or radar</small></h2>
			<div class="cards">
				{#each picked as { row, colour } (row.id)}<SeekerCard name={row.name} {colour} view={row.view} fuse={row.fuse} tnt={row.tnt} {farthest} {widest} />{/each}
			</div>
		</section>
	</div>
</div>

<style>
	.panel .toolbar {
		margin: 0 0 4px;
	}
	.slider {
		flex: 1;
		max-width: 190px;
	}
	.lane {
		display: grid;
		grid-template-columns: 110px minmax(0, 1fr) 52px;
		align-items: center;
		border-top: 1px solid var(--line);
	}
	.lane b {
		text-align: right;
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
		font-stretch: 88%;
	}
	.name i {
		display: inline-block;
		width: 9px;
		height: 9px;
		margin-right: 5px;
	}
	.axis {
		height: 18px;
	}
	.ticks {
		position: relative;
		height: 16px;
		margin: 0 14px;
	}
	.ticks small {
		position: absolute;
		translate: -50%;
		color: var(--ink-3);
		font-size: 11px;
		white-space: nowrap;
	}
	.key {
		display: flex;
		align-items: center;
		gap: 5px;
		color: var(--ink-2);
		font-size: 12px;
	}
	.dot {
		width: 8px;
		height: 8px;
		margin-left: 10px;
		border-radius: 50%;
		background: rgb(var(--heat) / 0.7);
	}
	.hot {
		margin-left: 0;
		background: var(--threat);
	}
	.bar {
		width: 3px;
		height: 13px;
		margin-left: 10px;
		background: var(--night);
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
		gap: 10px;
	}
	h2 small {
		color: var(--ink-3);
		font-weight: 400;
		font-size: 12px;
	}
	.cards {
		display: flex;
		gap: 6px;
		overflow-x: auto;
	}
</style>
