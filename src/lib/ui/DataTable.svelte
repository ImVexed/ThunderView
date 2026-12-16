<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export interface Column<Row> {
		key: string;
		label: string;
		/** What the column sorts by. */
		value: (row: Row) => string | number;
		/** Shown instead of the plain value. */
		cell?: Snippet<[Row]>;
		text?: (row: Row) => string;
		hint?: string;
	}
</script>

<script lang="ts" generics="Row extends { id: string }">
	let {
		rows,
		columns,
		sort,
		caption,
		selected,
		onselect
	}: {
		rows: Row[];
		columns: Column<Row>[];
		sort: { key: string; descending: boolean };
		caption: string;
		selected?: string;
		onselect?: (row: Row) => void;
	} = $props();

	let picked = $state<{ key: string; descending: boolean } | null>(null);
	const order = $derived(picked ?? sort);
	const sorted = $derived.by(() => {
		const column = columns.find(({ key }) => key === order.key) ?? columns[0];
		const sign = order.descending ? -1 : 1;
		return rows.toSorted((a, b) => {
			const [x, y] = [column.value(a), column.value(b)];
			return sign * (typeof x === 'string' ? x.localeCompare(String(y), 'en', { numeric: true }) : x - Number(y));
		});
	});
	const numeric = (column: Column<Row>) => !column.cell && rows.length > 0 && typeof column.value(rows[0]) === 'number';

	function sortBy(column: Column<Row>) {
		picked = { key: column.key, descending: order.key === column.key ? !order.descending : rows.length > 0 && typeof column.value(rows[0]) === 'number' };
	}
</script>

<div class="scroll">
	<table>
		<caption class="visually-hidden">{caption}</caption>
		<thead>
			<tr>
				{#each columns as column (column.key)}
					<th class:number={numeric(column)} aria-sort={order.key === column.key ? (order.descending ? 'descending' : 'ascending') : undefined}>
						<button type="button" title={column.hint} onclick={() => sortBy(column)}>
							{column.label}<span class="arrow" aria-hidden="true">{order.key === column.key ? (order.descending ? '↓' : '↑') : ''}</span>
						</button>
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each sorted as row (row.id)}
				<tr class:selected={row.id === selected} class:clickable={onselect} onclick={() => onselect?.(row)}>
					{#each columns as column (column.key)}
						<td class:number={numeric(column)}>
							{#if column.cell}{@render column.cell(row)}{:else}{column.text ? column.text(row) : column.value(row)}{/if}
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
		overflow-x: auto;
	}
	table {
		width: 100%;
		min-width: 820px;
		border-collapse: collapse;
		font-stretch: 88%;
		font-size: 14px;
	}
	th {
		text-align: left;
		padding: 0;
		border-bottom: 1px solid var(--line-strong);
		vertical-align: bottom;
	}
	th button {
		width: 100%;
		padding: 8px 10px;
		border: 0;
		background: none;
		color: var(--ink-2);
		font-weight: 500;
		text-align: inherit;
		white-space: nowrap;
	}
	th button:hover,
	th[aria-sort] button {
		color: var(--ink);
	}
	.arrow {
		display: inline-block;
		width: 1em;
		text-align: center;
	}
	td {
		padding: 7px 10px;
		border-bottom: 1px solid var(--line);
		vertical-align: top;
	}
	.number {
		text-align: right;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.clickable {
		cursor: pointer;
	}
	tbody tr:hover {
		background: var(--panel);
	}
	tbody tr.selected {
		background: var(--raised);
	}
	p {
		padding: 24px 10px;
		color: var(--ink-2);
	}
</style>
