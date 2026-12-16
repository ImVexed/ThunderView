<script lang="ts">
	import { km } from '#lib/model/labels.ts';
	import type { Optic } from '#lib/model/types.ts';
	import { playDuel, verdict, type Contender } from '#lib/duel/duel.ts';
	import Pass from '#lib/duel/Pass.svelte';
	import { PAGES } from '#lib/pages.ts';
	import { markEvery, rank, runLane, targetSpeed, type Setup } from '#lib/race/race.ts';
	import Track from '#lib/race/Track.svelte';
	import Scope from '#lib/radar/Scope.svelte';
	import { look } from '#lib/radar/see.ts';
	import Rings from '#lib/sam/Rings.svelte';
	import Shot from '#lib/sam/Shot.svelte';
	import { timeToReach } from '#lib/sim/reach.ts';
	import SkyPlot from '#lib/sky/SkyPlot.svelte';
	import { jet } from '#lib/state/jet.svelte.ts';
	import SightView from '#lib/thermals/SightView.svelte';
	import { everyFrame, prefersStill } from '#lib/ui/frames.ts';

	let { data } = $props();

	const page = (path: (typeof PAGES)[number]['path']) => PAGES.find((candidate) => candidate.path === path)!;
	const SIGHTS: [label: string, optic: Optic][] = [
		['Generation 1', { kind: 'thermal', width: 500, height: 300, stock: true }],
		['Generation 2', { kind: 'thermal', width: 800, height: 600, stock: true }],
		['Generation 3', { kind: 'thermal', width: 1200, height: 800, stock: true }],
		['Night vision', { kind: 'nv', width: 800, height: 600, stock: true }]
	];
	const RANGE = 14000;

	const time = $derived(timeToReach(data.sam.reach, jet.distance, jet.altitude));

	const contenders = $derived(
		[0, 1].map((i): Contender => ({ fighter: data.fighters[i], radar: data.radars[i], missile: data.arms[i], mach: 1 })) as [Contender, Contender]
	);
	const duel = $derived(playDuel(contenders, 6000));

	const chase: Setup = { altitude: 5000, mach: 0.9, target: 'away', targetMach: 0.9, distance: 4000 };
	const lanes = $derived(rank(data.racers.map((missile) => runLane(missile, chase))));
	const longest = $derived(Math.max(...lanes.map(({ end }) => end)) * 1.02);
	const fastest = $derived(Math.max(...lanes.map(({ flight }) => flight.topSpeed)));
	const finish = $derived(Math.max(...lanes.map((lane) => lane.time)));

	let seconds = $state(0);
	$effect(() => {
		if (prefersStill()) seconds = 1e4;
		else return everyFrame((passed) => void (seconds += passed));
	});
	const still = $derived(seconds >= 1e4);
	const passClock = $derived(still ? duel.length / 2 : (seconds * 10) % (duel.length + 20));
	const raceClock = $derived(still ? finish : Math.min(finish, seconds % (finish + 2.5)));
</script>

<svelte:head>
	<title>ThunderView: War Thunder sights, radars and missiles</title>
	<meta name="description" content="Who sees you, who can hit you, and how long you have. War Thunder's sights, radars and missiles drawn from the game files." />
</svelte:head>

