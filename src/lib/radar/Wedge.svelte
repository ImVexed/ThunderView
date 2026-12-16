<script lang="ts">
	import type { GroundRadar } from '#lib/model/types.ts';
	import type { SkyScale } from '#lib/sky/SkyPlot.svelte';

	/** The slice of sky a radar searches, seen from the side. */
	let { radar, range, seen, scale }: { radar: GroundRadar; range: number; seen: boolean; scale: SkyScale } = $props();

	const glow = $props.id();
	const RAD = Math.PI / 180;

	function slice([low, high]: [number, number], far: number): string {
		const from = Math.max(0, low);
		const to = Math.min(180, high);
		const arc = Array.from({ length: 41 }, (_, i) => {
			const angle = (from + ((to - from) * i) / 40) * RAD;
			return `${scale.x(far * Math.cos(angle)).toFixed(1)} ${scale.y(far * Math.sin(angle)).toFixed(1)}`;
		});
		return `M${scale.x(0)} ${scale.y(0)}L${arc.join('L')}Z`;
	}
</script>

<defs>
	<radialGradient id={glow} gradientUnits="userSpaceOnUse" cx={scale.x(0)} cy={scale.y(0)} r={Math.min(scale.x(range), scale.width * 1.1)}>
		<stop offset="0" stop-opacity="0.75" />
		<stop offset="0.35" stop-opacity="0.3" />
		<stop offset="1" stop-opacity="0.09" />
	</radialGradient>
</defs>
{#each radar.patterns.filter(({ halfAzimuth }) => halfAzimuth >= radar.patterns[0].halfAzimuth) as pattern (pattern.label + pattern.refresh)}
	<path d={slice(pattern.elevation, range)} class:seen fill="url(#{glow})" />
{/each}

<style>
	stop {
		stop-color: var(--night);
	}
	path {
		fill-opacity: 0.5;
		stroke: var(--night);
		stroke-opacity: 0.7;
		stroke-width: 1.500;
	}
	.seen {
		fill-opacity: 1;
	}
</style>
