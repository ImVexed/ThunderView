<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { bestRange } from '#lib/model/radar.ts';
	import { km, SEEKER_SHORT } from '#lib/model/labels.ts';
	import type { AirRadar, Fighter } from '#lib/model/types.ts';
	import { JET_RCS, playDuel, simulatedRange, verdict, type Contender } from '#lib/duel/duel.ts';
	import Pass from '#lib/duel/Pass.svelte';
	import Steps from '#lib/duel/Steps.svelte';
	import { query } from '#lib/state/query.svelte.ts';
	import DataTable, { type Column } from '#lib/ui/DataTable.svelte';
	import Flag from '#lib/ui/Flag.svelte';
	import { everyFrame } from '#lib/ui/frames.ts';
	import Picker from '#lib/ui/Picker.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import Slider from '#lib/ui/Slider.svelte';
	import UnitName from '#lib/ui/UnitName.svelte';

	let { data } = $props();

	const view = query({ a: 'f_15c_msip2', b: 'su_27sm', am: '', bm: '', altitude: 6000, as: 1, bs: 1 });
	const radars = $derived(new Map(data.radars.map((radar) => [radar.id, radar])));
	const missiles = $derived(new Map(data.missiles.map((missile) => [missile.id, missile])));
	const fighters = $derived(data.fighters.filter((fighter) => fighter.radar && radars.has(fighter.radar)));
	const choices = $derived(
		fighters.map((fighter) => ({ id: fighter.id, label: fighter.name, detail: formatBr(fighter.br), country: fighter.operator ?? fighter.nation }))
	);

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

	let clock = $state(0);
	let playing = $state(false);
	/** Stills open on the moment of the first shot, which is what the page is about. */
	const decisive = $derived(Math.min(duel.length, ...duel.sides.flatMap(({ happenings }) => happenings.filter(({ moment }) => moment === 'shoots').map(({ time }) => time + 4))));
	$effect(() => {
		if (!playing) clock = decisive;
	});
	$effect(() => {
		if (!playing) return;
		// Ten seconds of flight pass in one second on screen.
		return everyFrame((seconds) => {
			clock += seconds * 10;
			playing = clock < duel.length;
			return playing;
		});
	});
	function play() {
		if (!playing) clock = 0;
		playing = !playing;
	}

	const FAN = 46;
	const farthest = $derived(Math.max(...data.radars.map((radar) => bestRange(radar.search, JET_RCS, true))));
	function fan(radar: AirRadar): string {
		const r = 6 + (bestRange(radar.search, JET_RCS, true) / farthest) * (FAN - 6);
		const half = (Math.min(90, radar.azimuth[1]) * Math.PI) / 180;
		return `M0 ${FAN}L${r * Math.cos(half)} ${FAN - r * Math.sin(half)}A${r} ${r} 0 0 1 ${r * Math.cos(half)} ${FAN + r * Math.sin(half)}Z`;
	}
	const columns: Column<AirRadar>[] = $derived([
		{ key: 'fan', label: 'View', value: (radar) => radar.azimuth[1] - radar.azimuth[0], cell: fanCell, hint: 'Width and range, drawn to one scale' },
		{ key: 'name', label: 'Radar', value: (radar) => radar.name, cell: nameCell },
		{ key: 'carriers', label: 'Fitted to', value: (radar) => Math.max(...radar.carriers.map(({ br }) => br)), cell: carriersCell },
		{ key: 'closing', label: 'Sees, closing', value: (radar) => bestRange(radar.search, JET_RCS, true), text: (radar) => `${km(bestRange(radar.search, JET_RCS, true))} km`, hint: 'A fighter flying towards you' },
		{ key: 'running', label: 'Sees, running', value: (radar) => bestRange(radar.search, JET_RCS, false), text: (radar) => `${km(bestRange(radar.search, JET_RCS, false))} km`, hint: 'A fighter flying away from you' },
		{ key: 'lock', label: 'Locks', value: (radar) => (radar.lock ? bestRange([radar.lock], JET_RCS, true) : 0), text: (radar) => (radar.lock ? `${km(bestRange([radar.lock], JET_RCS, true))} km` : 'none') },
		{ key: 'width', label: 'Width', value: (radar) => radar.azimuth[1] - radar.azimuth[0], text: (radar) => `${Math.round(radar.azimuth[1] - radar.azimuth[0])}°` },
		{ key: 'irst', label: 'Infrared', value: (radar) => radar.irst, text: (radar) => (radar.irst ? `${km(radar.irst)} km` : 'none'), hint: 'Infrared search and track, as given in the game files' },
		{ key: 'extras', label: 'Also', value: (radar) => Number(radar.trackWhileScan) + Number(radar.helmet), cell: extrasCell }
	]);
	let search = $state('');
	const listed = $derived(
		data.radars.filter((radar) => [radar.name, ...radar.carriers.map(({ name }) => name)].some((name) => name.toLowerCase().includes(search.toLowerCase().trim())))
	);
</script>

<svelte:head>
	<title>Air radar: ThunderView</title>
	<meta name="description" content="Fly two jets at each other and see which one sees, locks and shoots first." />
</svelte:head>

