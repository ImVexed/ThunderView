<script lang="ts">
	import { km } from '#lib/model/labels.ts';
	import { gridStep } from '#lib/scene/solids.ts';

	interface Line {
		name: string;
		colour: string;
		/** Farthest launch in metres at each altitude; 0 where the files give none. */
		closing: number[];
		running: number[];
	}
	/** How far away a missile can be launched at each altitude: solid at a target flying in, dashed at one flying away. */
	let { lines, altitudes }: { lines: Line[]; altitudes: number[] } = $props();

	const HEIGHT = 220;
	const PAD = { left: 44, right: 14, top: 10, bottom: 22 };
	let width = $state(500);
	const farthest = $derived(Math.max(1000, ...lines.flatMap(({ closing, running }) => [...closing, ...running])) * 1.04);
	const step = $derived(gridStep(farthest, 6));
	const x = (metres: number) => PAD.left + (metres / farthest) * (width - PAD.left - PAD.right);
	const y = (altitude: number) => HEIGHT - PAD.bottom - (altitude / altitudes.at(-1)!) * (HEIGHT - PAD.top - PAD.bottom);
	const path = (ranges: number[]) => ranges.flatMap((range, i) => (range ? [`${x(range).toFixed(1)} ${y(altitudes[i]).toFixed(1)}`] : [])).map((point, i) => `${i ? 'L' : 'M'}${point}`).join('');
</script>

<div bind:clientWidth={width}>
	<svg {width} height={HEIGHT} role="img" aria-label="Farthest launch by altitude for {lines.map(({ name }) => name).join(', ')}">
		{#each { length: Math.floor(farthest / step) + 1 } as _, i (i)}
			<line x1={x(i * step)} x2={x(i * step)} y1={PAD.top} y2={HEIGHT - PAD.bottom} />
			<text x={x(i * step)} y={HEIGHT - 6} text-anchor="middle">{(i * step) / 1000}{i ? '' : ' km'}</text>
		{/each}
		{#each altitudes as altitude (altitude)}
			<line x1={PAD.left} x2={width - PAD.right} y1={y(altitude)} y2={y(altitude)} />
			<text x={PAD.left - 6} y={y(altitude) + 4} text-anchor="end">{altitude / 1000} km</text>
		{/each}
		{#each lines as { name, colour, closing, running } (name)}
			{#each [closing, running] as ranges, i (i)}
				<path d={path(ranges)} class:running={i === 1} style:stroke={colour} />
				{#each ranges as range, level (level)}
					{#if range}<circle cx={x(range)} cy={y(altitudes[level])} r="4" style:fill={i ? 'var(--panel)' : colour} style:stroke={colour}><title>{name}: {km(range)} km at a target {i ? 'flying away' : 'flying in'}, {altitudes[level] / 1000} km up</title></circle>{/if}
				{/each}
			{/each}
		{/each}
	</svg>
</div>

<style>
	div {
		min-width: 0;
	}
	svg {
		display: block;
	}
	line {
		stroke: var(--line);
	}
	path {
		fill: none;
		stroke-width: 2.5;
		stroke-linejoin: round;
	}
	.running {
		stroke-dasharray: 6 4;
	}
	circle {
		stroke-width: 2;
	}
	text {
		fill: var(--ink-3);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
</style>
