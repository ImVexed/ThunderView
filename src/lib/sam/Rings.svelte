<script lang="ts">
	import type { Sam } from '#lib/model/types.ts';
	import type { SkyScale } from '#lib/sky/SkyPlot.svelte';
	import { longestTime } from '#lib/sim/reach.ts';
	import { envelopePath, labelPoint, ringPath, ringTimes } from './rings.ts';

	let { sam, scale }: { sam: Sam; scale: SkyScale } = $props();

	const clip = $props.id();
	const project = $derived((x: number, y: number): [number, number] => [scale.x(x), scale.y(y)]);
	const envelope = $derived(envelopePath(sam.reach, project));
	const longest = $derived(longestTime(sam.reach));
	// Outermost first. Rings stack, so the less time there is, the hotter the glow.
	const rings = $derived(ringTimes(sam.reach).map((seconds) => ({ seconds, path: ringPath(sam.reach, seconds, project) })).reverse());
	const labels = $derived(
		rings.flatMap(({ seconds }) => {
			const point = labelPoint(sam.reach, seconds, scale.height / scale.width / 1.6);
			if (!point) return [];
			const [x, y] = project(...point);
			return x < scale.width - 20 && x > 24 && y > 16 ? [{ seconds, x, y }] : [];
		})
	);
</script>

<defs><clipPath id={clip}><path d={envelope} /></clipPath></defs>
<g clip-path="url(#{clip})">
	<rect width={scale.width} height={scale.height} class="heat" style:--glow={0.04} />
	{#each rings as { seconds, path } (seconds)}
		<path d={path} class="heat" style:--glow={0.012 + 0.3 * (1 - seconds / longest) ** 3} />
	{/each}
	{#each rings as { seconds, path } (seconds)}
		<path d={path} class="edge" />
	{/each}
</g>
<path d={envelope} class="limit" />
{#each labels as { seconds, x, y } (seconds)}
	<text {x} {y} dy="4">{seconds}s</text>
{/each}

<style>
	.heat {
		fill: rgb(var(--heat) / var(--glow));
	}
	.edge {
		fill: none;
		stroke: rgb(var(--heat) / 0.42);
	}
	.limit {
		fill: none;
		stroke: var(--ink);
		stroke-width: 2;
		stroke-linejoin: round;
	}
	text {
		text-anchor: middle;
		font-size: 13px;
		font-weight: 640;
		fill: var(--ink);
		paint-order: stroke;
		stroke: var(--ground);
		stroke-width: 4px;
		stroke-linejoin: round;
	}
</style>
