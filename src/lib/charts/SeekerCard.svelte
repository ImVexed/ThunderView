<script lang="ts">
	import { detectionRange } from '#lib/model/radar.ts';
	import { km } from '#lib/model/labels.ts';
	import type { SeekerView } from '#lib/model/types.ts';

	/** What a seeker can look at, drawn ahead of the missile. Every card uses the same scale. */
	let { name, colour, view, farthest, fuse, tnt, widest }: { name: string; colour: string; view: SeekerView | null; farthest: number; fuse: number; tnt: number; widest: number } = $props();
	const SIZE = 132;
	const REACH = 62;
	const DEG = Math.PI / 180;

	const radar = $derived(view?.radar ? detectionRange({ range: view.radar.range, rcs: view.radar.rcs, cap: view.radar.cap }, 5) : 0);
	const outer = $derived(view?.heat ? Math.max(view.heat.rear, view.heat.allAspect) : radar);
	const inner = $derived(view?.heat ? view.heat.allAspect : 0);
	const wedge = (range: number, half: number) => {
		const r = (range / farthest) * REACH * 1.9;
		const [dx, dy] = [r * Math.cos(half * DEG), r * Math.sin(half * DEG)];
		return `M8 ${SIZE / 2}L${8 + dx} ${SIZE / 2 - dy}A${r} ${r} 0 ${half > 90 ? 1 : 0} 1 ${8 + dx} ${SIZE / 2 + dy}Z`;
	};
	/** A fighter is about fifteen metres long. */
	const JET = 15;
	const FUSE_BOX = 54;
	const metre = $derived((FUSE_BOX - 4) / Math.max(JET, 2 * widest));
</script>

<figure style:--slot={colour}>
	<figcaption><i></i>{name}</figcaption>
	<svg width={SIZE} height={SIZE} viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true">
		{#if view && outer}
			<path class="rear" d={wedge(outer, view.gimbal)} />
			{#if inner}<path class="all" d={wedge(inner, view.gimbal)} />{/if}
			<path class="lock" d={wedge(outer, view.lockAngle)} />
		{/if}
		<circle cx="8" cy={SIZE / 2} r="3" />
	</svg>
	<dl class="num">
		{#if view?.heat}
			<dt>From behind</dt><dd>{km(view.heat.rear)} km</dd>
			<dt>Any side</dt><dd>{view.heat.allAspect ? `${km(view.heat.allAspect)} km` : 'no'}</dd>
		{:else if view?.radar}
			<dt>Sees 5 m²</dt><dd>{km(radar)} km</dd>
			<dt>Own radar on</dt><dd>{view.radar.activates ? `${km(view.radar.activates)} km` : 'never'}</dd>
		{/if}
		{#if view}
			<dt>Before launch</dt><dd>±{view.lockAngle}°</dd>
			<dt>In flight</dt><dd>±{view.gimbal}°, {view.rate}°/s</dd>
		{/if}
	</dl>
	<div class="fuse num">
		<svg width={FUSE_BOX} height={FUSE_BOX} viewBox="{-FUSE_BOX / 2} {-FUSE_BOX / 2} {FUSE_BOX} {FUSE_BOX}" aria-hidden="true">
			{#if fuse}<circle class="burst" r={fuse * metre} />{/if}
			<path class="jet" transform="scale({(JET * metre) / 34})" d="M-17 0C-13-1.800-8-2.200-5-2.400L4-11H7.500L5-2.600 11-2.400 14-6.500H16.500L15.300 0 16.500 6.500H14L11 2.400 5 2.600 7.500 11H4L-5 2.400C-8 2.200-13 1.800-17 0Z" />
		</svg>
		<span>{fuse ? `${+fuse.toFixed(1)} m fuse` : 'contact fuse'}<br />{tnt.toFixed(1)} kg TNT</span>
	</div>
</figure>

<style>
	figure {
		flex: 1 1 0;
		min-width: 140px;
		max-width: 210px;
		padding: 5px 7px;
		border: 1px solid var(--line);
		background: var(--panel);
	}
	figcaption {
		font-weight: 680;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	i {
		display: inline-block;
		width: 9px;
		height: 9px;
		margin-right: 5px;
		background: var(--slot);
	}
	path {
		fill: var(--slot);
		stroke: var(--slot);
	}
	.rear {
		fill-opacity: 0.14;
		stroke-opacity: 0.6;
	}
	.all {
		fill-opacity: 0.4;
		stroke: none;
	}
	.lock {
		fill: none;
		stroke-dasharray: 3 3;
	}
	circle {
		fill: var(--ink);
	}
	.burst {
		fill: var(--slot);
		fill-opacity: 0.3;
		stroke: var(--slot);
	}
	.jet {
		fill: var(--ink);
		stroke: none;
	}
	dl {
		display: grid;
		grid-template-columns: auto auto;
		justify-content: space-between;
		margin: 0;
		font-size: 12px;
		font-stretch: 86%;
	}
	dt {
		color: var(--ink-2);
	}
	dd {
		margin: 0;
		text-align: right;
		font-weight: 600;
	}
	.fuse {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 4px;
		font-size: 12px;
		font-stretch: 86%;
	}
</style>
