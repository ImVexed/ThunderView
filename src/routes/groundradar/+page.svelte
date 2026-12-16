<script lang="ts">
	import { flip } from 'svelte/animate';
	import { formatBr } from '#lib/model/br.ts';
	import { km } from '#lib/model/labels.ts';
	import type { GroundRadarUnit } from '#lib/model/types.ts';
	import Scope from '#lib/radar/Scope.svelte';
	import { look, TARGET_SIZES, type Sight } from '#lib/radar/see.ts';
	import Wedge from '#lib/radar/Wedge.svelte';
	import SkyPlot from '#lib/sky/SkyPlot.svelte';
	import { jet } from '#lib/state/jet.svelte.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { rankOf, TOP_RANK, within } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import DataTable, { type Column } from '#lib/ui/DataTable.svelte';
	import Flag from '#lib/ui/Flag.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import Slider from '#lib/ui/Slider.svelte';
	import UnitName from '#lib/ui/UnitName.svelte';

	let { data } = $props();

	const LOWEST = rankOf(7.7);
	const BEARING = 52;
	const view = query({ from: LOWEST, to: TOP_RANK, unit: '', range: 20 });
	const SCALES = [10, 20, 40, 80, 120].map((value) => ({ value, label: `${value} km` }));
	const VERDICT: Record<Sight, string> = { seen: 'Sees you', far: 'Too far', above: 'Above its beam', below: 'Under its beam' };

	const range = $derived(view.range * 1000);
	const ceiling = $derived(Math.min(16000, Math.max(5000, range * 0.45)));

	/** One scope for each radar and scan, however many nations drive it. */
	const sets = $derived.by(() => {
		const groups = new Map<string, { id: string; radar: GroundRadarUnit['radar']; units: GroundRadarUnit[] }>();
		for (const unit of data.units) {
			if (!within(unit.br, view.from, view.to)) continue;
			const id = `${unit.radar.id} ${unit.name.replace(/ ?[(\d].*/, '')}`;
			const group = groups.get(id);
			if (group) group.units.push(unit);
			else groups.set(id, { id: unit.id, radar: unit.radar, units: [unit] });
		}
		return [...groups.values()]
			.map((group) => ({ ...group, ...look(group.radar, jet) }))
			.sort((a, b) => Number(b.sight === 'seen') - Number(a.sight === 'seen') || b.range - a.range);
	});
	const seeing = $derived(sets.filter(({ sight }) => sight === 'seen'));
	const picked = $derived(sets.find(({ id }) => id === view.unit) ?? sets[0]);

	const degrees = ([low, high]: [number, number]) => `${Math.round(low)}° to ${Math.round(high)}°`;
	const columns: Column<GroundRadarUnit>[] = $derived([
		{ key: 'name', label: 'Vehicle', value: (unit) => unit.name, cell: nameCell },
		{ key: 'br', label: 'BR', value: (unit) => unit.br, text: (unit) => formatBr(unit.br) },
		{ key: 'radar', label: 'Radar', value: (unit) => unit.radar.name },
		{ key: 'range', label: 'Sees you at', value: (unit) => look(unit.radar, jet).range, text: (unit) => `${km(look(unit.radar, jet).range)} km`, hint: 'For the target size picked above' },
		{ key: 'refresh', label: 'New look every', value: (unit) => unit.radar.patterns[0].refresh, text: (unit) => `${unit.radar.patterns[0].refresh.toFixed(1)} s` },
		{ key: 'beam', label: 'Covers', value: (unit) => unit.radar.patterns[0].elevation[1], text: (unit) => degrees(unit.radar.patterns[0].elevation), hint: 'Elevation searched at once' },
		{ key: 'track', label: 'Radar track', value: (unit) => unit.radar.track?.range ?? 0, text: (unit) => (unit.radar.track ? `${km(unit.radar.track.range)} km` : 'none') },
		{ key: 'optical', label: 'Optical track', value: (unit) => unit.radar.optical, text: (unit) => (unit.radar.optical ? `${km(unit.radar.optical)} km` : 'none'), hint: 'Follows you without setting off your warning receiver' }
	]);
</script>

<svelte:head>
	<title>Ground radar: ThunderView</title>
	<meta name="description" content="Place your jet and see which anti-air radars have it on their scope, each sweeping at its real speed." />
</svelte:head>

