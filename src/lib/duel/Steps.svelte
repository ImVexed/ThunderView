<script lang="ts">
	import { km } from '#lib/model/labels.ts';
	import type { Duel, Moment } from './duel.ts';

	/** Each step of the pass on one line, so the gap between the two marks is the lead. */
	let { duel, names, clock = $bindable() }: { duel: Duel; names: [string, string]; clock: number } = $props();

	const ROWS: { moment: Moment; label: string }[] = [
		{ moment: 'sees', label: 'Sees the other' },
		{ moment: 'locks', label: 'Locks on' },
		{ moment: 'shoots', label: 'Shoots' },
		{ moment: 'active', label: 'Seeker goes active' },
		{ moment: 'hits', label: 'Missile hits' }
	];
	const TOP = 4;
	const BOTTOM = 26;
	let width = $state(1200);
	/** Narrow screens put the words above the line rather than beside it. */
	const ROW = $derived(width > 700 ? 30 : 48);
	const left = $derived(width > 700 ? 170 : 34);
	const right = $derived(width > 700 ? 190 : 34);
	const plot = $derived(width - left - right);
	const x = (time: number) => left + (time / duel.length) * plot;
	const height = $derived(ROWS.length * ROW + TOP + BOTTOM);
	const ticks = $derived.by(() => {
		const gap = [5, 10, 20, 50, 100].find((step) => duel.start / 1000 / step <= width / 130) ?? 50;
		return Array.from({ length: Math.floor(duel.start / 1000 / gap) + 1 }, (_, i) => i * gap);
	});
	const rows = $derived(
		ROWS.map((row) => {
			const marks = duel.sides.map((side) => side.happenings.find(({ moment }) => moment === row.moment));
			const [a, b] = marks;
			let lead = '';
			if (a && b) {
				const seconds = Math.abs(a.time - b.time);
				lead = a.time + b.time === 0 ? 'Both from the start' : seconds < 0.05 ? 'Even' : `${names[a.time < b.time ? 0 : 1]} by ${seconds.toFixed(1)} s`;
			} else if (a || b) lead = `Only ${names[a ? 0 : 1]}`;
			else lead = 'Neither';
			return { ...row, marks, lead };
		})
	);
</script>

<div bind:clientWidth={width}>
	<svg {width} {height} role="img" aria-label={rows.map(({ label, lead }) => `${label}: ${lead}`).join('. ')}>
		{#each ticks as distance (distance)}
			{@const at = x((duel.start - distance * 1000) / duel.closing)}
			<line class="grid" x1={at} x2={at} y1={TOP} y2={height - BOTTOM} />
			<text class="axis" x={at} y={height - 12} text-anchor={distance === 0 ? 'end' : 'middle'}>{distance}{distance === 0 ? ' km apart' : ''}</text>
		{/each}
		{#each rows as { moment, label, marks, lead }, i (moment)}
			{@const y = TOP + ROW * (i + 0.5) + (width > 700 ? 0 : 8)}
			<text class="label" x={0} y={width > 700 ? y + 5 : y - 16}>{label}</text>
			{#if marks[0] && marks[1]}
				<line class={marks[0].time < marks[1].time ? 'lead you' : 'lead threat'} x1={x(marks[0].time)} x2={x(marks[1].time)} y1={y} y2={y} />
			{/if}
			{#each marks as mark, side (side)}
				{#if mark}
					{@const other = marks[1 - side]}
					{@const before = other ? mark.time < other.time || (mark.time === other.time && side === 0) : x(mark.time) > width / 2}
					<circle class={side === 0 ? 'you' : 'threat'} class:passed={mark.time <= clock} cx={x(mark.time)} cy={y} r="7" />
					<text class="value" x={x(mark.time) + (before ? -13 : 13)} y={y + 4.5} text-anchor={before ? 'end' : 'start'}>{km(mark.distance, 0)}</text>
				{/if}
			{/each}
			<text class="result" x={width} y={width > 700 ? y + 5 : y - 16}>{lead}</text>
		{/each}
		<line class="now" x1={x(clock)} x2={x(clock)} y1={0} y2={height - BOTTOM} />
	</svg>
	<input type="range" min="0" max={duel.length} step="0.1" bind:value={clock} aria-label="Time" aria-valuetext="{clock.toFixed(1)} seconds" style:margin-left="{left - 9}px" style:width="{plot + 18}px" />
</div>

<style>
	div {
		min-width: 0;
	}
	.you {
		--side: var(--you);
	}
	.threat {
		--side: var(--threat);
	}
	.grid {
		stroke: var(--line);
	}
	.axis {
		fill: var(--ink-3);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
	}
	.label {
		font-weight: 600;
		fill: var(--ink);
	}
	.result {
		text-anchor: end;
		fill: var(--ink-2);
		font-size: 14px;
		font-variant-numeric: tabular-nums;
	}
	.lead {
		stroke: var(--side);
		stroke-width: 4;
		stroke-opacity: 0.45;
	}
	circle {
		fill: var(--ground);
		stroke: var(--side);
		stroke-width: 2.5;
	}
	.passed {
		fill: var(--side);
	}
	.value {
		fill: var(--ink);
		font-size: 13px;
		font-variant-numeric: tabular-nums;
		paint-order: stroke;
		stroke: var(--ground);
		stroke-width: 4px;
	}
	.now {
		stroke: var(--ink);
		stroke-width: 1.500;
	}
</style>
