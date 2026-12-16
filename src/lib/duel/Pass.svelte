<script lang="ts">
	import { km } from '#lib/model/labels.ts';
	import JetIcon from '#lib/sky/JetIcon.svelte';
	import type { Contender, Duel, Moment, Side } from './duel.ts';

	/** The two jets closing on each other, seen from above, with what each can see drawn to scale. */
	let { duel, contenders, clock }: { duel: Duel; contenders: [Contender, Contender]; clock: number } = $props();

	const MARGIN = 34;
	const DEG = Math.PI / 180;
	/** How much larger than its outline the missile is drawn, and how far its nose is from its middle. */
	const SIZE = 1.35;
	const NOSE = 15 * SIZE;
	let width = $state(1200);
	let height = $state(340);
	const clip = $props.id();
	const middle = $derived(height / 2);
	const scale = $derived((width - 2 * MARGIN) / duel.start);
	const places = $derived([MARGIN + duel.sides[0].speed * clock * scale, width - MARGIN - duel.sides[1].speed * clock * scale]);
	const gap = $derived(Math.max(0, duel.start - duel.closing * clock));

	/** A fan of sky ahead of a point that faces right, or left for the second jet. */
	function fan(x: number, range: number, halfAngle: number, direction: 1 | -1, y = middle): string {
		const r = range * scale;
		const angle = Math.min(halfAngle, 88) * DEG;
		const dx = direction * r * Math.cos(angle);
		const dy = r * Math.sin(angle);
		return `M${x} ${y}L${x + dx} ${y - dy}A${r} ${r} 0 0 ${direction > 0 ? 1 : 0} ${x + dx} ${y + dy}Z`;
	}
	/** The edges of a fan with their names, taking edges that nearly coincide together. */
	function edges(side: Side): { text: string; range: number }[] {
		const out: { text: string; range: number }[] = [];
		for (const [text, range] of [['sees', side.sees], ['locks', side.locks], ['shoots', side.shoots]] as const) {
			const last = out.at(-1);
			if (last && last.range - range < 105 / scale) last.text += `, ${text}`;
			else if (range) out.push({ text, range });
		}
		return out;
	}
	const happened = (side: Side, moment: Moment) => side.happenings.find((happening) => happening.moment === moment && happening.time <= clock);

	const missiles = $derived(
		duel.sides.map((side, i) => {
			const launch = happened(side, 'shoots');
			if (!launch || !side.shot.length) return null;
			const step = (clock - launch.time) * 10;
			const over = step >= side.shot.length - 1;
			const before = side.shot[Math.min(side.shot.length - 1, Math.floor(step))];
			const after = side.shot[Math.min(side.shot.length - 1, Math.floor(step) + 1)];
			const flown = before.x + (after.x - before.x) * (step % 1);
			const at = (metres: number) => (i === 0 ? MARGIN + metres * scale : width - MARGIN - metres * scale);
			return { x: at(side.speed * launch.time + (over ? after.x : flown)), from: at(side.speed * launch.time), burning: before.burning, over, speed: before.speed, active: !!happened(side, 'active') };
		})
	);
	const status = (side: Side, i: number) =>
		happened(side, 'hits') ? 'Missile hits' : missiles[i]?.over ? 'Missile spent' : happened(side, 'active') ? 'Seeker active, free to turn' : happened(side, 'shoots') ? 'Missile away, still guiding' : happened(side, 'locks') ? 'Locked on' : happened(side, 'sees') ? 'Sees the other' : 'Sees nothing';
	/** Grid lines at round distances from the meeting point. */
	const lines = $derived.by(() => {
		const step = [5, 10, 20, 50, 100].find((size) => (size * 1000) * scale > 70) ?? 100;
		return Array.from({ length: Math.floor(duel.start / 1000 / step) + 1 }, (_, i) => MARGIN + i * step * 1000 * scale);
	});
</script>

