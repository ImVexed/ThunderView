<script lang="ts">
	import { gridStep } from '#lib/scene/solids.ts';
	import type { Sample } from '#lib/sim/missile.ts';

	/** Speed over time, drawn thick while the motor burns. */
	let { lines, title = 'Speed, m/s' }: { lines: { name: string; colour: string; samples: Sample[]; hit: boolean; marks?: { t: number; label: string }[] }[]; title?: string } = $props();

	const PAD = { left: 40, right: 12, top: 8, bottom: 20 };
	let width = $state(600);
	let height = $state(170);
	const longest = $derived(Math.max(1, ...lines.map(({ samples }) => samples.at(-1)?.t ?? 0)));
	const fastest = $derived(Math.max(1, ...lines.flatMap(({ samples }) => samples.map(({ speed }) => speed))) * 1.05);
	const x = (t: number) => PAD.left + (t / longest) * (width - PAD.left - PAD.right);
	const y = (speed: number) => height - PAD.bottom - (speed / fastest) * (height - PAD.top - PAD.bottom);
	const path = (samples: Sample[]) => samples.map(({ t, speed }, i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(speed).toFixed(1)}`).join('');
	const ticks = (top: number, count: number) => {
		const step = gridStep(top, count);
		return Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => +(i * step).toFixed(3));
	};
	let at = $state<number | null>(null);
	const read = $derived(
		at === null ? [] : lines.flatMap((line) => {
			const sample = line.samples.find(({ t }) => t >= at!);
			return sample ? [{ ...line, sample }] : [];
		})
	);
	function point(event: PointerEvent) {
		const t = ((event.offsetX - PAD.left) / (width - PAD.left - PAD.right)) * longest;
		at = t >= 0 && t <= longest ? t : null;
	}
</script>

<figure>
	<figcaption><h2>{title}</h2><span>thick while the motor burns</span></figcaption>
	<div bind:clientWidth={width} bind:clientHeight={height}>
		<svg {width} {height} role="img" aria-label="{title} of {lines.map(({ name }) => name).join(', ')}" onpointermove={point} onpointerleave={() => (at = null)}>
			{#each ticks(fastest, 3) as speed (speed)}
				<line class="grid" x1={PAD.left} x2={width - PAD.right} y1={y(speed)} y2={y(speed)} />
				<text x={PAD.left - 5} y={y(speed) + 4} text-anchor="end">{speed}</text>
			{/each}
			{#each ticks(longest, 7) as t (t)}<text x={x(t)} y={height - 5} text-anchor="middle">{t} s</text>{/each}
			{#each lines as { name, colour, samples, hit, marks } (name)}
				{@const last = samples.at(-1)}
				<path d={path(samples)} style:stroke={colour} />
				<path class="burning" d={path(samples.filter(({ burning }) => burning))} style:stroke={colour} />
				{#each marks ?? [] as mark (mark.label)}
					{@const sample = samples.find(({ t }) => t >= mark.t)}
					{#if sample}<circle cx={x(sample.t)} cy={y(sample.speed)} r="5" style:stroke={colour}><title>{name}: {mark.label}</title></circle>{/if}
				{/each}
				{#if last && hit}<circle class="end" cx={x(last.t)} cy={y(last.speed)} r="4" style:fill={colour} />{/if}
			{/each}
			{#if at !== null}<line class="now" x1={x(at)} x2={x(at)} y1={PAD.top} y2={height - PAD.bottom} />{/if}
		</svg>
		{#if read.length && at !== null}
			<div class="tip num" style:left="{x(at)}px" class:flip={at > longest * 0.6}>
				<b>{at.toFixed(1)} s</b>
				{#each read as { name, colour, sample } (name)}<span><i style:background={colour}></i>{name} <b>{Math.round(sample.speed)}</b></span>{/each}
			</div>
		{/if}
	</div>
</figure>

<style>
	figure {
		display: flex;
		flex-direction: column;
		flex: 0 0 auto;
		min-width: 0;
	}
	figcaption {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}
	figcaption span {
		color: var(--ink-3);
		font-size: 12px;
	}
	figure > div {
		position: relative;
		height: 165px;
	}
	svg {
		position: absolute;
	}
	path {
		fill: none;
		stroke-width: 2;
		stroke-linejoin: round;
	}
	.burning {
		stroke-width: 5;
	}
	.grid {
		stroke: var(--line);
	}
	.now {
		stroke: var(--ink-2);
	}
	circle {
		fill: var(--ground);
		stroke-width: 2.5;
	}
	.end {
		stroke: none;
	}
	text {
		fill: var(--ink-3);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	.tip {
		position: absolute;
		top: 4px;
		display: grid;
		margin-left: 10px;
		padding: 4px 8px;
		border: 1px solid var(--line-strong);
		background: var(--raised);
		pointer-events: none;
		white-space: nowrap;
		font-size: 12px;
	}
	.flip {
		translate: calc(-100% - 20px);
	}
	i {
		display: inline-block;
		width: 9px;
		height: 9px;
		margin-right: 5px;
	}
</style>
