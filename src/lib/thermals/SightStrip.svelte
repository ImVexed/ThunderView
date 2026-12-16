<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { CLASS_LABEL, STATION_LABEL } from '#lib/model/labels.ts';
	import { generationOf } from '#lib/model/optics.ts';
	import type { Optic, OpticsUnit, Station } from '#lib/model/types.ts';
	import Flag from '#lib/ui/Flag.svelte';
	import OpticChip from '#lib/ui/OpticChip.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import SightView from './SightView.svelte';

	let { unit, stations, onclose }: { unit?: OpticsUnit; stations: readonly Station[]; onclose: () => void } = $props();

	const EXAMPLES: Optic[] = [
		{ kind: 'thermal', width: 500, height: 300, stock: true },
		{ kind: 'thermal', width: 800, height: 600, stock: true },
		{ kind: 'thermal', width: 1200, height: 800, stock: true },
		{ kind: 'thermal', width: 1920, height: 1080, stock: true },
		{ kind: 'nv', width: 800, height: 600, stock: true },
		{ kind: 'nv', width: 1600, height: 1200, stock: true }
	];
	const name = (optic: Optic) => `${optic.kind === 'thermal' ? 'Thermal' : 'Night vision'} gen ${generationOf(optic)}`;
	const sights = $derived(
		unit
			? stations.flatMap((station) => {
					const optic = unit.optics[station];
					return optic ? [{ title: STATION_LABEL[station], detail: name(optic), optic }] : [];
				})
			: EXAMPLES.map((optic) => ({ title: name(optic), detail: '', optic }))
	);
</script>

<section aria-label={unit ? `Sights of the ${unit.name}` : 'What each generation looks like'}>
	{#if unit}
		<div class="unit">
			<Picture id={unit.id} name={unit.name} width={210} />
			<div>
				<h2>{unit.name}</h2>
				<p class="num"><Flag country={unit.operator ?? unit.nation} /> {CLASS_LABEL[unit.cls]}, BR {formatBr(unit.br)}</p>
				<p>
					<a href="https://wiki.warthunder.com/unit/{unit.id}" target="_blank" rel="noopener">Wiki</a>
					<button type="button" onclick={onclose}>Close</button>
				</p>
			</div>
		</div>
	{/if}
	<ul>
		{#each sights as { title, detail, optic } (title)}
			<li>
				<SightView {optic} />
				<p><OpticChip {optic} label={title} /><span><strong>{title}</strong>{#if detail}<br />{detail}{/if}<br /><span class="num size">{optic.width}×{optic.height}{unit && !optic.stock ? ', once researched' : ''}</span></span></p>
			</li>
		{/each}
	</ul>
</section>

<style>
	section {
		display: flex;
		flex-wrap: wrap;
		gap: 16px 24px;
		align-items: flex-start;
		min-width: 0;
		min-height: 136px;
	}
	.unit {
		display: flex;
		gap: 14px;
		align-items: center;
		flex: 0 1 400px;
	}
	.unit p {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 6px;
		color: var(--ink-2);
	}
	.unit button {
		border: 0;
		background: none;
		padding: 0;
		text-decoration: underline;
		color: var(--ink-2);
	}
	ul {
		display: grid;
		flex: 1 1 min(560px, 100%);
		min-width: 0;
		grid-template-columns: repeat(auto-fill, minmax(168px, 190px));
		gap: 12px;
		max-width: 1500px;
	}
	li p {
		display: flex;
		gap: 8px;
		margin-top: 7px;
		font-size: 13px;
		line-height: 1.35;
	}
	.size {
		color: var(--ink-3);
	}
	/* On a phone the samples sit in one row that scrolls sideways, so the table stays near the top. */
	@media (max-width: 700px) {
		ul {
			grid-template-columns: none;
			grid-auto-flow: column;
			grid-auto-columns: 150px;
			overflow-x: auto;
		}
	}
	@media (min-width: 1700px) {
		section {
			flex-wrap: nowrap;
		}
	}
</style>
