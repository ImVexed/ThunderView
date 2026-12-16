<script lang="ts">
	import { TYPICAL } from '#lib/model/optics.ts';
	import OpticChip from '#lib/ui/OpticChip.svelte';

	/** Screenshots taken in the game of one tank through each generation of thermal sight. */
	const PHOTOS = [
		{ file: 'gen1', title: 'Thermal gen 1', size: '500×300' },
		{ file: 'gen2', title: 'Thermal gen 2', size: '800×600' },
		{ file: 'gen3', title: 'Thermal gen 3', size: '1200×800' }
	];
	const KEYS = [
		{ kind: 'thermal', label: 'Thermal' },
		{ kind: 'nv', label: 'Night vision' }
	] as const;
	const optic = (kind: 'thermal' | 'nv', size: string) => {
		const [width, height] = size.split('×').map(Number);
		return { kind, width, height, stock: true };
	};
</script>

<div class="legend">
	{#each PHOTOS as { file, title, size } (file)}
		<figure>
			<img src="/resolution/{file}.png" alt="A tank seen in game through a {title.toLowerCase()} sight" width="130" height="130" />
			<figcaption class="num"><strong>{title}</strong> {size}</figcaption>
		</figure>
	{/each}
	{#each KEYS as { kind, label } (kind)}
		<table>
			<caption>{label}</caption>
			<tbody>
				{#each TYPICAL[kind] as [generation, size] (generation)}
					<tr><td><OpticChip optic={optic(kind, size)} {label} /></td><td class="num">{size}</td></tr>
				{/each}
			</tbody>
		</table>
	{/each}
</div>

<style>
	.legend {
		display: flex;
		gap: 4px;
		overflow-x: auto;
	}
	figure {
		position: relative;
		flex: none;
	}
	figcaption {
		position: absolute;
		inset: auto 0 0;
		padding: 1px 5px;
		background: rgb(0 0 0 / 0.65);
		color: #fff;
		font-size: 11px;
		font-stretch: 85%;
	}
	table {
		margin-left: 14px;
		border-collapse: collapse;
		align-self: start;
		white-space: nowrap;
	}
	caption {
		text-align: left;
		font-weight: 640;
	}
	td {
		padding: 1px 6px 1px 0;
	}
</style>
