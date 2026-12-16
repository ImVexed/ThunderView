<script lang="ts" module>
	export interface SkyScale {
		width: number;
		height: number;
		/** Pixels from metres. */
		x: (metres: number) => number;
		y: (metres: number) => number;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { jet } from '#lib/state/jet.svelte.ts';
	import { km } from '#lib/model/labels.ts';
	import JetIcon from './JetIcon.svelte';

	let { range, ceiling, layer, label }: { range: number; ceiling: number; layer: Snippet<[SkyScale]>; label: string } = $props();

	const LEFT = 46;
	const BOTTOM = 30;
	const TOP = 10;
	let width = $state(1100);
	let grabbed = $state(false);
	const clip = $props.id();

	/** True to scale where that fits on a screen, so climb angles look right. */
	const height = $derived(Math.round(Math.min(680, Math.max(240, ((width - LEFT) * ceiling) / range))) + TOP + BOTTOM);

	const scale = $derived.by((): SkyScale => {
		const w = Math.max(width - LEFT - 8, 100);
		const h = height - TOP - BOTTOM;
		return { width: w, height: h, x: (metres) => (metres / range) * w, y: (metres) => h - (metres / ceiling) * h };
	});

	/** Round gaps between grid lines, at most `count` of them. */
	function ticks(end: number, count: number): number[] {
		const gap = [500, 1000, 2000, 5000, 10000, 20000, 50000].find((step) => end / step <= count) ?? 50000;
		return Array.from({ length: Math.floor(end / gap + 1e-6) }, (_, i) => (i + 1) * gap);
	}

	function place(event: PointerEvent & { currentTarget: SVGSVGElement }) {
		const box = event.currentTarget.getBoundingClientRect();
		const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
		jet.distance = Math.round(clamp(((event.clientX - box.left - LEFT) / scale.width) * range, 200, range) / 50) * 50;
		jet.altitude = Math.round(clamp((1 - (event.clientY - box.top - TOP) / scale.height) * ceiling, 50, ceiling) / 50) * 50;
	}
	const columns = $derived(Math.max(3, Math.min(10, Math.floor(width / 80))));
	const at = $derived({ x: scale.x(Math.min(jet.distance, range)), y: scale.y(Math.min(jet.altitude, ceiling)) });
</script>

<div bind:clientWidth={width}>
	<!-- Dragging is a shortcut: the sliders beside every plot set the same two numbers. -->
	<svg
		{width}
		{height}
		role="img"
		aria-label={label}
		class:grabbed
		onpointerdown={(event) => {
			event.currentTarget.setPointerCapture(event.pointerId);
			grabbed = true;
			place(event);
		}}
		onpointermove={(event) => grabbed && place(event)}
		onpointerup={() => (grabbed = false)}
		onpointercancel={() => (grabbed = false)}
	>
		<defs><clipPath id={clip}><rect width={scale.width} height={scale.height} /></clipPath></defs>
		<g transform="translate({LEFT} {TOP})">
			{#each ticks(ceiling, 6) as altitude (altitude)}
				<line class="grid" x2={scale.width} y1={scale.y(altitude)} y2={scale.y(altitude)} />
				<text class="axis" x="-8" y={scale.y(altitude) + 4} text-anchor="end">{km(altitude, altitude % 1000 ? 1 : 0)}</text>
			{/each}
			<g clip-path="url(#{clip})">{@render layer(scale)}</g>
			<line class="floor" x1={-LEFT} x2={scale.width + 8} y1={scale.height} y2={scale.height} />
			{#each ticks(range, columns) as distance (distance)}
				<line class="tick" x1={scale.x(distance)} x2={scale.x(distance)} y1={scale.height} y2={scale.height + 5} />
				<text class="axis" x={scale.x(distance)} y={scale.height + 20} text-anchor={distance === range ? 'end' : 'middle'}>{km(distance, distance % 1000 ? 1 : 0)}{distance === ticks(range, columns).at(-1) ? ' km' : ''}</text>
			{/each}
			<text class="axis" x="-8" y="4" text-anchor="end">{scale.y(ticks(ceiling, 6).at(-1) ?? 0) > 16 ? 'km' : ''}</text>
			<g class="jet" transform="translate({at.x} {at.y})">
				<circle r="24" />
				<JetIcon />
			</g>
		</g>
	</svg>
</div>

<style>
	div {
		min-width: 0;
	}
	svg {
		cursor: crosshair;
		touch-action: pan-y;
		user-select: none;
		overflow: hidden;
	}
	.grid {
		stroke: var(--line);
	}
	.floor {
		stroke: var(--line-strong);
	}
	.tick {
		stroke: var(--line-strong);
	}
	.axis {
		fill: var(--ink-3);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.jet {
		fill: var(--you);
		cursor: grab;
	}
	.jet circle {
		fill: var(--you);
		fill-opacity: 0.16;
		stroke: var(--you);
		stroke-opacity: 0.7;
	}
	.grabbed,
	.grabbed .jet {
		cursor: grabbing;
	}
</style>
