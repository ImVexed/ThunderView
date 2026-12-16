<script lang="ts">
	import { flip } from 'svelte/animate';
	import { formatBr } from '#lib/model/br.ts';
	import { km, SEEKER_LABEL, SEEKER_SHORT } from '#lib/model/labels.ts';
	import { markEvery, rank, runLane, targetSpeed, type Lane, type Setup, type Target } from '#lib/race/race.ts';
	import Track from '#lib/race/Track.svelte';
	import { burnTime } from '#lib/sim/missile.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import Choice from '#lib/ui/Choice.svelte';
	import DataTable, { type Column } from '#lib/ui/DataTable.svelte';
	import Picker from '#lib/ui/Picker.svelte';
	import { everyFrame } from '#lib/ui/frames.ts';
	import Slider from '#lib/ui/Slider.svelte';

	let { data } = $props();
	type Entry = (typeof data.missiles)[number];

	const LINEUPS = {
		heat: { label: 'Heat-seekers', distance: 4, ids: ['aim-9b', 'aim-9l', 'aim-9m', 'aim-9x-2', 'r-60m', 'r-73', 'r-74m2', 'matra-r550-magic-2', 'iris-t', 'python-4', 'pl-5eii', 'aam-3'] },
		radar: { label: 'Radar missiles', distance: 12, ids: ['aim-7f', 'aim-7m', 'aim-54c', 'aim-120a', 'aim-120d', 'r-27er', 'r-77', 'r-77-1', 'matra-super-530d', 'mica-em', 'pl-12a', 'aam-4'] }
	} as const;
	type Lineup = keyof typeof LINEUPS;

	const view = query({ missiles: [...LINEUPS.heat.ids] as string[], target: 'away' as string, distance: LINEUPS.heat.distance as number, altitude: 5000, mach: 0.9, targetMach: 0.9 });
	const setup = $derived<Setup>({ altitude: view.altitude, mach: view.mach, target: view.target as Target, targetMach: view.targetMach, distance: view.distance * 1000 });

	const entered = $derived(view.missiles.flatMap((id) => data.missiles.find((missile) => missile.id === id) ?? []));
	const lanes = $derived(rank(entered.map((missile) => runLane(missile, setup))));
	const hits = $derived(lanes.filter(({ hit }) => hit));
	const target = $derived(setup.target === 'none' ? null : { start: setup.distance, speed: targetSpeed(setup) });
	const longest = $derived(Math.max(1000, target?.start ?? 0, ...lanes.map(({ end }) => end)) * 1.02);
	const fastest = $derived(Math.max(1, ...lanes.map(({ flight }) => flight.topSpeed)));
	const every = $derived(markEvery(lanes));
	const finish = $derived(Math.max(1, ...lanes.map(({ time }) => time)));
	const lineup = $derived((Object.keys(LINEUPS) as Lineup[]).find((key) => LINEUPS[key].ids.join() === view.missiles.join()) ?? 'own');

	const headline = $derived.by(() => {
		if (!lanes.length) return 'Add a missile to race';
		const [first] = lanes;
		if (setup.target === 'none') return `${first.missile.name} stays deadly for ${km(first.end)} km`;
		if (!first.hit) return 'Every one of them falls short';
		return `${first.missile.name} gets there first, in ${first.time.toFixed(1)} s`;
	});

	/** Short flights run in real time, and long ones are sped up to fit about fourteen seconds. */
	const pace = $derived([1, 2, 3, 5, 10].find((speed) => finish / speed <= 14) ?? 20);
	let clock = $state(Infinity);
	let playing = $state(false);
	$effect(() => {
		if (!playing) return;
		return everyFrame((seconds) => {
			clock += seconds * pace;
			playing = clock < finish;
			return playing;
		});
	});
	function start() {
		if (!playing) clock = 0;
		playing = !playing;
	}
	const shown = $derived(Math.min(clock, finish));

	function enter(key: Lineup) {
		view.missiles = [...LINEUPS[key].ids];
		view.distance = LINEUPS[key].distance;
	}
	function toggle(id: string) {
		view.missiles = view.missiles.includes(id) ? view.missiles.filter((other) => other !== id) : [...view.missiles, id];
	}
	const result = (lane: Lane) => (setup.target === 'none' ? `${km(lane.end)} km` : lane.hit ? `${lane.time.toFixed(1)} s` : 'falls short');

	const ticks = $derived.by(() => {
		const gap = [500, 1000, 2000, 5000, 10000, 20000, 50000].find((step) => longest / step <= (screen < 760 ? 5 : 10)) ?? 100000;
		return Array.from({ length: Math.floor(longest / gap) + 1 }, (_, i) => i * gap);
	});

	let screen = $state(1200);
	let search = $state('');
	const columns: Column<Entry>[] = $derived([
		{ key: 'entered', label: 'Race', value: (missile) => Number(view.missiles.includes(missile.id)), cell: enteredCell },
		{ key: 'name', label: 'Missile', value: (missile) => missile.name, cell: nameCell },
		{ key: 'seeker', label: 'Guidance', value: (missile) => SEEKER_LABEL[missile.seeker] },
		{ key: 'br', label: 'First carried at BR', value: (missile) => missile.lowest, text: (missile) => formatBr(missile.lowest) },
		{ key: 'jets', label: 'Aircraft', value: (missile) => missile.jets },
		{ key: 'overload', label: 'Pull', value: (missile) => missile.overload, text: (missile) => `${missile.overload} G` },
		{ key: 'burn', label: 'Motor burns', value: (missile) => burnTime(missile.flight), text: (missile) => `${burnTime(missile.flight).toFixed(1)} s` },
		{ key: 'tnt', label: 'Warhead', value: (missile) => missile.tnt, text: (missile) => `${missile.tnt.toFixed(1)} kg`, hint: 'Explosive in kilograms of TNT' },
		{ key: 'fuse', label: 'Fuse', value: (missile) => missile.fuse, text: (missile) => (missile.fuse ? `${missile.fuse} m` : 'contact'), hint: 'Proximity fuse radius' },
		{ key: 'mass', label: 'Weight', value: (missile) => missile.mass, text: (missile) => `${Math.round(missile.mass)} kg` }
	]);
