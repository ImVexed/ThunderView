<script lang="ts" module>
	import { brOfRank } from '#lib/model/br.ts';

	/** Highest battle rating the slider reaches, as a rank counted in thirds. */
	export const TOP_RANK = 45;
	export const rankOf = (br: number) => Math.round((br - 1) * 3);
	export const within = (br: number, from: number, to: number) => rankOf(br) >= from && rankOf(br) <= to;
</script>

<script lang="ts">
	let { from = $bindable(0), to = $bindable(TOP_RANK), lowest = 0 }: { from: number; to: number; lowest?: number } = $props();
	const share = (rank: number) => ((rank - lowest) / (TOP_RANK - lowest)) * 100;
</script>

<fieldset>
	<legend class="visually-hidden">Battle rating range</legend>
	<span class="label num">BR {brOfRank(Math.max(from, lowest)).toFixed(1)} to {brOfRank(to).toFixed(1)}</span>
	<div class="slider" style:--from="{share(Math.max(from, lowest))}%" style:--to="{share(to)}%">
		<input type="range" min={lowest} max={TOP_RANK} value={Math.max(from, lowest)} aria-label="Lowest battle rating" aria-valuetext={brOfRank(from).toFixed(1)}
			oninput={(event) => (from = Math.min(event.currentTarget.valueAsNumber, to))} />
		<input type="range" min={lowest} max={TOP_RANK} value={to} aria-label="Highest battle rating" aria-valuetext={brOfRank(to).toFixed(1)}
			oninput={(event) => (to = Math.max(event.currentTarget.valueAsNumber, from))} />
	</div>
</fieldset>

<style>
	fieldset {
		display: flex;
		align-items: center;
		gap: 12px;
		border: 0;
		margin: 0;
		padding: 0;
		height: 34px;
	}
	.label {
		white-space: nowrap;
		min-width: 8.2em;
	}
	.slider {
		position: relative;
		width: 190px;
		height: 24px;
	}
	.slider::before {
		content: '';
		position: absolute;
		inset: 10px 0;
		border-radius: 2px;
		background: linear-gradient(to right, var(--line-strong) var(--from), var(--ink) var(--from) var(--to), var(--line-strong) var(--to));
	}
	input {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}
	input::-webkit-slider-runnable-track {
		background: none;
	}
	input::-moz-range-track {
		background: none;
	}
	input::-webkit-slider-thumb {
		pointer-events: auto;
	}
	input::-moz-range-thumb {
		pointer-events: auto;
	}
</style>
