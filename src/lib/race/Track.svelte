<script lang="ts">
	import JetIcon from '#lib/sky/JetIcon.svelte';
	import { SAMPLES_PER_SECOND, type Lane } from './race.ts';

	/** One missile's lane, marked at even intervals of time: wide gaps are fast, bunched marks are dying. */
	let { lane, clock, longest, target, fastest, every }: { lane: Lane; clock: number; longest: number; every: number; target: { start: number; speed: number } | null; fastest: number } = $props();

	const HEIGHT = 28;
	const PAD = 14;
	let width = $state(900);
	const x = (metres: number) => PAD + (metres / longest) * (width - 2 * PAD);
	const marks = $derived(lane.samples.filter((_, i) => i % SAMPLES_PER_SECOND === 0));
	const activates = $derived(lane.missile.view?.radar?.activates ?? 0);
	const seeker = $derived(activates && target ? lane.samples.find(({ toTarget }) => toTarget <= activates) : undefined);
	const over = $derived(clock >= lane.time);
	const head = $derived(lane.samples[Math.min(lane.samples.length - 1, Math.floor(clock * SAMPLES_PER_SECOND))]);
	const jetAt = $derived(target ? target.start + target.speed * Math.min(clock, lane.hit ? lane.time : clock) : 0);
</script>

<div bind:clientWidth={width}>
	<svg {width} height={HEIGHT} aria-hidden="true">
		<line class="road" x1={PAD} x2={width - PAD} y1={HEIGHT / 2} y2={HEIGHT / 2} />
		<line class="flown" x1={PAD} x2={x(head.x)} y1={HEIGHT / 2} y2={HEIGHT / 2} />
		{#if seeker}<path class="active" d="M{x(seeker.x)} {HEIGHT / 2 - 11}v22"><title>Seeker goes active</title></path>{/if}
		{#each marks as mark, second (second)}
			{#if second % every === 0}
				<circle class:burning={mark.burning} class:ahead={mark.t > clock} style:--speed={0.25 + 0.75 * Math.min(1, mark.speed / fastest)} cx={x(mark.x)} cy={HEIGHT / 2} r={second % (5 * every) === 0 ? 5.5 : 3.8} />
			{/if}
		{/each}
		{#if target && jetAt >= 0 && jetAt <= longest * 1.02}
			<g class="jet" class:down={lane.hit && over} transform="translate({x(jetAt)} {HEIGHT / 2})"><JetIcon scale={0.85} flip={target.speed > 0} /></g>
		{/if}
		{#if !over}
			<circle class="head" class:hot={head.burning} cx={x(head.x)} cy={HEIGHT / 2} r="7.5" />
		{:else if lane.hit}
			<circle class="hit" cx={x(lane.end)} cy={HEIGHT / 2} r="12" />
		{:else}
			<path class="spent" d="M{x(lane.end) - 5} {HEIGHT / 2 - 5}l10 10m0-10l-10 10" />
		{/if}
	</svg>
</div>

<style>
	div {
		min-width: 0;
	}
	.road {
		stroke: var(--line);
	}
	.flown {
		stroke: rgb(var(--heat) / 0.25);
		stroke-width: 2;
	}
	circle {
		fill: rgb(var(--heat) / var(--speed));
	}
	.burning {
		fill: var(--threat);
	}
	.ahead {
		opacity: 0.28;
	}
	.active {
		stroke: var(--night);
		stroke-width: 3;
	}
	.head {
		fill: var(--ink);
		stroke: var(--ground);
		stroke-width: 2;
	}
	.head.hot {
		fill: var(--threat);
		filter: drop-shadow(0 0 7px var(--threat));
	}
	.hit {
		fill: none;
		stroke: var(--threat);
		stroke-width: 3;
	}
	.spent {
		stroke: var(--ink-2);
		stroke-width: 2.500;
		stroke-linecap: round;
	}
	.jet {
		fill: var(--you);
	}
	.down {
		fill: var(--ink-3);
	}
</style>