</script>

<svelte:head>
	<title>Missiles: ThunderView</title>
	<meta name="description" content="Race air-to-air missiles against each other, each in its own lane, marked at even intervals of time." />
</svelte:head>

{#snippet enteredCell(missile: Entry)}
	<input type="checkbox" checked={view.missiles.includes(missile.id)} aria-label="Race the {missile.name}" onclick={(event) => event.stopPropagation()} onchange={() => toggle(missile.id)} />
{/snippet}
{#snippet nameCell(missile: Entry)}<strong>{missile.name}</strong>{/snippet}

<svelte:window bind:innerWidth={screen} />

<div class="intro">
	<h1 aria-live="polite">{headline}</h1>
	<p class="lead">
		All launched at the same moment. Each lane has a mark every {every === 1 ? 'second' : `${every} seconds`}: wide gaps are fast, bunched marks are running out of speed. Orange is the motor burning.
		{#if target && hits.length < lanes.length}{lanes.length - hits.length} of {lanes.length} never catch the jet.{/if}
	</p>
</div>

<div class="filters">
	<div class="lineups" role="group" aria-label="Line-up">
		{#each Object.entries(LINEUPS) as [key, { label }] (key)}
			<button type="button" class="button" aria-pressed={lineup === key} onclick={() => enter(key as Lineup)}>{label}</button>
		{/each}
	</div>
	<Choice
		label="Target"
		options={[
			{ value: 'away', label: 'Target runs' },
			{ value: 'towards', label: 'Target comes at you' },
			{ value: 'none', label: 'No target' }
		]}
		bind:value={view.target}
	/>
	<div class="sliders">
		{#if target}
			<Slider label="Target distance" bind:value={view.distance} min={1} max={60} step={0.5} text="{view.distance} km" />
			<Slider label="Target speed" bind:value={view.targetMach} min={0.3} max={2} step={0.05} text="Mach {view.targetMach.toFixed(2)}" />
		{/if}
		<Slider label="Your speed" bind:value={view.mach} min={0.3} max={2} step={0.05} text="Mach {view.mach.toFixed(2)}" />
		<Slider label="Altitude" bind:value={view.altitude} min={100} max={15000} step={100} text="{view.altitude.toLocaleString('en')} m" />
	</div>
</div>

<section class="race" aria-label="Race">
	<div class="bar">
		<button type="button" class="button play" onclick={start}>{playing ? 'Stop' : 'Launch'}</button>
		<span class="clock num">{shown.toFixed(1)} s</span>
		<input type="range" min="0" max={finish} step="0.05" value={shown} aria-label="Time" aria-valuetext="{shown.toFixed(1)} seconds" oninput={(event) => { playing = false; clock = event.currentTarget.valueAsNumber; }} />
		<span class="pace">{pace > 1 ? `${pace}× speed` : 'real time'}</span>
	</div>
	<ol>
		{#each lanes as lane (lane.missile.id)}
			<li animate:flip={{ duration: 240 }}>
				<span class="name"><strong>{lane.missile.name}</strong> <small>{SEEKER_SHORT[lane.missile.seeker]}</small></span>
				<Track {lane} clock={shown} {longest} {target} {fastest} {every} />
				<span class="result num" class:short={target && !lane.hit}>{result(lane)}</span>
				<button type="button" class="remove" aria-label="Remove {lane.missile.name}" title="Remove" onclick={() => toggle(lane.missile.id)}>×</button>
			</li>
		{/each}
	</ol>
	<div class="scale" aria-hidden="true">
		{#each ticks as distance (distance)}<span class="num" style:left="{(distance / longest) * 100}%">{km(distance, distance % 1000 ? 1 : 0)}{distance === 0 ? ' km' : ''}</span>{/each}
	</div>
	<div class="add">
		<Picker label="Add a missile" onpick={toggle} items={data.missiles.filter(({ id }) => !view.missiles.includes(id)).map((missile) => ({ id: missile.id, label: missile.name, detail: SEEKER_SHORT[missile.seeker] }))}>
			<span class="button add-button">Add a missile</span>
		</Picker>
	</div>
</section>

<div class="table-head">
	<h2>All missiles</h2>
	<input class="field" type="search" placeholder="Find a missile" aria-label="Find a missile" bind:value={search} />
</div>
<DataTable
	rows={data.missiles.filter(({ name }) => name.toLowerCase().includes(search.toLowerCase().trim()))}
	{columns}
	sort={{ key: 'br', descending: true }}
	caption="Air-to-air missiles"
	onselect={(missile) => toggle(missile.id)}
/>

<style>
	.intro {
		display: grid;
		gap: 6px;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 14px 24px;
		padding: 18px 0 20px;
	}
	.lineups {
		display: flex;
		gap: 8px;
	}
	.sliders {
		display: flex;
		flex: 1 1 560px;
		flex-wrap: wrap;
		gap: 10px 24px;
	}
	.race {
		--name: 190px;
		--result: 96px;
		padding: 16px 18px;
		border-radius: 10px;
		background: var(--panel);
	}
	.bar {
		display: grid;
		grid-template-columns: calc(var(--name) - 92px) 92px 1fr var(--result);
		align-items: center;
		padding-bottom: 12px;
	}
	.play {
		width: 88px;
		background: var(--ink);
		border-color: var(--ink);
		color: var(--ground);
		font-weight: 640;
	}
	.play:hover {
		background: var(--ink-2);
	}
	.clock {
		padding-left: 14px;
		font-size: 1.25rem;
		font-weight: 640;
	}
	.pace {
		text-align: right;
		color: var(--ink-3);
		font-size: 13px;
	}
	li {
		display: grid;
		grid-template-columns: var(--name) minmax(0, 1fr) var(--result) 26px;
		align-items: center;
		border-top: 1px solid var(--line);
	}
	.name small {
		color: var(--ink-3);
	}
	.result {
		text-align: right;
		font-size: 1.1rem;
		font-weight: 640;
	}
	.result.short {
		font-size: 14px;
		font-weight: 400;
		color: var(--ink-3);
	}
	.remove {
		border: 0;
		background: none;
		color: var(--ink-3);
		font-size: 18px;
		line-height: 24px;
	}
	.remove:hover {
		color: var(--ink);
	}
	.scale {
		position: relative;
		height: 22px;
		margin: 0 calc(var(--result) + 26px + 14px) 0 calc(var(--name) + 14px);
		border-top: 1px solid var(--line-strong);
		font-size: 12px;
		color: var(--ink-3);
	}
	.scale span {
		position: absolute;
		top: 4px;
		translate: -50%;
		white-space: nowrap;
	}
	.add {
		width: max-content;
		margin-top: 6px;
	}
	.add-button {
		display: inline-flex;
		align-items: center;
	}
	.table-head {
		display: flex;
		align-items: center;
		gap: 20px;
		margin: 44px 0 8px;
	}
	input[type='checkbox'] {
		width: 17px;
		height: 17px;
		margin: 0;
		accent-color: var(--ink);
	}
	@media (max-width: 760px) {
		.race {
			--name: 92px;
			--result: 58px;
			padding: 12px 10px;
			font-stretch: 84%;
			font-size: 14px;
		}
		.bar {
			grid-template-columns: 88px 78px 1fr;
		}
		.pace,
		.name small {
			display: none;
		}
	}
</style>
