<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { everyFrame, prefersStill } from '#lib/ui/frames.ts';
	import Choice from '#lib/ui/Choice.svelte';
	import type { Point, Solid } from './solids.ts';
	import type { Camera, Cut, Stage, Sweep, Trail } from './stage.ts';

	let {
		label,
		cut,
		extent,
		height = 0,
		solids,
		sweeps = [],
		trails = [],
		jet,
		away = false,
		caption,
		onmove,
		/** Seconds the trails take, after which they start again. */
		length = 0,
		pace = 1,
		clock = $bindable(0),
		controls
	}: {
		label: string;
		cut: Cut;
		extent: number;
		height?: number;
		solids: Solid[];
		sweeps?: Sweep[];
		trails?: Trail[];
		jet: Point;
		/** The jet shows its tail. */
		away?: boolean;
		caption: string;
		onmove: (across: number, up: number) => void;
		length?: number;
		pace?: number;
		clock?: number;
		controls?: Snippet;
	} = $props();

	let host = $state<HTMLElement>();
	let marker = $state<HTMLElement>();
	let stage = $state.raw<Stage>();
	let failed = $state(false);
	let view = $state<Camera>('open');
	/** A hundred kilometres across and fifteen up is a thin line at true scale. */
	let stretch = $state('auto');
	const tall = $derived(cut === 'top' ? 1 : stretch === 'auto' ? Math.max(1, Math.min(4, Math.round((extent * 0.42) / height))) : 1);

	onMount(() => {
		let gone = false;
		import('./stage.ts').then(({ createStage }) => {
			if (gone) return;
			try {
				stage = createStage(host!, marker!, (across, up) => onmove(across, up));
			} catch {
				failed = true;
			}
		});
		return () => {
			gone = true;
			stage?.dispose();
		};
	});
	$effect(() => stage?.frame({ cut, extent, height, stretch: tall }, view));
	$effect(() => stage?.solids(solids));
	$effect(() => stage?.sweeps(sweeps));
	$effect(() => stage?.trails(trails));
	$effect(() => stage?.jet(jet));
	$effect(() => {
		if (!stage) return;
		const moving = stage;
		if (prefersStill()) {
			moving.at(length);
			return;
		}
		let seconds = 0;
		return everyFrame((passed) => {
			if (!trails.length && !sweeps.length) return;
			seconds += passed * pace;
			clock = length ? seconds % (length + 1.5 * pace) : seconds;
			moving.at(clock);
		});
	});

	function nudge(event: KeyboardEvent) {
		const step = extent / 50;
		const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
		if (!move) return;
		event.preventDefault();
		onmove(jet[0] + move[0], jet[1] + move[1] * (cut === 'side' ? 0.25 : -step));
	}
</script>

<div class="frame">
	<div class="host" bind:this={host} role="img" aria-label={label}></div>
	<button type="button" class="jet" bind:this={marker} onkeydown={nudge} aria-label="Target jet, {caption}. Drag it or use the arrow keys.">
		<svg width="34" height="28" viewBox="-19 -14 38 28" aria-hidden="true" class:away><path d="M-17 0C-13-1.800-8-2.200-5-2.400L4-11H7.500L5-2.600 11-2.400 14-6.500H16.500L15.300 0 16.500 6.500H14L11 2.400 5 2.600 7.500 11H4L-5 2.400C-8 2.200-13 1.800-17 0Z" /></svg>
		<span class="num">{caption}</span>
	</button>
	{#if failed}<p>This view needs WebGL, which is switched off in this browser.</p>{/if}
	<div class="controls">
		<Choice label="View" options={[{ value: 'open', label: '3D' }, { value: 'side', label: 'Side' }, { value: 'top', label: 'Top' }]} bind:value={view} />
		{#if cut === 'side'}
			<Choice label="Height scale" options={[{ value: 'auto', label: tall > 1 || stretch === 'true' ? 'Tall' : 'Auto' }, { value: 'true', label: 'True scale' }]} bind:value={stretch} />
		{/if}
		{@render controls?.()}
	</div>
	{#if tall > 1}<small class="num">Heights drawn ×{tall}</small>{/if}
</div>

<style>
	.frame {
		position: relative;
		flex: 1 1 420px;
		min-height: 340px;
		border: 1px solid var(--line);
		background: var(--panel);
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
		padding-top: 18px;
		color: var(--ink-2);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
		text-shadow: 0 0 3px var(--panel), 0 0 3px var(--panel);
	}
	.host :global(.tick.up) {
		padding: 0 0 14px 48px;
	}
	/* The stage moves the button into its label layer. */
	.jet {
		padding: 6px;
		border: 0;
		background: none;
		cursor: move;
		pointer-events: auto;
		touch-action: none;
	}
	.jet path {
		fill: var(--ink);
		stroke: var(--panel);
		stroke-width: 1.500;
		paint-order: stroke;
	}
	.away {
		scale: -1 1;
	}
	.host :global(.own path) {
		fill: var(--ink-2);
	}
	.jet span {
		position: absolute;
		bottom: 100%;
		left: 50%;
		translate: -50% 4px;
		padding: 0 5px;
		border-radius: 3px;
		background: color-mix(in oklab, var(--panel) 80%, transparent);
		font-weight: 640;
		white-space: nowrap;
	}
	.controls {
		position: absolute;
		top: 6px;
		left: 6px;
		right: 6px;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		pointer-events: none;
	}
	.controls > :global(*) {
		pointer-events: auto;
	}
	small {
		position: absolute;
		right: 8px;
		bottom: 5px;
		color: var(--ink-3);
	}
	p {
		position: absolute;
		inset: 45% 20px auto;
		text-align: center;
		color: var(--ink-2);
	}
</style>
