<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { everyFrame, prefersStill } from '#lib/ui/frames.ts';
	import Choice from '#lib/ui/Choice.svelte';
	import type { Point3, Solid } from './solids.ts';
	import type { Camera, Home, Stage, Sweep, Target, Trail } from './stage.ts';

	let {
		label,
		home,
		extent,
		height = 0,
		solids,
		sweeps = [],
		trails = [],
		target,
		name = 'Target',
		caption,
		onmove,
		dragging = $bindable(false),
		controls
	}: {
		label: string;
		home: Home;
		extent: number;
		height?: number;
		solids: Solid[];
		sweeps?: Sweep[];
		trails?: Trail[];
		target: Target;
		name?: string;
		caption: string;
		onmove: (at: Point3) => void;
		/** True while the target is dragged. Pages keep their scale fixed during that time. */
		dragging?: boolean;
		controls?: Snippet;
	} = $props();

	let host = $state<HTMLElement>();
	let marker = $state<HTMLElement>();
	let stage = $state.raw<Stage>();
	let failed = $state(false);
	let scale = $state('auto');
	/** At true scale, 15 km of altitude over 100 km of distance looks almost flat. */
	const tall = $derived(home === 'jet' || scale === 'true' ? 1 : Math.max(1, Math.min(4, Math.round((extent * 0.8) / height))));

	onMount(() => {
		let gone = false;
		import('./stage.ts').then(({ createStage }) => {
			if (gone) return;
			try {
				stage = createStage(host!, marker!, { move: (at) => onmove(at), drag: (on) => (dragging = on) });
			} catch {
				failed = true;
			}
		});
		return () => {
			gone = true;
			stage?.dispose();
		};
	});

	// Only the parts of the scene that changed are sent on, because a moving target leaves most of them as they were.
	const sent: Record<string, string> = {};
	function send<T>(part: string, value: T, act: (stage: Stage, value: T) => void) {
		if (!stage) return;
		const text = JSON.stringify(value);
		if (sent[part] === text) return;
		sent[part] = text;
		const ready = stage;
		untrack(() => act(ready, value));
	}
	$effect(() => send('target', target, (to, value) => to.target(value)));
	$effect(() => send('frame', { home, extent, height, stretch: tall }, (to, value) => to.frame(value)));
	$effect(() => send('solids', solids, (to, value) => to.solids(value)));
	$effect(() => send('sweeps', sweeps, (to, value) => to.sweeps(value)));
	$effect(() => send('trails', dragging ? [] : trails, (to, value) => to.trails(value)));

	const flight = $derived(Math.max(0, ...trails.map(({ path, step }) => (path.length - 1) * step)));
	$effect(() => {
		if (!stage) return;
		const moving = stage;
		if (prefersStill()) return;
		let [turned, flown] = [0, 0];
		return everyFrame((passed) => {
			const length = untrack(() => flight);
			if (untrack(() => !trails.length && !sweeps.length)) return;
			turned += passed;
			// Long flights play faster, and start over a moment after the hit.
			flown = flown > length * 1.15 ? 0 : flown + passed * Math.max(1, length / 8);
			moving.at(turned, flown);
		});
	});

	function nudge(event: KeyboardEvent) {
		const step = extent / 40;
		const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step], PageUp: [0, 0, 0.5], PageDown: [0, 0, -0.5] }[event.key];
		if (!move) return;
		event.preventDefault();
		onmove([target.at[0] + move[0], target.at[1] + (move[2] ?? 0), target.at[2] + move[1]]);
	}
	const VIEWS: { view: Camera; text: string }[] = [
		{ view: 'open', text: 'Reset view' },
		{ view: 'side', text: 'Side' },
		{ view: 'top', text: 'Top' }
	];
</script>

<div class="frame">
	<div class="host" class:dragging bind:this={host} role="img" aria-label={label}></div>
	<div class="marker" bind:this={marker}>
		<button type="button" class="grab" onkeydown={nudge} aria-label="{name}, {caption}. Drag it, or use the arrow keys and page up or down."></button>
		<span class="num"><b>{name}</b> {caption}</span>
		<button type="button" class="height" data-axis="up" title="Drag up or down to change its altitude" aria-label="Change altitude" onkeydown={nudge}>↕</button>
	</div>
	{#if failed}<p>This view needs WebGL, which is switched off in this browser.</p>{/if}
	<div class="controls">
		<div class="views">
			{#each VIEWS as { view, text } (view)}<button type="button" class="button" onclick={() => stage?.look(view)}>{text}</button>{/each}
		</div>
		{@render controls?.()}
	</div>
	<div class="foot num">
		<span>Drag to turn, scroll to zoom, right-drag to move</span>
		{#if home === 'launcher' && (tall > 1 || scale === 'true')}
			<Choice label="Height scale" options={[{ value: 'auto', label: tall > 1 ? `Heights ×${tall}` : 'Tall' }, { value: 'true', label: 'True scale' }]} bind:value={scale} />
		{/if}
	</div>
</div>

<style>
	.frame {
		position: relative;
		flex: 1 1 460px;
		min-height: 400px;
		border: 1px solid var(--line);
		background: linear-gradient(var(--sky-top), var(--sky-low));
		overflow: hidden;
	}
	.host {
		position: absolute;
		inset: 0;
		cursor: grab;
	}
	.host:active {
		cursor: grabbing;
	}
	.host :global(.labels) {
		position: absolute !important;
		inset: 0;
		pointer-events: none;
	}
	.host :global(.tick) {
		padding-top: 16px;
		color: var(--ink-2);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		text-shadow: 0 0 3px var(--panel), 0 0 3px var(--panel);
	}
	.host :global(.tick.up) {
		padding: 0 0 0 78px;
	}
	/* The stage moves the marker into its label layer, centred on the jet. */
	.marker {
		width: 84px;
		height: 84px;
		pointer-events: none;
		touch-action: none;
	}
	.grab {
		position: absolute;
		inset: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		cursor: move;
		pointer-events: auto;
		touch-action: none;
	}
	.grab:hover {
		background: rgb(var(--heat) / 0.08);
	}
	.height {
		position: absolute;
		top: 50%;
		left: 100%;
		translate: 0 -50%;
		width: 26px;
		height: 34px;
		padding: 0;
		border: 1px solid var(--line-strong);
		border-radius: 4px;
		background: var(--raised);
		cursor: ns-resize;
		pointer-events: auto;
		touch-action: none;
	}
	.marker span {
		position: absolute;
		bottom: calc(100% - 14px);
		left: 50%;
		translate: -50%;
		padding: 1px 7px;
		border-radius: 3px;
		background: color-mix(in oklab, var(--panel) 82%, transparent);
		white-space: nowrap;
	}
	.controls,
	.foot {
		position: absolute;
		inset: 6px 6px auto;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		pointer-events: none;
	}
	.controls > :global(*),
	.foot > :global(div) {
		pointer-events: auto;
	}
	.views {
		display: flex;
		gap: 2px;
	}
	.foot {
		inset: auto 8px 6px;
		align-items: center;
		justify-content: space-between;
		color: var(--ink-3);
		font-size: 12px;
	}
	p {
		position: absolute;
		inset: 45% 20px auto;
		text-align: center;
		color: var(--ink-2);
	}
</style>