<div class="pass" bind:clientWidth={width} bind:clientHeight={height}>
	<svg {width} {height} role="img" aria-label="The jets are {km(gap)} km apart">
		<defs>
			<clipPath id="{clip}-0"><rect {width} height={middle} /></clipPath>
			<clipPath id="{clip}-1"><rect {width} y={middle} height={middle} /></clipPath>
		</defs>
		{#each lines as x (x)}<line class="grid" x1={x} x2={x} y1="0" y2={height} />{/each}
		<!-- One jet's view fills the top half and the other's the bottom, so the two never blur together. -->
		{#each duel.sides as side, i (i)}
			{@const half = contenders[i].radar.azimuth[1]}
			<g class={i === 0 ? 'you' : 'threat'} clip-path="url(#{clip}-{i})">
				{#each ['sees', 'locks', 'shoots'] as const as moment (moment)}
					{#if side[moment]}<path class={moment} class:now={happened(side, moment)} d={fan(places[i], side[moment], half, i === 0 ? 1 : -1)} />{/if}
				{/each}
			</g>
			{#each edges(side) as { text, range } (text)}
				{@const x = places[i] + (i === 0 ? 1 : -1) * range * scale}
				{#if x > 110 && x < width - 110}
					<text class="edge" {x} y={middle + (i === 0 ? -14 : 24)} dx={i === 0 ? -7 : 7} text-anchor={i === 0 ? 'end' : 'start'}>{text} {km(range, 0)} km</text>
				{/if}
			{/each}
		{/each}
		<line class="course" x1={places[0]} x2={places[1]} y1={middle} y2={middle} />
		{#each missiles as missile, i (i)}
			{#if missile}
				{@const way = i === 0 ? 1 : -1}
				{@const y = middle + (i === 0 ? -7 : 7)}
				<g class={i === 0 ? 'you' : 'threat'}>
					{#if missile.active && !missile.over}
						<path class="seeker" d={fan(missile.x + way * NOSE, contenders[i].missile?.view?.radar?.activates ?? 0, 14, way, y)} />
					{/if}
					<line class="trail" x1={missile.from} x2={missile.x} y1={y} y2={y} />
					{#if !missile.over}
						<g transform="translate({missile.x} {y}) scale({SIZE * way} {SIZE})">
							{#if missile.burning}<path class="flame" d="M-13 0L-34-3.500-27 0-34 3.500Z" />{/if}
							<path class="missile" d="M15 0L9-2.600H-8L-13-6.500V6.500L-8 2.600H9Z" />
						</g>
						<text class="speed" x={missile.x} y={y + (i === 0 ? -13 : 22)}>{Math.round(missile.speed)} m/s</text>
					{/if}
				</g>
			{/if}
		{/each}
		{#each [0, 1] as i (i)}
			{@const struck = happened(duel.sides[1 - i], 'hits')}
			<g class={i === 0 ? 'you' : 'threat'}>
				<g transform="translate({places[i]} {middle})" class="jet" class:down={struck}><JetIcon scale={1.6} flip={i === 0} /></g>
				{#if struck && clock - struck.time < 12}<circle class="blast" cx={places[i]} cy={middle} r={8 + (clock - struck.time) * 2.6} style:opacity={1 - (clock - struck.time) / 12} />{/if}
			</g>
		{/each}
		<text class="gap" x={width > 600 ? width / 2 : width - 8} y={24} style:text-anchor={width > 600 ? undefined : 'end'}>{km(gap, 0)} km apart</text>
	</svg>
	{#each duel.sides as side, i (i)}
		<p class={i === 0 ? 'left' : 'right'}>{status(side, i)}</p>
	{/each}
</div>

<style>
	.pass {
		position: relative;
		height: 100%;
		min-height: 300px;
		border: 1px solid var(--line);
		background: var(--panel);
		overflow: hidden;
	}
	svg {
		position: absolute;
	}
	.you {
		--side: var(--you);
	}
	.threat {
		--side: var(--threat);
	}
	path {
		stroke: var(--side);
		fill: var(--side);
		stroke-width: 1.500;
	}
	.grid {
		stroke: var(--line);
	}
	.sees,
	.locks,
	.shoots {
		fill-opacity: 0.05;
		stroke-opacity: 0.45;
	}
	.sees.now {
		fill-opacity: 0.12;
	}
	.locks.now {
		fill-opacity: 0.14;
	}
	.shoots {
		stroke-width: 2.500;
		stroke-opacity: 0.8;
	}
	.shoots.now {
		fill-opacity: 0.28;
	}
	.seeker {
		fill-opacity: 0.35;
		stroke: none;
	}
	.trail {
		stroke: var(--side);
		stroke-width: 3;
		stroke-opacity: 0.65;
		stroke-dasharray: 2 3;
	}
	.missile {
		fill: var(--ink);
		stroke: var(--panel);
		stroke-width: 1;
		paint-order: stroke;
	}
	.flame {
		fill: #ffb13d;
		stroke: none;
		animation: flicker 0.12s infinite alternate;
	}
	@keyframes flicker {
		to {
			opacity: 0.55;
		}
	}
	.blast {
		fill: none;
		stroke: #ffb13d;
		stroke-width: 4;
	}
	text {
		fill: var(--ink);
		font-size: 12px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		paint-order: stroke;
		stroke: var(--panel);
		stroke-width: 4px;
		stroke-linejoin: round;
	}
	.speed,
	.gap {
		text-anchor: middle;
	}
	.speed {
		font-size: 11px;
		fill: var(--ink-2);
	}
	.gap {
		font-size: 16px;
	}
	.course {
		stroke: var(--line-strong);
		stroke-width: 1.500;
	}
	.jet {
		fill: var(--side);
		stroke: var(--panel);
		stroke-width: 1;
		paint-order: stroke;
	}
	.jet :global(path) {
		fill: inherit;
		stroke: none;
	}
	.down {
		fill: var(--ink-3);
	}
	p {
		position: absolute;
		padding: 3px 8px;
		border: 1px solid var(--you);
		border-left-width: 5px;
		background: var(--raised);
		font-weight: 640;
	}
	.left {
		top: 8px;
		left: 8px;
	}
	.right {
		bottom: 8px;
		right: 8px;
		border-color: var(--threat);
	}
</style>
