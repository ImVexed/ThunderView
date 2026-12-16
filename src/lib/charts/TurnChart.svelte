<script lang="ts">
	import { gridStep } from '#lib/scene/solids.ts';
	import { km } from '#lib/model/labels.ts';

	/** Half circles flown from one point at each missile's pull limit, seen from above at one scale. */
	let { turns }: { turns: { name: string; colour: string; radius: number; reversal: number }[] } = $props();

	const HEIGHT = 165;
	const PAD = 10;
	let width = $state(420);
	const widest = $derived(Math.max(100, ...turns.map(({ radius }) => radius)));
	const scale = $derived(Math.min((width - 2 * PAD) / (2 * widest), (HEIGHT - 30) / widest));
	const floor = HEIGHT - 20;
	const step = $derived(gridStep(2 * widest, 5));
	const x = (metres: number) => PAD + metres * scale;
</script>

<div bind:clientWidth={width}>
	<svg {width} height={HEIGHT} role="img" aria-label={turns.map(({ name, radius }) => `${name}: ${km(radius)} km radius`).join('. ')}>
		{#each { length: Math.floor((2 * widest) / step) + 1 } as _, i (i)}
			<line class="grid" x1={x(i * step)} x2={x(i * step)} y1="4" y2={floor} />
			<text x={x(i * step)} y={HEIGHT - 5} text-anchor={i ? 'middle' : 'start'}>{+((i * step) / 1000).toFixed(2)}{i ? '' : ' km'}</text>
		{/each}
		{#each turns.toSorted((a, b) => b.radius - a.radius) as { name, colour, radius } (name)}
			<path d="M{x(0)} {floor}A{radius * scale} {radius * scale} 0 0 1 {x(2 * radius)} {floor}" style:stroke={colour} style:fill={colour} />
		{/each}
	</svg>
	<ul class="num">
		{#each turns as { name, colour, radius, reversal } (name)}
			<li><i style:background={colour}></i>{name} <b>{km(radius)} km</b>, {reversal.toFixed(1)} s</li>
		{/each}
	</ul>
</div>

<style>
	div {
		min-width: 0;
	}
	path {
		fill-opacity: 0.1;
		stroke-width: 2.5;
	}
	.grid {
		stroke: var(--line);
	}
	text {
		fill: var(--ink-3);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 14px;
		font-size: 12px;
	}
	i {
		display: inline-block;
		width: 9px;
		height: 9px;
		margin-right: 5px;
	}
</style>
