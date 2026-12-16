<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { NATION_LABEL, STATION_LABEL } from '#lib/model/labels.ts';
	import { NATIONS, type OpticsUnit, type Station } from '#lib/model/types.ts';
	import Flag from '#lib/ui/Flag.svelte';
	import OpticChip from '#lib/ui/OpticChip.svelte';

	let { units, stations, selected, onselect }: { units: OpticsUnit[]; stations: readonly Station[]; selected: string; onselect: (id: string) => void } = $props();

	const rows = $derived.by(() => {
		const byBr = new Map<number, Map<string, OpticsUnit[]>>();
		for (const unit of units) {
			const row = byBr.get(unit.br) ?? new Map<string, OpticsUnit[]>();
			byBr.set(unit.br, row);
			row.set(unit.nation, [...(row.get(unit.nation) ?? []), unit]);
		}
		return [...byBr].sort(([a], [b]) => b - a);
	});
	const nations = $derived(NATIONS.filter((nation) => units.some((unit) => unit.nation === nation)));
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="matrix" tabindex="0" role="region" aria-label="Vehicles by nation and battle rating" style:--nations={nations.length} style:--stations={stations.length}>
	<div class="row head">
		<span class="br">BR</span>
		{#each nations as nation (nation)}
			<div class="nation">
				<Flag country={nation} size={22} />
				<strong>{NATION_LABEL[nation]}</strong>
				<span class="stations">
					{#each stations as station (station)}<abbr title={STATION_LABEL[station]}>{STATION_LABEL[station].slice(0, 2)}</abbr>{/each}
				</span>
			</div>
		{/each}
	</div>
	{#each rows as [br, cells] (br)}
		<div class="row">
			<span class="br num">{formatBr(br)}</span>
			{#each nations as nation (nation)}
				<ul>
					{#each cells.get(nation) ?? [] as unit (unit.id)}
						<li>
							<button type="button" aria-pressed={unit.id === selected} title={unit.name} onclick={() => onselect(unit.id === selected ? '' : unit.id)}>
								{#if unit.operator}<Flag country={unit.operator} size={14} />{/if}
								<span class="name">{unit.name}</span>
								{#each stations as station (station)}<OpticChip optic={unit.optics[station]} label={STATION_LABEL[station]} />{/each}
							</button>
						</li>
					{/each}
				</ul>
			{/each}
		</div>
	{/each}
	{#if !rows.length}<p>No vehicle matches these filters.</p>{/if}
</div>

<style>
	.matrix {
		--rail: calc(var(--gutter) + 42px);
		overflow: auto;
		max-height: calc(100dvh - 24px);
		margin: 0 calc(-1 * var(--gutter));
		border-block: 1px solid var(--line);
	}
	.row {
		display: grid;
		--column: calc(118px + 27px * var(--stations));
		grid-template-columns: var(--rail) repeat(var(--nations), minmax(var(--column), 1fr));
		min-width: calc(var(--rail) + var(--nations) * var(--column));
		border-bottom: 1px solid var(--line);
	}
	.row:last-child {
		border: 0;
	}
	.head {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--ground);
		border-bottom-color: var(--line-strong);
	}
	.br {
		position: sticky;
		left: 0;
		z-index: 1;
		padding: 9px 0 0 var(--gutter);
		background: var(--ground);
		font-weight: 640;
		font-size: 14px;
	}
	.head .br {
		color: var(--ink-3);
		font-weight: 400;
	}
	.nation {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 7px 8px 12px;
	}
	.stations {
		display: flex;
		gap: 3px;
		margin-left: auto;
	}
	abbr {
		width: 24px;
		text-align: center;
		font-size: 11px;
		color: var(--ink-3);
		text-decoration: none;
	}
	ul {
		padding: 5px 0;
		border-left: 1px solid var(--line);
		min-width: 0;
	}
	button {
		display: flex;
		align-items: center;
		gap: 3px;
		width: 100%;
		padding: 2px 7px 2px 12px;
		border: 0;
		background: none;
		text-align: left;
	}
	button:hover {
		background: var(--raised);
	}
	button[aria-pressed='true'] {
		background: var(--raised);
		box-shadow: inset 3px 0 var(--ink);
	}
	button:focus-visible {
		outline-offset: -2px;
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 13.500px;
		font-stretch: 78%;
		padding-left: 2px;
	}
	p {
		padding: 32px var(--gutter);
		color: var(--ink-2);
	}
</style>
