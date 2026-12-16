<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import { CLASS_LABEL, NATION_LABEL, STATION_LABEL } from '#lib/model/labels.ts';
	import { NATIONS, type OpticsUnit, type Station } from '#lib/model/types.ts';
	import Flag from '#lib/ui/Flag.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import OpticChip from '#lib/ui/OpticChip.svelte';
	import Picture from '#lib/ui/Picture.svelte';

	let { units, stations }: { units: OpticsUnit[]; stations: readonly Station[] } = $props();

	const lists = $derived(
		NATIONS.map((nation) => ({ nation, rows: units.filter((unit) => unit.nation === nation) })).filter(({ rows }) => rows.length > 0)
	);
	const CARD = { width: 270, height: 250 };
	let hover = $state<{ unit: OpticsUnit; x: number; y: number } | null>(null);

	function show(event: Event, unit: OpticsUnit) {
		const row = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const right = row.right + CARD.width + 8 < innerWidth;
		hover = { unit, x: right ? row.right + 4 : row.left - CARD.width - 4, y: Math.max(8, Math.min(row.top, innerHeight - CARD.height)) };
	}
</script>

<div class="lists" style:--wide={lists.length} style:--mid={Math.min(5, lists.length)} style:--small={Math.min(3, lists.length)}>
	{#each lists as { nation, rows } (nation)}
		<section>
			<h2>
				<Flag country={nation} size={22} />
				{NATION_LABEL[nation]} <span class="num">{rows.length}</span>
				<span class="stations">{#each stations as station (station)}<span><Icon name={station} label={STATION_LABEL[station]} size={13} /></span>{/each}</span>
			</h2>
			<ul>
				{#each rows as unit, i (unit.id)}
					<li class:first={i > 0 && rows[i - 1].br !== unit.br}>
						<a href="https://wiki.warthunder.com/unit/{unit.id}" target="_blank" rel="noopener" onpointerenter={(event) => event.pointerType === 'mouse' && show(event, unit)} onpointerleave={() => (hover = null)} onfocus={(event) => show(event, unit)} onblur={() => (hover = null)}>
							<span class="br num" class:repeat={i > 0 && rows[i - 1].br === unit.br}>{formatBr(unit.br)}</span>
							<span class="icon"><Icon name={unit.cls} label={CLASS_LABEL[unit.cls]} size={13} /></span>
							{#if unit.operator}<Flag country={unit.operator} size={13} />{/if}
							<span class="name">{unit.name}</span>
							{#each stations as station (station)}<OpticChip optic={unit.optics[station]} label={STATION_LABEL[station]} />{/each}
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p>No vehicle matches these filters.</p>
	{/each}
</div>

{#if hover}
	<div class="card" style:left="{hover.x}px" style:top="{hover.y}px" style:width="{CARD.width}px" aria-hidden="true">
		<Picture id={hover.unit.id} name="" width={CARD.width - 18} />
		<strong>{hover.unit.name}</strong>
		<span class="num">BR {formatBr(hover.unit.br)}, {CLASS_LABEL[hover.unit.cls].toLowerCase()}</span>
		{#each stations as station (station)}
			{@const optic = hover.unit.optics[station]}
			{#if optic}
				<span class="line num"><OpticChip {optic} label="" /> {STATION_LABEL[station]} <b>{optic.width}×{optic.height}</b> {optic.stock ? 'stock' : 'modification'}</span>
			{/if}
		{/each}
	</div>
{/if}

<style>
	.lists {
		display: grid;
		grid-template-columns: repeat(var(--wide), minmax(0, 1fr));
		align-items: start;
		gap: 10px 8px;
	}
	@media (max-width: 2000px) {
		.lists {
			grid-template-columns: repeat(var(--mid), minmax(0, 1fr));
		}
	}
	@media (max-width: 1040px) {
		.lists {
			grid-template-columns: repeat(var(--small), minmax(0, 1fr));
		}
	}
	@media (max-width: 640px) {
		.lists {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	section {
		border: 1px solid var(--line);
		background: var(--panel);
	}
	h2 {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		align-items: center;
		gap: 6px;
		height: 26px;
		padding: 0 4px;
		background: var(--raised);
		border-bottom: 1px solid var(--line-strong);
		font-size: 13px;
	}
	h2 .num {
		color: var(--ink-3);
		font-weight: 400;
		font-size: 12px;
	}
	.stations {
		display: flex;
		gap: 1px;
		margin-left: auto;
	}
	.stations span {
		display: grid;
		place-items: center;
		width: 19px;
	}
	.first {
		border-top: 1px solid var(--line-strong);
	}
	a {
		display: flex;
		align-items: center;
		gap: 1px;
		height: 18px;
		padding: 0 4px;
		text-decoration: none;
	}
	a:hover,
	a:focus-visible {
		background: var(--raised);
		outline-offset: -2px;
	}
	.br {
		width: 25px;
		font-size: 12px;
		font-weight: 640;
	}
	.repeat {
		color: var(--ink-3);
		font-weight: 400;
	}
	.icon {
		display: flex;
		width: 17px;
		color: var(--ink-3);
	}
	.name {
		flex: 1;
		min-width: 0;
		padding: 0 4px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-stretch: 84%;
	}
	.card {
		position: fixed;
		z-index: 5;
		display: grid;
		gap: 3px;
		padding: 8px;
		border: 1px solid var(--line-strong);
		background: var(--raised);
		box-shadow: 0 8px 24px rgb(var(--shade) / 0.5);
		pointer-events: none;
	}
	.card strong {
		font-size: 14px;
	}
	.line {
		display: flex;
		gap: 6px;
		color: var(--ink-2);
	}
	.line b {
		margin-left: auto;
		color: var(--ink);
		font-weight: 560;
	}
</style>