{#snippet nameCell(unit: GroundRadarUnit)}<UnitName {unit} br={false} />{/snippet}

<div class="intro">
	<h1 aria-live="polite">
		{#if seeing.length}You are on {seeing.length} of {sets.length} scopes{:else}Nobody on the ground sees you{/if}
	</h1>
	<p class="lead">Drag the jet. Every scope below turns at the radar's real speed and shows the same stretch of ground, so a small disc is a short-sighted radar.</p>
</div>

<div class="filters">
	<BrRange bind:from={view.from} bind:to={view.to} lowest={LOWEST} />
	<Choice label="Size of your jet on radar" options={TARGET_SIZES} bind:value={jet.rcs} />
	<Choice label="Distance shown" options={SCALES} bind:value={view.range} />
</div>

<div class="stage">
	<div class="control">
		<SkyPlot {range} {ceiling} label="Side view of the sky with your jet {km(jet.distance)} km from the radar at {km(jet.altitude)} km">
			{#snippet layer(scale)}
				{#if picked}<Wedge radar={picked.radar} range={picked.range} seen={picked.sight === 'seen'} {scale} />{/if}
			{/snippet}
		</SkyPlot>
		<div class="sliders">
			<Slider label="Distance from radar" bind:value={jet.distance} min={200} max={range} step={50} text="{km(jet.distance)} km" />
			<Slider label="Altitude" bind:value={jet.altitude} min={50} max={ceiling} step={50} text="{jet.altitude.toLocaleString('en')} m" />
		</div>
		{#if picked}
			<section class="picked">
				<Picture id={picked.units[0].id} name={picked.units[0].name} width={220} />
				<div>
					<h2>{picked.units[0].name}</h2>
					<p class="verdict" class:hot={picked.sight === 'seen'}>{VERDICT[picked.sight]}</p>
					<ul>
						{#each picked.units as unit (unit.id)}<li><UnitName {unit} /></li>{/each}
					</ul>
				</div>
				<dl>
					<dt>Radar</dt>
					<dd>{picked.radar.name}{picked.radar.passive ? ', infrared' : ''}</dd>
					<dt>Sees you at</dt>
					<dd>{km(picked.range)} km</dd>
					<dt>New look every</dt>
					<dd>{picked.radar.patterns[0].refresh.toFixed(1)} s</dd>
					<dt>Covers</dt>
					<dd>{degrees(picked.radar.patterns[0].elevation)} up</dd>
					<dt>Your warning receiver</dt>
					<dd>{picked.radar.passive ? 'Stays silent' : 'Hears it'}</dd>
				</dl>
			</section>
		{/if}
	</div>

	<ul class="wall" aria-label="Radar scopes">
		{#each sets as set (set.id)}
			<li animate:flip={{ duration: 260 }}>
				<button type="button" aria-pressed={set === picked} class:blind={set.sight !== 'seen'} onclick={() => (view.unit = set.id)}>
					<Scope
						pattern={set.radar.patterns[0]}
						range={Math.min(set.range, range * 1.5)}
						scopeRange={range}
						distance={jet.distance}
						bearing={set.radar.patterns[0].halfAzimuth >= 180 ? BEARING : 12}
						seen={set.sight === 'seen'}
						passive={set.radar.passive}
					/>
					<span class="name">{set.units[0].name}</span>
					<span class="detail">
						{#each [...new Set(set.units.map((unit) => unit.operator ?? unit.nation))].slice(0, 3) as country (country)}<Flag {country} size={14} />{/each}
						{VERDICT[set.sight]}
					</span>
				</button>
			</li>
		{/each}
	</ul>
</div>

<h2 class="table-title">All radars</h2>
<DataTable
	rows={data.units.filter((unit) => within(unit.br, view.from, view.to))}
	{columns}
	sort={{ key: 'range', descending: true }}
	caption="Ground search radars"
/>

<style>
	.intro {
		display: grid;
		gap: 6px;
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 20px;
		padding: 18px 0 14px;
	}
	.stage {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
		gap: 28px;
		align-items: start;
	}
	.control {
		position: sticky;
		top: 12px;
	}
	.sliders {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 32px;
		padding: 10px 8px 0 46px;
	}
	.picked {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 24px;
		margin-top: 18px;
		padding-top: 16px;
		border-top: 1px solid var(--line);
	}
	.verdict {
		font-size: 1.7rem;
		font-weight: 660;
		line-height: 1.2;
		letter-spacing: -0.015em;
		color: var(--ink-3);
	}
	.verdict.hot {
		color: var(--ink);
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 5px 16px;
		margin: 0 0 0 auto;
		font-size: 14px;
	}
	dt {
		color: var(--ink-2);
	}
	dd {
		margin: 0;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.wall {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
		gap: 12px 8px;
	}
	.wall button {
		display: block;
		width: 100%;
		padding: 8px;
		border: 0;
		border-radius: 10px;
		background: none;
		text-align: center;
	}
	.wall button:hover {
		background: var(--panel);
	}
	.wall button[aria-pressed='true'] {
		background: var(--raised);
	}
	.wall .name {
		display: block;
		margin-top: 9px;
		font-weight: 620;
		font-size: 14px;
		font-stretch: 88%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.wall .detail {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 4px;
		white-space: nowrap;
		font-size: 13px;
		font-stretch: 88%;
		color: var(--ink-2);
	}
	.blind .name,
	.blind .detail {
		color: var(--ink-3);
	}
	.table-title {
		margin: 44px 0 8px;
	}
	@media (max-width: 1080px) {
		.stage {
			grid-template-columns: minmax(0, 1fr);
		}
		.control {
			position: static;
		}
		.sliders {
			padding-left: 0;
		}
	}
</style>
