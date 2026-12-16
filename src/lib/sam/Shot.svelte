<script lang="ts">
	import type { Sam } from '#lib/model/types.ts';
	import type { SkyScale } from '#lib/sky/SkyPlot.svelte';
	import { fly } from '#lib/sim/missile.ts';
	import { jet } from '#lib/state/jet.svelte.ts';
	import { everyFrame, prefersStill } from '#lib/ui/frames.ts';

	/** One launch at the jet, flown over and over at the speed it happens. */
	let { sam, scale }: { sam: Sam; scale: SkyScale } = $props();

	const PAUSE = 1.2;
	let clock = $state(0);

	const samples = $derived(
		fly(sam.flight, { carrierAltitude: 0, carrierSpeed: 0, targetAltitude: jet.altitude, targetSpeed: 0, targetDistance: jet.distance }, { step: 0.04, sampleEvery: 0.2 }).samples
	);
	const arrival = $derived(samples.at(-1)?.t ?? 0);
	const path = $derived(samples.map(({ x, y }) => `${scale.x(x).toFixed(1)} ${scale.y(y).toFixed(1)}`).join('L'));
	/** One mark a second; every fifth is larger. */
	const marks = $derived(samples.filter((_, i) => i > 0 && i % 5 === 0));
	const now = $derived(samples.findLast(({ t }) => t <= clock) ?? samples[0]);
	const flying = $derived(clock < arrival);

	$effect(() => {
		if (prefersStill()) {
			clock = Infinity;
			return;
		}
		return everyFrame((seconds) => {
			clock = clock > arrival + PAUSE ? 0 : clock + seconds;
		});
	});
</script>

{#if samples.length > 1}
	<path d="M{path}" />
	{#each marks as { t, x, y }, i (t)}
		<circle class:passed={t <= clock} cx={scale.x(x)} cy={scale.y(y)} r={(i + 1) % 5 === 0 ? 4 : 2.2} />
	{/each}
	{#if flying}
		<circle class="head" class:burning={now.burning} cx={scale.x(now.x)} cy={scale.y(now.y)} r="7" />
		<text x={scale.x(now.x)} y={scale.y(now.y) - 14}>{Math.floor(clock)}s</text>
	{:else if clock !== Infinity}
		<circle class="impact" cx={scale.x(now.x)} cy={scale.y(now.y)} r={24 + (clock - arrival) * 50} style:opacity={1 - (clock - arrival) / PAUSE} />
	{/if}
{/if}

<style>
	path {
		fill: none;
		stroke: var(--threat);
		stroke-width: 1.500;
		stroke-opacity: 0.6;
	}
	circle {
		fill: var(--ground);
		stroke: var(--threat);
	}
	.passed {
		fill: var(--threat);
	}
	.head {
		fill: var(--threat);
		stroke: var(--ground);
		stroke-width: 2;
	}
	.burning {
		filter: drop-shadow(0 0 7px var(--threat));
	}
	.impact {
		fill: none;
		stroke: var(--threat);
		stroke-width: 3;
	}
	text {
		text-anchor: middle;
		font-size: 14px;
		font-weight: 680;
		font-variant-numeric: tabular-nums;
		fill: var(--ink);
		paint-order: stroke;
		stroke: var(--ground);
		stroke-width: 4px;
	}
</style>
