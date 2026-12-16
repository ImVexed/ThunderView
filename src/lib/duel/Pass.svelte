<script lang="ts">
	import { km } from '#lib/model/labels.ts';
	import JetIcon from '#lib/sky/JetIcon.svelte';
	import type { Contender, Duel, Moment, Side } from './duel.ts';

	/** The two jets closing on each other, seen from above, with what each can see drawn to scale. */
	let { duel, contenders, clock }: { duel: Duel; contenders: [Contender, Contender]; clock: number } = $props();

	const HEIGHT = 330;
	const MARGIN = 30;
	let width = $state(1200);
	const clip = $props.id();
	const scale = $derived((width - 2 * MARGIN) / duel.start);
	const places = $derived([MARGIN + duel.sides[0].speed * clock * scale, width - MARGIN - duel.sides[1].speed * clock * scale]);
	const gap = $derived(Math.max(0, duel.start - duel.closing * clock));

	/** A fan of sky ahead of a jet that points right, or left for the second one. */
	function fan(x: number, range: number, halfAngle: number, direction: 1 | -1): string {
		const r = range * scale;
		const angle = (Math.min(halfAngle, 85) * Math.PI) / 180;
		const dx = direction * r * Math.cos(angle);
		const dy = r * Math.sin(angle);
		return `M${x} ${HEIGHT / 2}L${x + dx} ${HEIGHT / 2 - dy}A${r} ${r} 0 0 ${direction > 0 ? 1 : 0} ${x + dx} ${HEIGHT / 2 + dy}Z`;
	}
	/** The edges of a fan with their names, taking edges that nearly coincide together. */
	function edges(side: Side): { text: string; range: number }[] {
		const out: { text: string; range: number }[] = [];
		for (const [text, range] of [['sees', side.sees], ['locks', side.locks], ['shoots', side.shoots]] as const) {
			const last = out.at(-1);
			if (last && last.range - range < 70 / scale) last.text += `, ${text}`;
			else if (range) out.push({ text, range });
		}
		return out;
	}
	const done = (side: Side, moment: Moment) => side.happenings.some((happening) => happening.moment === moment && happening.time <= clock);
	function shotAt(side: Side, i: number): number | null {
		const launch = side.happenings.find(({ moment }) => moment === 'shoots');
		if (!launch || !side.shot.length || clock < launch.time) return null;
		const index = Math.floor((clock - launch.time) * 10);
		if (index >= side.shot.length) return null;
		const flown = (side.speed * launch.time + side.shot[index]) * scale;
		return i === 0 ? MARGIN + flown : width - MARGIN - flown;
	}
	const status = (side: Side) => (done(side, 'hits') ? 'Missile hits' : done(side, 'shoots') ? 'Missile away' : done(side, 'locks') ? 'Locked on' : done(side, 'sees') ? 'Sees the other' : 'Sees nothing');
</script>

<div class="pass" bind:clientWidth={width}>
	<svg {width} height={HEIGHT} role="img" aria-label="The jets are {km(gap)} km apart">
		<defs>
			<clipPath id={clip}><rect {width} height={HEIGHT} rx="8" /></clipPath>
			<clipPath id="{clip}-0"><rect {width} height={HEIGHT / 2} /></clipPath>
			<clipPath id="{clip}-1"><rect {width} y={HEIGHT / 2} height={HEIGHT / 2} /></clipPath>
		</defs>
		<g clip-path="url(#{clip})">
			<rect class="sky" {width} height={HEIGHT} />
			<!-- One jet's view fills the top half and the other's the bottom, so the two never blur together. -->
			{#each duel.sides as side, i (i)}
				{@const half = contenders[i].radar.azimuth[1]}
				<g class={i === 0 ? 'you' : 'threat'} clip-path="url(#{clip}-{i})">
					{#each ['sees', 'locks', 'shoots'] as const as moment (moment)}
						{#if side[moment]}<path class={moment} d={fan(places[i], side[moment], half, i === 0 ? 1 : -1)} />{/if}
					{/each}
				</g>
				{#each edges(side) as { text, range } (text)}
					{@const x = places[i] + (i === 0 ? 1 : -1) * range * scale}
					{#if x > 90 && x < width - 90}
						<text class="edge" {x} y={HEIGHT / 2 + (i === 0 ? -22 : 34)} dx={i === 0 ? -9 : 9} text-anchor={i === 0 ? 'end' : 'start'}>{text}</text>
					{/if}
				{/each}
			{/each}
			<line class="course" x1={places[0]} x2={places[1]} y1={HEIGHT / 2} y2={HEIGHT / 2} />
			{#each duel.sides as side, i (i)}
				{@const shot = shotAt(side, i)}
				<g class={i === 0 ? 'you' : 'threat'}>
					{#if shot !== null}<circle class="missile" cx={shot} cy={HEIGHT / 2} r="6" />{/if}
					<g transform="translate({places[i]} {HEIGHT / 2})" class="jet" class:down={done(duel.sides[1 - i], 'hits')}>
						<JetIcon scale={1.5} flip={i === 0} />
					</g>
				</g>
			{/each}
			<text class="gap" x={width / 2} y={28}>{km(gap, 0)} km apart</text>
		</g>
	</svg>
	{#each duel.sides as side, i (i)}
		<p class={i === 0 ? 'left' : 'right'}><strong>{contenders[i].fighter.name}</strong><br />{status(side)}</p>
	{/each}
</div>

<style>
	.pass {
		position: relative;
	}
	.sky {
		fill: var(--panel);
	}
	.you {
		--side: var(--you);
	}
	.threat {
		--side: var(--threat);
	}
	path {
		stroke: var(--side);
	}
	path {
		fill: var(--side);
		stroke-width: 1.500;
	}
	.sees {
		fill-opacity: 0.13;
		stroke-opacity: 0.6;
	}
	.locks {
		fill-opacity: 0.1;
		stroke-opacity: 0.8;
	}
	.shoots {
		fill-opacity: 0.34;
		stroke-width: 2.500;
	}
	.edge {
		font-size: 14px;
		font-weight: 600;
		fill: var(--ink);
		paint-order: stroke;
		stroke: var(--panel);
		stroke-width: 4px;
		stroke-linejoin: round;
	}
	.course {
		stroke: var(--line-strong);
		stroke-width: 1.500;
	}
	.jet {
		fill: var(--side);
		stroke: var(--ground);
		stroke-width: 1;
		paint-order: stroke;
	}
	.jet :global(path) {
		stroke: none;
	}
	.down {
		fill: var(--ink-3);
	}
	.missile {
		fill: var(--ink);
		stroke: var(--side);
		stroke-width: 3;
	}
	.gap {
		text-anchor: middle;
		font-size: 17px;
		font-weight: 640;
		font-variant-numeric: tabular-nums;
		fill: var(--ink);
		paint-order: stroke;
		stroke: var(--panel);
		stroke-width: 5px;
	}
	p {
		position: absolute;
		padding: 5px 10px;
		border-radius: 6px;
		background: color-mix(in oklab, var(--ground) 72%, transparent);
		line-height: 1.3;
		font-size: 14px;
	}
	.left {
		top: 12px;
		left: 12px;
	}
	.right {
		bottom: 12px;
		right: 12px;
		text-align: right;
	}
</style>
