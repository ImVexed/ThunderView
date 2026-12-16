<script lang="ts">
	import { generationOf } from '#lib/model/optics.ts';
	import type { Optic } from '#lib/model/types.ts';

	let { optic, label }: { optic?: Optic; label: string } = $props();
	const generation = $derived(optic ? generationOf(optic) : '');
	/** Sharper devices glow hotter. */
	const HEAT: Record<string, number> = { '1': 0.26, '1+': 0.36, '2': 0.5, '2+': 0.64, '3': 0.84, '3+': 1 };
</script>

{#if optic}
	<span
		class="chip {optic.kind}"
		class:bright={HEAT[generation] > 0.45}
		style:--heat-level={HEAT[generation]}
		title="{label}: {optic.kind === 'thermal' ? 'thermal' : 'night vision'} generation {generation}, {optic.width}×{optic.height}{optic.stock ? ', fitted from the start' : ', needs a modification'}"
		>{generation}</span
	>
{:else}
	<span class="chip none" aria-label="{label}: none"></span>
{/if}

<style>
	.chip {
		display: grid;
		place-items: center;
		width: 24px;
		height: 22px;
		border-radius: 3px;
		font-size: 12px;
		font-weight: 650;
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}
	.thermal {
		background: rgb(var(--heat) / var(--heat-level));
		color: var(--ink);
	}
	.thermal.bright {
		color: var(--ground);
	}
	.nv {
		background: color-mix(in oklab, var(--night) calc(var(--heat-level) * 100%), var(--ground));
		color: var(--ink);
	}
	.nv.bright {
		color: var(--on-night);
	}
	.none {
		background: radial-gradient(circle, var(--line) 1.5px, transparent 2px);
	}
</style>
