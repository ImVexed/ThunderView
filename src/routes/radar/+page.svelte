<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { bestRange } from '#lib/model/radar.ts';
	import { km } from '#lib/model/labels.ts';
	import type { AirRadar, Fighter, UnitRef } from '#lib/model/types.ts';
	import Carriers from '#lib/compare/Carriers.svelte';
	import CompareTable, { type Column } from '#lib/compare/CompareTable.svelte';
	import { fielded, matches } from '#lib/compare/filter.ts';
	import PickBar from '#lib/compare/PickBar.svelte';
	import { pickedRows } from '#lib/compare/picks.ts';
	import { JET_RCS, playDuel, simulatedRange, verdict, type Contender } from '#lib/duel/duel.ts';
	import Pass from '#lib/duel/Pass.svelte';
	import Steps from '#lib/duel/Steps.svelte';
	import { lookAhead, TARGET_SIZES, type Look } from '#lib/radar/see.ts';
	import SightCell from '#lib/radar/SightCell.svelte';
	import { Placing } from '#lib/scene/placing.svelte.ts';
	import type { Solid } from '#lib/scene/solids.ts';
	import Stage from '#lib/scene/Stage.svelte';
	import { LONG_RANGE } from '#lib/scene/standoff.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { TOP_RANK } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import Flag from '#lib/ui/Flag.svelte';
	import { everyFrame, prefersStill } from '#lib/ui/frames.ts';
	import NationFilter from '#lib/ui/NationFilter.svelte';
	import Picker from '#lib/ui/Picker.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import Slider from '#lib/ui/Slider.svelte';

	let { data } = $props();

	// svelte-ignore state_referenced_locally
	const view = query({
		a: 'f_15c_msip2', b: 'su_27sm', am: '', bm: '', altitude: 6000, as: 1, bs: 1,
		search: '', hide: [] as string[], from: 0, to: TOP_RANK, only: 'no', size: 5, way: 'in',
		picks: data.featured
	});
	const radars = $derived(new Map(data.radars.map((radar) => [radar.id, radar])));
	const missiles = $derived(new Map(data.missiles.map((missile) => [missile.id, missile])));
	const fighters = $derived(data.fighters.filter((fighter) => fighter.radar && radars.has(fighter.radar)));
	const choices = $derived(fighters.map((fighter) => ({ id: fighter.id, label: fighter.name, detail: formatBr(fighter.br), country: fighter.operator ?? fighter.nation })));

	const armament = (fighter: Fighter) =>
		fighter.missiles
			.flatMap((id) => missiles.get(id) ?? [])
			.map((missile) => ({ missile, range: simulatedRange(missile.flight, 6000, 300, 300) }))
			.sort((a, b) => b.range - a.range)
			.map(({ missile }) => missile);

	function contender(id: string, fallback: string, missileId: string, mach: number) {
		const fighter = fighters.find((candidate) => candidate.id === id) ?? fighters.find((candidate) => candidate.id === fallback) ?? fighters[0];
		const arms = armament(fighter);
		return { fighter, radar: radars.get(fighter.radar!)!, arms, missile: arms.find((missile) => missile.id === missileId) ?? arms[0] ?? null, mach };
	}
	const a = $derived(contender(view.a, 'f_15c_msip2', view.am, view.as));
	const b = $derived(contender(view.b, 'su_27sm', view.bm, view.bs));
	const contenders = $derived<[Contender, Contender]>([a, b]);
	const duel = $derived(playDuel(contenders, view.altitude));
	const names = $derived<[string, string]>(a.fighter.name === b.fighter.name ? [`${a.fighter.name} (blue)`, `${b.fighter.name} (orange)`] : [a.fighter.name, b.fighter.name]);

	/** The pass plays from just before the first contact to just after the last hit, then starts again. */
	const PACE = 8;
	const moments = $derived(duel.sides.flatMap(({ happenings }) => happenings.map(({ time }) => time)));
	const opening = $derived(Math.max(0, Math.min(duel.length, ...moments) - 4));
	const ending = $derived(Math.min(duel.length, Math.max(opening + 10, ...moments) + 14));
	let clock = $state(0);
	let playing = $state(true);
	$effect(() => {
		clock = opening;
	});
	$effect(() => {
		if (!playing) return;
		if (prefersStill()) {
			playing = false;
			return;
		}
		return everyFrame((seconds) => {
			clock = clock >= ending ? opening : Math.min(ending, clock + seconds * PACE);
		});
	});

	// The comparison of every radar.
	type Listed = (typeof data.radars)[number];
	interface Row extends Listed {
		radar: string;
		look: Look;
	}
	const closing = $derived(view.way === 'in');
	const target = new Placing(() => LONG_RANGE);
	const at = $derived(target.at);
	let hovered = $state<string>();
	const rowOf = (radar: Listed, carriers: UnitRef[]): Row => ({ ...radar, carriers, radar: radar.name, name: carriers[0].name, look: lookAhead(radar, { ...place, rcs: view.size, closing }) });
	const featured = $derived(pickedRows(data.radars, view.picks));
	const extent = $derived(Math.max(Math.hypot(...target.settled), ...(featured.length ? featured.map(({ row }) => row) : data.radars).map(({ search }) => bestRange(search, view.size, closing) / 1000)) * 1.05);
	const place = $derived({ ahead: at[0] * 1000, above: at[1] * 1000, aside: at[2] * 1000 });
	const all = $derived(data.radars.map((radar) => rowOf(radar, radar.carriers)));
	const listed = $derived(
		data.radars.flatMap((radar) => {
			const carriers = fielded(radar.carriers, view.hide, view.from, view.to);
			if (!carriers.length || !matches(view.search, radar.name, ...carriers.map(({ name }) => name))) return [];
			return view.only === 'yes' && !view.picks.includes(radar.id) ? [] : [rowOf(radar, carriers)];
		})
	);
	const picked = $derived(pickedRows(all, view.picks));
	const shown = $derived([...picked, ...all.filter(({ id }) => id === hovered && !view.picks.includes(id)).map((row) => ({ row, colour: 'var(--ink-2)' }))]);
	const locks = (row: AirRadar) => (row.lock ? Math.min(bestRange([row.lock], view.size, closing), bestRange(row.search, view.size, closing)) : 0);
	const solids = $derived(
		shown.toSorted((x, y) => y.row.look.range - x.row.look.range).flatMap(({ row, colour }): Solid[] => [
			{ kind: 'fan', azimuth: row.azimuth, elevation: row.elevation, range: row.look.range / 1000, colour, face: 0.14, skin: 0.07 },
			...(locks(row) ? [{ kind: 'fan' as const, azimuth: row.azimuth, elevation: row.elevation, range: locks(row) / 1000, colour, face: 0.16, skin: 0, dashed: true }] : [])
		])
	);

	const ORDER = { seen: 0, above: 1, below: 2, aside: 3, far: 4 };
	const lowest = (row: Row) => Math.min(...row.carriers.map(({ br }) => br));
	const lookDown = (row: Row) => bestRange(row.search.filter((beam) => beam.lookDown), view.size, closing);
	const columns: Column<Row>[] = $derived([
		{ key: 'jet', label: 'Aircraft', value: (row) => row.name, cell: carriersCell },
		{ key: 'br', label: 'BR', value: lowest, text: (row) => formatBr(lowest(row)), hint: 'Lowest battle rating of the aircraft that have this radar' },
		{ key: 'radar', label: 'Radar', value: (row) => row.radar },
		{ key: 'sight', label: 'Target in 3D', value: (row) => ORDER[row.look.sight], cell: sightCell, hint: 'Whether this radar sees the target in the 3D view' },
		{ key: 'in', label: 'Sees closing', unit: 'km', value: (row) => bestRange(row.search, view.size, true), text: (row) => km(bestRange(row.search, view.size, true)), better: 'high', hint: 'Range against a target flying towards it' },
		{ key: 'out', label: 'Sees running', unit: 'km', value: (row) => bestRange(row.search, view.size, false) || null, text: (row) => km(bestRange(row.search, view.size, false)), better: 'high', hint: 'Range against a target flying away' },
		{ key: 'lock', label: 'Locks', unit: 'km', value: (row) => locks(row) || null, text: (row) => km(locks(row)), better: 'high' },
		{ key: 'down', label: 'Look-down', unit: 'km', value: (row) => lookDown(row) || null, text: (row) => km(lookDown(row)), better: 'high', hint: 'Range against a target with the ground behind it' },
		{ key: 'width', label: 'Width', unit: '°', value: (row) => Math.round(row.azimuth[1] - row.azimuth[0]), better: 'high' },
		{ key: 'height', label: 'Height', unit: '°', value: (row) => Math.round(row.elevation[1] - row.elevation[0]), better: 'high' },
		{ key: 'tws', label: 'TWS', value: (row) => (row.trackWhileScan ? 'yes' : null), hint: 'Track while scan: follows targets without a lock, so they get no lock warning' },
		{ key: 'missile', label: 'Longest missile', value: (row) => row.missile?.range ?? null, text: (row) => `${row.missile!.name} ${km(row.missile!.range)} km`, hint: 'The radar-guided missile that reaches farthest from a jet with this radar, head-on at 6,000 m and Mach 0.9. Simulated.' },
		{ key: 'irst', label: 'IRST', unit: 'km', value: (row) => row.irst || null, text: (row) => km(row.irst), better: 'high', hint: 'Infrared search and track, which does not set off a warning receiver' },
		{ key: 'helmet', label: 'Helmet', value: (row) => (row.helmet ? 'yes' : null), hint: 'Helmet-mounted sight' }
	]);
