<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { km } from '#lib/model/labels.ts';
	import { detectionRange } from '#lib/model/radar.ts';
	import type { SeekerView } from '#lib/model/types.ts';
	import SpeedChart from '#lib/charts/SpeedChart.svelte';
	import TurnChart from '#lib/charts/TurnChart.svelte';
	import Carriers from '#lib/compare/Carriers.svelte';
	import CompareTable, { type Column } from '#lib/compare/CompareTable.svelte';
	import { fielded, matches } from '#lib/compare/filter.ts';
	import PickBar from '#lib/compare/PickBar.svelte';
	import { pickedRows } from '#lib/compare/picks.ts';
	import RowMap from '#lib/compare/RowMap.svelte';
	import LaunchChart from '#lib/missiles/LaunchChart.svelte';
	import { levelShot, turnCircle } from '#lib/missiles/shot.ts';
	import { lockAhead } from '#lib/radar/see.ts';
	import SightCell from '#lib/radar/SightCell.svelte';
	import { Placing } from '#lib/scene/placing.svelte.ts';
	import type { Point3, Solid } from '#lib/scene/solids.ts';
	import Stage from '#lib/scene/Stage.svelte';
	import { DOGFIGHT, LONG_RANGE } from '#lib/scene/standoff.ts';
	import { atmosphere } from '#lib/sim/atmosphere.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { TOP_RANK } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import NationFilter from '#lib/ui/NationFilter.svelte';
	import Slider from '#lib/ui/Slider.svelte';

	let { data } = $props();
	type Row = (typeof data.missiles)[number];

	const view = query({
		search: '', hide: [] as string[], from: 0, to: TOP_RANK, kind: 'all', only: 'no',
		picks: ['aim-120a', 'r-77', 'mica-em', 'r-27er'],
		altitude: 5000, mach: 0.9, x: 'head', y: 'overload', flies: 'straight', way: 'in'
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

	const choose = (evading: boolean, range: Row['ranges'][number]) => (evading ? { closing: range.evadingHead, running: range.evadingTail } : { closing: range.head, running: range.tail });
	const reaches = $derived(
		picked.map(({ row, colour }) => {
			const ranges = row.ranges.map((range) => choose(view.flies === 'evades', range));
			return { name: row.name, colour, closing: ranges.map(({ closing }) => closing), running: ranges.map(({ running }) => running) };
		})
	);
	const unlisted = $derived(reaches.filter(({ closing, running }) => ![...closing, ...running].some(Boolean)).map(({ name }) => name));
	const speeds = $derived(picked.map(({ row, colour }) => ({ name: row.name, colour, samples: levelShot({ ...row, zones: [] }, view.altitude, view.mach), hit: false })));
	/** All circles are drawn at one speed, so that only the pull limit differs. */
	const TURN_MACH = 2;
	const turns = $derived(picked.map(({ row, colour }) => ({ name: row.name, colour, ...turnCircle(row.overload, TURN_MACH * atmosphere(view.altitude).sound) })));
	const sight = (row: Row) => (row.view?.heat ? Math.max(row.view.heat.rear, row.view.heat.allAspect) : row.view?.radar ? detectionRange(row.view.radar, 5) : 0);

	// What the seekers see before launch.
	const TARGET_RCS = 5;
	const target = new Placing(() => (picked.some(({ row }) => row.seeker !== 'ir') ? LONG_RANGE : DOGFIGHT));
	const at = $derived(target.at);
	const closing = $derived(view.way === 'in');
	const lockOf = (seeker: SeekerView, [ahead, above, aside]: Point3) => lockAhead(seeker, { ahead: ahead * 1000, above: above * 1000, aside: aside * 1000, rcs: TARGET_RCS, closing });
	const seekers = $derived(picked.flatMap(({ row, colour }) => (row.view ? [{ name: row.name, id: row.id, colour, view: row.view, range: lockOf(row.view, at).range / 1000 }] : [])));
	const extent = $derived(Math.max(Math.hypot(...target.settled), ...seekers.map(({ range }) => range)) * 1.05);
	const solids = $derived(seekers.filter(({ range }) => range > 0).toSorted((a, b) => b.range - a.range).map(({ colour, view: { lockAngle }, range }): Solid => ({ kind: 'cone', half: lockAngle, range, colour, skin: 0.08, face: 0.16 })));
	const rivals = $derived(picked.filter(({ row }) => row.jet).slice(0, 2).map(({ row }) => row));
	const duel = $derived(rivals.length ? `/radar/?a=${rivals[0].jet}&am=${rivals[0].id}&b=${rivals.at(-1)!.jet}&bm=${rivals.at(-1)!.id}` : null);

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
		{ key: 'br', label: 'BR', value: lowest, text: (row) => formatBr(lowest(row)), hint: 'Lowest battle rating of the aircraft that carry it' },
		{ key: 'guidance', label: 'Guidance', value: (row) => row.guidance, hint: 'IR: heat seeker. SARH: follows the launching jet’s radar. ARH: own radar. IOG: inertial. DL: datalink.' },
		{ key: 'overload', label: 'Pull', unit: 'G', value: (row) => row.overload, better: 'high', hint: 'Limit in the game files' },
		{ key: 'tvc', label: 'TVC', value: (row) => (row.thrustVectoring ? 'yes' : null), hint: 'Steers with its motor as well as its fins' },
		{ key: 'delay', label: 'Steers after', unit: 's', value: (row) => row.steerDelay, text: (row) => row.steerDelay.toFixed(2), better: 'low', hint: 'Seconds of straight flight after launch' },
		{ key: 'burn', label: 'Motor', unit: 's', value: (row) => row.burn, text: (row) => row.burn.toFixed(1), better: 'high', hint: 'Seconds of thrust' },
		{ key: 'tnt', label: 'Warhead', unit: 'kg TNT', value: (row) => row.tnt, text: (row) => row.tnt.toFixed(1), better: 'high' },
		{ key: 'fuse', label: 'Fuse', unit: 'm', value: (row) => row.fuse || null, text: (row) => `${+row.fuse.toFixed(1)}`, better: 'high', hint: 'Distance from the target at which it explodes' },
		{ key: 'head', label: 'Head-on', unit: 'km', value: (row) => row.ranges[level].head, text: (row) => about(row, row.ranges[level].head), better: 'high', hint: 'Farthest launch at a jet flying at you, both at Mach 0.9, at the altitude picked. From the launch tables in the game files; ~ marks a simulated figure.' },
		{ key: 'tail', label: 'Chasing', unit: 'km', value: (row) => row.ranges[level].tail, text: (row) => about(row, row.ranges[level].tail), better: 'high', hint: 'Farthest launch at a jet flying away' },
		{ key: 'evading', label: 'Evading', unit: 'km', value: (row) => row.ranges[level].evadingHead || null, text: (row) => km(row.ranges[level].evadingHead), better: 'high', hint: 'Farthest launch at a jet that flies at you and then turns to evade, from the launch tables in the game files. A dash means that the files give no figure.' },
		{ key: 'lock', label: 'Seeker', unit: 'km', value: (row) => sight(row) || null, text: (row) => km(sight(row)), better: 'high', hint: 'How far the seeker sees: a jet’s exhaust from behind, or a 5 m² target on radar' },
		{ key: 'aspect', label: 'All-aspect', unit: 'km', value: (row) => row.view?.heat?.allAspect || null, text: (row) => km(row.view!.heat!.allAspect), better: 'high', hint: 'Heat-seeker lock range from any side. A dash means that it has to see the exhaust.' },
		{ key: 'active', label: 'Goes active', unit: 'km', value: (row) => row.view?.radar?.activates || null, text: (row) => km(row.view!.radar!.activates), better: 'high', hint: 'Distance to the target at which its own radar switches on' },
		{ key: 'angle', label: 'Off-nose', unit: '°', value: (row) => row.view?.lockAngle ?? null, better: 'high', hint: 'How far off the nose it can lock before launch' },
		{ key: 'flares', label: 'Against flares', value: flares, hint: 'Imaging seekers track a shape. A gate ignores heat outside a narrow cone. Two-colour seekers tell flares from engines.' },
		{ key: 'gimbal', label: 'Gimbal', unit: '°', value: (row) => row.view?.gimbal ?? null, better: 'high', hint: 'How far the seeker turns in flight' },
		{ key: 'rate', label: 'Track', unit: '°/s', value: (row) => row.view?.rate ?? null, better: 'high', hint: 'Highest rate at which the seeker can follow a target' },
		{ key: 'mass', label: 'Mass', unit: 'kg', value: (row) => row.mass, text: (row) => row.mass.toFixed(0), better: 'low' }
	]);
	const LINEUPS = [
		{ label: 'Dogfight', set: { kind: 'heat', x: 'tail', y: 'overload', way: 'out', picks: ['aim-9l', 'r-73', 'aim-9x-2', 'python-4', 'iris-t'] } },
		{ label: 'Long range', set: { kind: 'radar', x: 'head', y: 'overload', way: 'in', picks: ['aim-120a', 'r-77', 'mica-em', 'r-27er', 'aim-54a'] } }
	];
	const shapeOf = (row: Row) => ({ ir: 'circle', arh: 'square', sarh: 'triangle', antirad: 'triangle', command: 'triangle' } as const)[row.seeker];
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
				<button type="button" class="button" onclick={() => Object.assign(view, lineup.set, { only: 'no' })}>{lineup.label}</button>
			{/each}
			{#if duel}<a class="button" href={duel}>Fly {rivals.map(({ name }) => name).join(' against ')}</a>{/if}
		</div>
		<section>
			<RowMap rows={listed} {columns} bind:x={view.x} bind:y={view.y} bind:picks={view.picks} bind:hovered shape={shapeOf} />
			<p class="key"><svg viewBox="-6 -6 12 12"><circle r="4.5" /></svg>heat seeker <svg viewBox="-6 -6 12 12"><path d="M-4-4H4V4H-4Z" /></svg>own radar <svg viewBox="-6 -6 12 12"><path d="M0-5.5L5.2 4H-5.2Z" /></svg>follows the jet’s radar</p>
		</section>
		<section>
			<div class="toolbar">
				<h2>Farthest launch <small>both jets at Mach 0.9. Solid: target flies in. Dashed: flies away</small></h2>
				<Choice label="Target" options={[{ value: 'straight', label: 'Flies straight' }, { value: 'evades', label: 'Turns to evade' }]} bind:value={view.flies} />
			</div>
			<LaunchChart lines={reaches} altitudes={data.altitudes} />
			{#if unlisted.length}<p class="key">The game files give no figures for {unlisted.join(', ')}.</p>{/if}
		</section>
		<section class="seekers">
			<h2>What the seeker can lock before launch</h2>
			<Stage
				label="The cone in which each picked missile can lock a target before launch"
				home="jet"
				{extent}
				{solids}
				target={{ at, heading: [closing ? -1 : 1, 0], speed: 0 }}
				caption="{km(Math.hypot(...at) * 1000)} km"
				onmove={(to) => target.moveWithin(extent * 0.97, to)}
				bind:dragging={target.dragging}
			>
				{#snippet controls()}
					<Choice label="Target" options={[{ value: 'out', label: 'Target flies away' }, { value: 'in', label: 'Flies in' }]} bind:value={view.way} />
				{/snippet}
			</Stage>
			<ul class="num">
				{#each seekers as seeker (seeker.id)}
					<li><i style:background={seeker.colour}></i><b>{seeker.name}</b> <SightCell sight={lockOf(seeker.view, at).sight} /> {seeker.range ? `${km(seeker.range * 1000)} km, ${seeker.view.lockAngle}° off the nose` : 'needs to see the exhaust'}</li>
				{/each}
			</ul>
		</section>
		<div class="pair">
			<section>
				<SpeedChart lines={speeds} title="Speed after launch, m/s" />
				<Slider label="Launch speed" bind:value={view.mach} min={0.4} max={2} step={0.1} text="Mach {view.mach.toFixed(1)}" />
			</section>
			<section>
				<h2>Turn at the pull limit <small>all at Mach {TURN_MACH}: radius, seconds to turn around</small></h2>
				<TurnChart {turns} />
			</section>
		</div>
	</div>
</div>

<style>
	.panel .toolbar {
		margin: 0 0 4px;
	}
	.seekers {
		display: flex;
		flex-direction: column;
		flex: 0 0 auto;
	}
	.seekers > :global(.frame) {
		flex: 0 0 420px;
	}
	li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 2px 0;
		color: var(--ink-2);
	}
	li i {
		width: 11px;
		height: 11px;
		border-radius: 2px;
	}
	li b {
		min-width: 110px;
		color: var(--ink);
	}
	.key svg {
		width: 13px;
		height: 13px;
		margin-left: 8px;
		fill: var(--ink-2);
	}
	.key svg:first-child {
		margin-left: 0;
	}
	.key {
		display: flex;
		align-items: center;
		gap: 5px;
		color: var(--ink-2);
		font-size: 12px;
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
</style>
