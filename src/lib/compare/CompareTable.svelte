<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export interface Column<Row> {
		key: string;
		label: string;
		unit?: string;
		/** Heading shared by neighbouring columns. */
		group?: string;
		/** What the column means, shown on hover. */
		hint?: string;
		/** The value that the column sorts by, or null when the row has none. */
		value: (row: Row) => number | string | null;
		text?: (row: Row) => string;
		cell?: Snippet<[Row]>;
		/** Shades the column so that the best rows stand out. */
		better?: 'high' | 'low';
	}
</script>

<script lang="ts" generics="Row extends { id: string; name: string }">
	import { standing } from './heat.ts';
	import { colourOf, toggle } from './picks.ts';

	let {
		rows,
		columns,
		sort,
		caption,
		picks = $bindable(),
		hovered = $bindable()
	}: { rows: Row[]; columns: Column<Row>[]; sort: { key: string; descending: boolean }; caption: string; picks: string[]; hovered?: string } = $props();

	let chosen = $state<{ key: string; descending: boolean } | null>(null);
	const order = $derived(chosen ?? sort);
	const grouped = $derived(columns.some(({ group }) => group));
	const opens = (i: number) => i > 0 && columns[i].group !== columns[i - 1].group;

	const cells = $derived(
		columns.map((column) => {
			const values = rows.map(column.value);
			const numeric = values.some((value) => typeof value === 'number');
			return { column, values, numeric, heat: column.better ? standing(values as (number | null)[], column.better) : null };
		})
	);
	const sorted = $derived.by(() => {
		const { values } = cells.find(({ column }) => column.key === order.key) ?? cells[0];
		const sign = order.descending ? -1 : 1;
		return rows
			.map((row, index) => ({ row, index }))
			.sort((a, b) => {
				const [x, y] = [values[a.index], values[b.index]];
				if (x === null || y === null) return Number(x === null) - Number(y === null);
				return sign * (typeof x === 'string' ? x.localeCompare(String(y), 'en', { numeric: true }) : x - Number(y));
			});
	});
	function sortBy({ column, numeric }: (typeof cells)[number]) {
		chosen = { key: column.key, descending: order.key === column.key ? !order.descending : numeric && column.better !== 'low' };
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" tabindex="0" role="region" aria-label={caption}>
	<table>
		<caption class="visually-hidden">{caption}</caption>
		<thead>
			<tr>
				{#each cells as cell, i (cell.column.key)}
					{@const { key, label, unit, hint, group } = cell.column}
					<th class:opens={opens(i)} class:number={cell.numeric && !cell.column.cell} aria-sort={order.key === key ? (order.descending ? 'descending' : 'ascending') : undefined}>
						{#if grouped}<span class="group">{opens(i) ? group : ''}</span>{/if}
						<button type="button" title={hint} onclick={() => sortBy(cell)}>
							{label}{#if unit}<small>{unit}</small>{/if}<span class="arrow" aria-hidden="true">{order.key === key ? (order.descending ? '▾' : '▴') : ''}</span>
						</button>
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each sorted as { row, index } (row.id)}
				{@const colour = colourOf(picks, row.id)}
				<tr class:picked={colour} style:--slot={colour} onclick={() => (picks = toggle(picks, row.id))} onpointerenter={() => (hovered = row.id)} onpointerleave={() => (hovered = undefined)}>
					{#each cells as { column, values, heat, numeric }, i (column.key)}
						{@const good = heat?.[index]}
						<td class:opens={opens(i)} class:number={numeric && !column.cell} style:background-color={good ? `rgb(var(--best) / ${(good * good * 0.7).toFixed(2)})` : undefined}>
							{#if i === 0}
								<button type="button" class="pick" aria-pressed={!!colour} aria-label="Compare {row.name}" onclick={(event) => { event.stopPropagation(); picks = toggle(picks, row.id); }}></button>
							{/if}
							{#if column.cell}{@render column.cell(row)}{:else if values[index] === null}<span class="none">–</span>{:else}{column.text ? column.text(row) : values[index]}{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	{#if !rows.length}<p>Nothing matches these filters.</p>{/if}
</div>

<style>
	.scroll {
		overflow: auto;
		min-width: 0;
		max-height: 100%;
		border: 1px solid var(--line);
		background: var(--panel);
	}
	table {
		width: 100%;
		border-collapse: separate;
		border-spacing: 0;
		font-stretch: 86%;
		white-space: nowrap;
	}
	th {
		position: sticky;
		top: 0;
		z-index: 2;
		padding: 0;
		background: var(--raised);
		border-bottom: 1px solid var(--line-strong);
		text-align: left;
		vertical-align: bottom;
	}
	th button {
		width: 100%;
		padding: 5px 5px;
		border: 0;
		background: none;
		color: var(--ink-2);
		font-weight: 560;
		line-height: 1.15;
		text-align: inherit;
	}
	th button:hover,
	th[aria-sort] button {
		color: var(--ink);
	}
	.group {
		display: block;
		width: 0;
		height: 20px;
		padding: 4px 5px 0;
		overflow: visible;
		color: var(--ink);
		font-weight: 680;
		text-align: left;
	}
	.opens {
		border-left: 1px solid var(--line-strong);
	}
	small {
		margin-left: 3px;
		color: var(--ink-3);
		font-size: 11px;
		font-weight: 400;
	}
	.arrow {
		display: inline-block;
		width: 10px;
		text-align: right;
	}
	td {
		height: 25px;
		padding: 0 5px;
		border-bottom: 1px solid var(--line);
	}
	.number {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.none {
		color: var(--ink-3);
	}
	tr > :first-child {
		position: sticky;
		left: 0;
		z-index: 1;
		background: var(--panel);
	}
	th:first-child {
		z-index: 3;
		background: var(--raised);
	}
	tbody tr {
		cursor: pointer;
	}
	tbody tr:hover > td,
	.picked > td {
		box-shadow: inset 0 0 0 100px rgb(var(--heat) / 0.07);
	}
	.picked > :first-child {
		font-weight: 680;
	}
	.pick {
		width: 11px;
		height: 11px;
		margin-right: 4px;
		padding: 0;
		border: 1.5px solid var(--line-strong);
		border-radius: 2px;
		background: none;
		vertical-align: -1px;
	}
	.picked .pick {
		background: var(--slot);
		border-color: var(--slot);
	}
	p {
		padding: 20px 10px;
		color: var(--ink-2);
	}
</style>