{#snippet fanCell(radar: AirRadar)}<svg viewBox="-1 0 {FAN + 2} {FAN * 2}" class="fan" aria-hidden="true"><path d={fan(radar)} /></svg>{/snippet}
{#snippet nameCell(radar: AirRadar)}<strong>{radar.name}</strong>{/snippet}
{#snippet carriersCell(radar: AirRadar)}
	<span class="carriers">{#each radar.carriers as unit (unit.id)}<UnitName {unit} />{/each}</span>
{/snippet}
{#snippet extrasCell(radar: AirRadar)}<span class="extras">{[radar.trackWhileScan ? 'track while scan' : '', radar.helmet ? 'helmet sight' : ''].filter(Boolean).join(', ')}</span>{/snippet}

{#snippet corner(side: ReturnType<typeof contender>, which: 'a' | 'b')}
	<div class="corner {which}">
		<Picker label="Choose the {which === 'a' ? 'blue' : 'orange'} jet" items={choices} onpick={(id) => { view[which] = id; view[which === 'a' ? 'am' : 'bm'] = ''; }}>
			<span class="jet">
				<Picture id={side.fighter.id} name={side.fighter.name} width={190} />
				<span>
					<strong>{side.fighter.name}</strong>
					<small class="num"><Flag country={side.fighter.operator ?? side.fighter.nation} size={16} /> BR {formatBr(side.fighter.br)}, {side.radar.name}</small>
					<u>Change jet</u>
				</span>
			</span>
		</Picker>
		<div class="settings">
			<label>
				<span>Missile</span>
				<select class="field" value={side.missile?.id ?? ''} onchange={(event) => (view[which === 'a' ? 'am' : 'bm'] = event.currentTarget.value)} disabled={!side.arms.length}>
					{#each side.arms as missile (missile.id)}<option value={missile.id}>{missile.name} ({SEEKER_SHORT[missile.seeker]})</option>{:else}<option value="">No radar missile</option>{/each}
				</select>
			</label>
			{#if which === 'a'}
				<Slider label="Speed" bind:value={view.as} min={0.5} max={2} step={0.05} text="Mach {view.as.toFixed(2)}" />
			{:else}
				<Slider label="Speed" bind:value={view.bs} min={0.5} max={2} step={0.05} text="Mach {view.bs.toFixed(2)}" />
			{/if}
		</div>
	</div>
{/snippet}

<div class="intro">
	<h1 aria-live="polite">{verdict(duel, names)}</h1>
	<p class="lead">
		Two jets fly straight at each other. The fans are what each radar sees, locks and can shoot at, to scale. Every jet counts as {JET_RCS} m² on radar, cut by its stealth figure
		in the game files{#if a.fighter.stealth < 1 || b.fighter.stealth < 1}, which makes the {(a.fighter.stealth < 1 ? a : b).fighter.name} {(JET_RCS * (a.fighter.stealth < 1 ? a : b).fighter.stealth).toFixed(3)} m²{/if}.
	</p>
</div>

<div class="corners">
	{@render corner(a, 'a')}
	<div class="middle">
		<button type="button" class="button play" onclick={play}>{playing ? 'Stop' : 'Fly the pass'}</button>
		<Slider label="Altitude" bind:value={view.altitude} min={500} max={15000} step={250} text="{view.altitude.toLocaleString('en')} m" />
	</div>
	{@render corner(b, 'b')}
</div>

<Pass {duel} {contenders} {clock} />
<Steps {duel} {names} bind:clock={() => clock, (value) => { playing = false; clock = value; }} />

<div class="table-head">
	<h2>All radars</h2>
	<input class="field" type="search" placeholder="Find a radar or jet" aria-label="Find a radar or jet" bind:value={search} />
</div>
<DataTable rows={listed} {columns} sort={{ key: 'closing', descending: true }} caption="Aircraft radars" />

<style>
	.intro {
		display: grid;
		gap: 6px;
	}
	.corners {
		display: grid;
		grid-template-columns: 1fr minmax(180px, 260px) 1fr;
		gap: 16px 32px;
		align-items: start;
		padding: 20px 0 16px;
	}
	.corner {
		display: grid;
		gap: 12px;
		padding-top: 10px;
		border-top: 3px solid var(--you);
	}
	.corner.b {
		border-color: var(--threat);
	}
	.jet {
		min-height: 96px;
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.b .jet {
		flex-direction: row-reverse;
		text-align: right;
	}
	.b .jet > :global(div) {
		scale: -1 1;
	}
	.jet strong {
		display: block;
		font-size: 1.35rem;
		font-stretch: 108%;
		line-height: 1.2;
	}
	.jet small {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 14px;
		color: var(--ink-2);
	}
	.jet u {
		display: block;
		margin-top: 4px;
		font-size: 14px;
		color: var(--ink-2);
		text-underline-offset: 3px;
	}
	.settings {
		display: flex;
		gap: 20px;
		align-items: end;
	}
	.settings label {
		display: grid;
		gap: 4px;
		color: var(--ink-2);
	}
	select {
		min-width: 180px;
		color: var(--ink);
	}
	.middle {
		display: grid;
		gap: 14px;
		align-self: end;
	}
	.play {
		height: 44px;
		background: var(--ink);
		border-color: var(--ink);
		color: var(--ground);
		font-weight: 640;
	}
	.play:hover {
		background: var(--ink-2);
	}
	.table-head {
		display: flex;
		align-items: center;
		gap: 20px;
		margin: 44px 0 8px;
	}
	.carriers {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
	}
	.extras {
		white-space: nowrap;
	}
	.fan {
		height: 40px;
		width: auto;
		overflow: visible;
	}
	.fan path {
		fill: color-mix(in oklab, var(--night) 30%, transparent);
		stroke: var(--night);
		stroke-width: 2;
	}
	@media (max-width: 900px) {
		.corners {
			grid-template-columns: minmax(0, 1fr);
		}
		.middle {
			order: 3;
		}
	}
</style>