{#snippet heading(path: (typeof PAGES)[number]['path'])}
	<a class="heading" href={path}>
		<h2>{page(path).question}</h2>
		<span>{page(path).title} →</span>
	</a>
{/snippet}

<div class="intro">
	<h1>Who sees you, who can hit you, and how long you have</h1>
	<p class="lead">War Thunder's sights, radars and missiles, drawn from the game files.</p>
</div>

<div class="board">
	<section class="sights">
		{@render heading('/ground-thermals/')}
		<ul>
			{#each SIGHTS as [label, optic] (label)}<li><SightView {optic} /><span>{label}</span></li>{/each}
		</ul>
	</section>

	<section class="sam">
		{@render heading('/sam/')}
		<SkyPlot range={RANGE} ceiling={6300} label="{data.sam.name}: {time === null ? 'out of reach' : `${time.toFixed(1)} seconds`} to your jet">
			{#snippet layer(scale)}
				<Rings sam={data.sam} {scale} />
				{#if time !== null}<Shot sam={data.sam} {scale} />{/if}
				<image href="/units/{data.sam.carriers[0].id}.webp" x="-18" y={scale.height - 62} width="128" height="64" />
			{/snippet}
		</SkyPlot>
		<p>Drag the jet. <strong class="num">{time === null ? `The ${data.sam.name} cannot reach you here.` : `The ${data.sam.name} takes ${time.toFixed(1)} s.`}</strong></p>
	</section>

	<section class="scopes">
		{@render heading('/groundradar/')}
		<ul>
			{#each data.scopes as unit (unit.id)}
				{@const seen = look(unit.radar, jet)}
				<li>
					<Scope
						pattern={unit.radar.patterns[0]}
						range={Math.min(seen.range, 30000)}
						scopeRange={20000}
						distance={jet.distance}
						bearing={unit.radar.patterns[0].halfAzimuth >= 180 ? 52 : 12}
						seen={seen.sight === 'seen'}
						passive={unit.radar.passive}
					/>
					<span class:blind={seen.sight !== 'seen'}>{unit.name}</span>
				</li>
			{/each}
		</ul>
		<p>The same jet, {km(jet.distance)} km out at {jet.altitude.toLocaleString('en')} m.</p>
	</section>

	<section class="race">
		{@render heading('/missile-flight/')}
		<ol>
			{#each lanes as lane (lane.missile.id)}
				<li>
					<span>{lane.missile.name}</span>
					<Track {lane} clock={raceClock} {longest} {fastest} every={markEvery(lanes)} target={{ start: chase.distance, speed: targetSpeed(chase) }} />
				</li>
			{/each}
		</ol>
	</section>

	<section class="pass">
		{@render heading('/radar/')}
		<Pass {duel} {contenders} clock={Math.min(passClock, duel.length)} />
		<p>{verdict(duel, [data.fighters[0].name, data.fighters[1].name])}.</p>
	</section>
</div>

<style>
	.intro {
		display: grid;
		gap: 8px;
		padding: 14px 0 30px;
	}
	h1 {
		font-size: clamp(1.9rem, 3.6vw, 3.3rem);
		max-width: 22ch;
	}
	.board {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		gap: 44px 40px;
	}
	.sights {
		grid-column: span 12;
	}
	.sam {
		grid-column: span 7;
	}
	.scopes {
		grid-column: span 5;
	}
	.race {
		grid-column: span 5;
	}
	.pass {
		grid-column: span 7;
	}
	section {
		min-width: 0;
	}
	section p {
		margin-top: 8px;
		color: var(--ink-2);
	}
	strong {
		color: var(--ink);
	}
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 2px 16px;
		margin-bottom: 14px;
		padding-top: 12px;
		border-top: 1px solid var(--line-strong);
		text-decoration: none;
	}
	.heading span {
		color: var(--ink-2);
	}
	.heading:hover span {
		color: var(--ink);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.sights ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 14px;
	}
	.sights li span {
		display: block;
		margin-top: 6px;
		font-size: 14px;
		color: var(--ink-2);
	}
	.scopes ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(max(92px, 22%), 1fr));
		gap: 20px 16px;
	}
	.scopes li {
		text-align: center;
		font-size: 14px;
	}
	.scopes li span {
		display: block;
		margin-top: 6px;
	}
	.scopes li :global(.scope span) {
		margin-top: 0;
	}
	.scopes .blind {
		color: var(--ink-3);
	}
	.race li {
		display: grid;
		grid-template-columns: 128px minmax(0, 1fr);
		align-items: center;
		min-height: 48px;
		border-bottom: 1px solid var(--line);
		font-weight: 600;
	}
	@media (max-width: 1080px) {
		.board {
			grid-template-columns: minmax(0, 1fr);
		}
		.board > section {
			grid-column: auto;
		}
	}
</style>
