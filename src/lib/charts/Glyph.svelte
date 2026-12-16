<script lang="ts">
	import type { Point } from '#lib/scene/solids.ts';

	/** The sky around your jet with what one row covers of it. Every row uses the same scale. */
	let { shapes, jet, inside }: { shapes: Point[][]; jet: Point; inside: boolean } = $props();
	const WIDTH = 66;
	const HEIGHT = 21;
	const scale = $derived(Math.min((WIDTH - 8) / Math.max(1, jet[0] * 1.6), (HEIGHT - 6) / Math.max(0.5, jet[1] * 1.35)));
	const path = (points: Point[]) => `M0 ${HEIGHT}${points.map(([x, y]) => `L${(x * scale).toFixed(1)} ${(HEIGHT - y * scale).toFixed(1)}`).join('')}Z`;
</script>

<svg width={WIDTH} height={HEIGHT} viewBox="0 0 {WIDTH} {HEIGHT}" aria-hidden="true">
	{#each shapes as shape, i (i)}<path d={path(shape)} />{/each}
	<circle class:inside cx={jet[0] * scale} cy={HEIGHT - jet[1] * scale} r="3.2" />
</svg>

<style>
	svg {
		overflow: hidden;
		border-bottom: 1px solid var(--line-strong);
	}
	path {
		fill: var(--you);
		fill-opacity: 0.35;
		stroke: var(--you);
		stroke-width: 1;
	}
	circle {
		fill: var(--panel);
		stroke: var(--ink);
		stroke-width: 1.5;
	}
	.inside {
		fill: var(--ink);
	}
</style>
