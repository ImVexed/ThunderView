<script lang="ts">
	import type { Point } from '#lib/scene/solids.ts';

	/** The target from the side, with what one row's missile reaches and its radar sees. Every row uses the same scale. */
	let { reach, beam, target, inside }: { reach: Point[] | null; beam: Point[] | null; target: Point; inside: boolean } = $props();
	const WIDTH = 66;
	const HEIGHT = 23;
	const scale = $derived(Math.min((WIDTH - 8) / Math.max(1, target[0] * 1.6), (HEIGHT - 6) / Math.max(0.5, target[1] * 1.35)));
	const path = (points: Point[]) => `M0 ${HEIGHT}${points.map(([x, y]) => `L${(x * scale).toFixed(1)} ${(HEIGHT - y * scale).toFixed(1)}`).join('')}Z`;
</script>

<svg width={WIDTH} height={HEIGHT} viewBox="0 0 {WIDTH} {HEIGHT}" aria-hidden="true">
	{#if reach}<path d={path(reach)} />{/if}
	{#if beam}<path class="beam" d={path(beam)} />{/if}
	<circle class:inside cx={target[0] * scale} cy={HEIGHT - target[1] * scale} r="3.2" />
</svg>

<style>
	svg {
		display: block;
		overflow: hidden;
		border-bottom: 1px solid var(--line-strong);
	}
	path {
		fill: var(--you);
		fill-opacity: 0.35;
		stroke: var(--you);
		stroke-width: 1;
	}
	.beam {
		fill: none;
		stroke: var(--ink-3);
		stroke-dasharray: 3 2;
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
