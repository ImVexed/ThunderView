<script lang="ts" generics="Row extends { id: string; name: string }">
	import { axisOf, labelsThatFit } from '#lib/charts/scale.ts';
	import type { Column } from './CompareTable.svelte';
	import { standing } from './heat.ts';
	import { colourOf, toggle } from './picks.ts';

	/** Every row as a point between two columns of the table, so that the best of all stand at the edge. */
	let {
		rows, columns, x = $bindable(), y = $bindable(), picks = $bindable(), hovered = $bindable(), shape
	}: { rows: Row[]; columns: Column<Row>[]; x: string; y: string; picks: string[]; hovered?: string; shape: (row: Row) => 'circle' | 'square' | 'triangle' } = $props();

	const PAD = { left: 40, right: 14, top: 10, bottom: 22 };
	const HEIGHT = 330;
	let width = $state(600);

	const axes = $derived(columns.filter(({ better }) => better));
	const named = (key: string) => axes.find((column) => column.key === key) ?? axes[0];
	const [across, up] = $derived([named(x), named(y)]);
	const placed = $derived(
		rows.flatMap((row) => {
			const [a, b] = [across.value(row), up.value(row)];
			return typeof a === 'number' && typeof b === 'number' ? [{ row, a, b }] : [];
		})
	);
	const flat = $derived(axisOf(placed.map(({ a }) => a)));
	const tall = $derived(axisOf(placed.map(({ b }) => b)));
	const px = (value: number) => PAD.left + flat.at(value) * (width - PAD.left - PAD.right);
	const py = (value: number) => HEIGHT - PAD.bottom - tall.at(value) * (HEIGHT - PAD.top - PAD.bottom);

	/** Picked rows are named first, then those that stand out on both axes, as far as there is room. */
	const points = $derived.by(() => {
		const [sideways, upwards] = [standing(placed.map(({ a }) => a), across.better!), standing(placed.map(({ b }) => b), up.better!)];
		return placed
			.map((point, i) => ({ ...point, x: px(point.a), y: py(point.b), width: point.row.name.length * 6.6, colour: colourOf(picks, point.row.id), worth: Math.max(sideways[i] ?? 0, upwards[i] ?? 0) + (sideways[i] ?? 0) * (upwards[i] ?? 0) }))
			.sort((p, q) => Number(!!q.colour) - Number(!!p.colour) || q.worth - p.worth);
	});
	const labelled = $derived(labelsThatFit(points, width));
	const PATHS = { circle: 'M-4.5 0a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0Z', square: 'M-4-4H4V4H-4Z', triangle: 'M0-5.5L5.2 4H-5.2Z' };
	/** Distances are held in metres. */
	const onAxis = (column: Column<Row>, value: number) => (column.unit === 'km' ? value / 1000 : value);
	const inWords = (column: Column<Row>, row: Row) => `${column.label} ${column.text ? column.text(row) : column.value(row)}${column.unit ? ` ${column.unit}` : ''}`;
</script>

{#snippet choose(label: string, key: string, set: (key: string) => void)}
	<select class="field" aria-label={label} value={key} onchange={(event) => set(event.currentTarget.value)}>
		{#each axes as column (column.key)}<option value={column.key}>{column.label}{column.unit ? `, ${column.unit}` : ''}</option>{/each}
	</select>
{/snippet}

<div class="axes">{@render choose('Upwards', up.key, (key) => (y = key))} against {@render choose('Across', across.key, (key) => (x = key))}</div>
<div class="map" bind:clientWidth={width}>
	<svg {width} height={HEIGHT} role="group" aria-label="{up.label} against {across.label}">
		{#each flat.ticks as tick (tick)}<line x1={px(tick)} x2={px(tick)} y1={PAD.top} y2={HEIGHT - PAD.bottom} /><text x={px(tick)} y={HEIGHT - 6} text-anchor="middle">{onAxis(across, tick)}</text>{/each}
		{#each tall.ticks as tick (tick)}<line x1={PAD.left} x2={width - PAD.right} y1={py(tick)} y2={py(tick)} /><text x={PAD.left - 6} y={py(tick) + 4} text-anchor="end">{onAxis(up, tick)}</text>{/each}
		{#each points.toReversed() as point (point.row.id)}
			<g
				class:picked={point.colour}
				class:hovered={hovered === point.row.id}
				style:--slot={point.colour}
				transform="translate({point.x} {point.y})"
				role="button"
				tabindex="-1"
				aria-label="Compare {point.row.name}"
				onclick={() => (picks = toggle(picks, point.row.id))}
				onkeydown={(event) => { if (event.key === 'Enter') picks = toggle(picks, point.row.id); }}
				onpointerenter={() => (hovered = point.row.id)}
				onpointerleave={() => (hovered = undefined)}
			>
				<title>{point.row.name}: {inWords(up, point.row)}, {inWords(across, point.row)}</title>
				<circle class="reach" r="11" />
				<path d={PATHS[shape(point.row)]} />
			</g>
		{/each}
		{#each points as point, i (point.row.id)}
			{#if labelled.has(i) || hovered === point.row.id}<text class="name" class:strong={point.colour || hovered === point.row.id} x={point.x + 8} y={point.y + 4}>{point.row.name}</text>{/if}
		{/each}
	</svg>
</div>

<style>
	.axes {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		color: var(--ink-2);
	}
	.map {
		min-width: 0;
		border: 1px solid var(--line);
		background: var(--panel);
	}
	svg {
		display: block;
	}
	line {
		stroke: var(--line);
	}
	text {
		fill: var(--ink-3);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.name {
		fill: var(--ink-2);
		font-stretch: 86%;
		pointer-events: none;
		paint-order: stroke;
		stroke: var(--panel);
		stroke-width: 3px;
	}
	.strong {
		fill: var(--ink);
		font-weight: 680;
	}
	g {
		cursor: pointer;
	}
	.reach {
		fill: transparent;
	}
	path {
		fill: var(--ink-3);
		stroke: var(--panel);
		stroke-width: 1;
	}
	.hovered path {
		fill: var(--ink);
		scale: 1.4;
	}
	.picked path {
		fill: var(--slot);
		scale: 1.5;
	}
</style>