</script>

<svelte:head>
	<title>Air radars | ThunderView</title>
	<meta name="description" content="War Thunder aircraft radars compared, and two jets flown at each other to see who shoots first." />
</svelte:head>

{#snippet carriersCell(row: Row)}<Carriers units={row.carriers} />{/snippet}
{#snippet sightCell(row: Row)}<SightCell sight={row.look.sight} />{/snippet}

{#snippet corner(side: ReturnType<typeof contender>, which: 'a' | 'b')}
	<div class="corner {which}">
		<Picker label="Choose the {which === 'a' ? 'blue' : 'orange'} jet" items={choices} onpick={(id) => { view[which] = id; view[which === 'a' ? 'am' : 'bm'] = ''; }}>
			<span class="jet">
				<Picture id={side.fighter.id} name={side.fighter.name} width={210} />
				<strong><Flag country={side.fighter.operator ?? side.fighter.nation} size={18} /> {side.fighter.name} <span aria-hidden="true">▾</span></strong>
				<small class="num">BR {formatBr(side.fighter.br)}, {side.radar.name}{#if side.fighter.stealth < 1}, {(JET_RCS * side.fighter.stealth).toFixed(3)} m²{/if}</small>
			</span>
		</Picker>
		<select class="field" aria-label="Missile" value={side.missile?.id ?? ''} onchange={(event) => (view[which === 'a' ? 'am' : 'bm'] = event.currentTarget.value)} disabled={!side.arms.length}>
			{#each side.arms as missile (missile.id)}<option value={missile.id}>{missile.name} ({missile.guidance})</option>{:else}<option value="">No radar missile</option>{/each}
		</select>
		{#if which === 'a'}
			<Slider label="Speed" bind:value={view.as} min={0.5} max={2} step={0.05} text="Mach {view.as.toFixed(2)}" />
		{:else}
			<Slider label="Speed" bind:value={view.bs} min={0.5} max={2} step={0.05} text="Mach {view.bs.toFixed(2)}" />
		{/if}
	</div>
{/snippet}

<div class="toolbar">
	<h1>{verdict(duel, names)}</h1>
	<button type="button" class="button" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
	{#if a.missile && b.missile}<a class="button" href="/missile-flight/?picks={[...new Set([a.missile.id, b.missile.id])]}&kind=radar">Compare these missiles</a>{/if}
	<div class="altitude"><Slider label="Altitude" bind:value={view.altitude} min={500} max={15000} step={250} text="{view.altitude.toLocaleString('en')} m" /></div>
</div>
<div class="duel">
	{@render corner(a, 'a')}
	<Pass {duel} {contenders} {clock} />
	{@render corner(b, 'b')}
	<div class="steps"><Steps {duel} {names} bind:clock={() => clock, (value) => { playing = false; clock = value; }} /></div>
</div>

<div class="toolbar all">
	<h2>All air radars</h2>
	<input class="field" type="search" placeholder="Find a jet or radar" aria-label="Find a jet or radar" bind:value={view.search} />
	<NationFilter bind:hidden={view.hide} />
	<BrRange bind:from={view.from} bind:to={view.to} />
	<span>Target size</span>
	<Choice label="Target size" options={TARGET_SIZES} bind:value={view.size} />
	<span class="count num">{listed.length} of {data.radars.length}</span>
</div>
<div class="split">
	<CompareTable rows={listed} {columns} sort={{ key: 'in', descending: true }} caption="Aircraft radars" bind:picks={view.picks} bind:hovered />
	<div class="panel">
		<PickBar {picked} bind:picks={view.picks} bind:only={view.only} />
		<Stage
			label="What the picked radars see ahead of the jet"
			home="jet"
			{extent}
			{solids}
			target={{ at, heading: [closing ? -1 : 1, 0], speed: 0 }}
			caption="{km(Math.hypot(...at) * 1000)} km{Math.abs(at[1]) < 0.5 ? '' : `, ${km(Math.abs(at[1]) * 1000)} km ${at[1] > 0 ? 'above' : 'below'}`}"
			onmove={(to) => target.moveWithin(extent * 0.97, to)}
			bind:dragging={target.dragging}
		>
			{#snippet controls()}
				<Choice label="Target" options={[{ value: 'in', label: 'Target flies in' }, { value: 'out', label: 'Flies away' }]} bind:value={view.way} />
			{/snippet}
		</Stage>
		<p class="key"><i></i>sees <i class="inner"></i>locks</p>
	</div>
</div>

<style>
	.duel {
		display: grid;
		grid-template-columns: 220px minmax(0, 1fr) 220px;
		gap: 8px 12px;
	}
	.steps {
		grid-column: 1 / -1;
	}
	.corner {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
		align-content: start;
		gap: 6px;
		padding-top: 6px;
		border-top: 4px solid var(--you);
	}
	.corner.b {
		border-color: var(--threat);
	}
	.corner :global(label) {
		min-width: 0;
	}
	.corner select {
		width: 100%;
		min-width: 0;
	}
	.jet {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2px;
		min-height: 148px;
		align-content: end;
	}
	.jet strong {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 16px;
		line-height: 1.2;
	}
	.jet strong span {
		color: var(--ink-3);
	}
	.jet small {
		font-size: 12px;
		color: var(--ink-2);
	}
	.b .jet > :global(div) {
		scale: -1 1;
	}
	.b :global(.menu) {
		left: auto;
		right: 0;
	}
	.altitude {
		width: 220px;
		margin-left: auto;
	}
	.all {
		margin-top: 18px;
		padding-top: 10px;
		border-top: 1px solid var(--line-strong);
	}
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
		background: rgb(var(--heat) / 0.2);
	}
	@media (max-width: 900px) {
		.duel {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.duel > :global(.pass) {
			grid-column: 1 / -1;
			grid-row: 2;
		}
	}
</style>
