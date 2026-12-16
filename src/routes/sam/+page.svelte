<script lang="ts">
	import { km, SEEKER_LABEL } from '#lib/model/labels.ts';
	import type { Sam } from '#lib/model/types.ts';
	import { timeToReach } from '#lib/sim/reach.ts';
	import Rings from '#lib/sam/Rings.svelte';
	import { envelopePath } from '#lib/sam/rings.ts';
	import Shot from '#lib/sam/Shot.svelte';
	import SkyPlot from '#lib/sky/SkyPlot.svelte';
	import { jet } from '#lib/state/jet.svelte.ts';
	import { query } from '#lib/state/query.svelte.ts';
	import BrRange, { rankOf, TOP_RANK, within } from '#lib/ui/BrRange.svelte';
	import Choice from '#lib/ui/Choice.svelte';
	import DataTable, { type Column } from '#lib/ui/DataTable.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import Slider from '#lib/ui/Slider.svelte';
	import UnitName from '#lib/ui/UnitName.svelte';

	let { data } = $props();

	const LOWEST = rankOf(9);
	const view = query({ missile: '', from: LOWEST, to: TOP_RANK, sites: 'players', range: 20 });
	const SCALES = [10, 20, 40, 80, 120].map((value) => ({ value, label: `${value} km` }));

	const shown = $derived(
		data.sams.filter((sam) =>
			sam.playable ? sam.carriers.some(({ br }) => within(br, view.from, view.to)) : view.sites === 'all'
		)
	);
	let hovered = $state<Sam>();
	const range = $derived(view.range * 1000);
	const ceiling = $derived(Math.min(16000, Math.max(5000, range * 0.45)));

	/** Every missile against the jet: soonest first, then those out of reach by how far they fall short. */
	const threats = $derived(
		shown
			.map((sam) => ({ sam, time: timeToReach(sam.reach, jet.distance, jet.altitude) }))
			.sort((a, b) => (a.time ?? 1e6 - a.sam.maxRange) - (b.time ?? 1e6 - b.sam.maxRange))
	);
	const reaching = $derived(threats.filter(({ time }) => time !== null));
	const picked = $derived(shown.find(({ id }) => id === view.missile) ?? reaching[0]?.sam ?? threats[0]?.sam);
	const pickedTime = $derived(picked ? timeToReach(picked.reach, jet.distance, jet.altitude) : null);
	const slowest = $derived(Math.max(10, ...reaching.map(({ time }) => time ?? 0)));

	const columns: Column<Sam>[] = $derived([
		{ key: 'name', label: 'Missile', value: (sam) => sam.name, cell: nameCell },
		{ key: 'carriers', label: 'Fired by', value: (sam) => sam.carriers[0]?.br ?? 0, cell: carriersCell },
		{ key: 'seeker', label: 'Guidance', value: (sam) => SEEKER_LABEL[sam.seeker] },
		{ key: 'range', label: 'Range', value: (sam) => sam.maxRange, text: (sam) => `${km(sam.maxRange)} km`, hint: 'Guidance or range limit in the game files' },
		{ key: 'overload', label: 'Pull', value: (sam) => sam.overload, text: (sam) => `${sam.overload} G` },
		{ key: 'tnt', label: 'Warhead', value: (sam) => sam.tnt, text: (sam) => `${sam.tnt.toFixed(1)} kg`, hint: 'Explosive in kilograms of TNT' },
		{ key: 'fuse', label: 'Fuse', value: (sam) => sam.fuse, text: (sam) => (sam.fuse ? `${sam.fuse} m` : 'contact'), hint: 'Proximity fuse radius' },
		{ key: 'mass', label: 'Weight', value: (sam) => sam.mass, text: (sam) => `${Math.round(sam.mass)} kg` }
	]);
</script>

<svelte:head>
	<title>SAM: ThunderView</title>
	<meta name="description" content="Drag your jet around the sky and see which surface-to-air missiles can reach it, and how many seconds you have." />
</svelte:head>

{#snippet nameCell(sam: Sam)}<strong>{sam.name}</strong>{/snippet}
{#snippet carriersCell(sam: Sam)}
	<ul class="carriers">
		{#each sam.carriers as unit (unit.id)}<li><UnitName {unit} /></li>{:else}<li>Computer-controlled sites only</li>{/each}
	</ul>
{/snippet}

<div class="intro">
	<h1 aria-live="polite">
		{#if !picked}No missile matches these filters
		{:else if reaching.length}{reaching.length} of {shown.length} missiles can hit you here
		{:else}Nothing can hit you here{/if}
	</h1>
	<p class="lead">
		Drag the jet. Each ring is how far the missile gets in that many seconds after launch, flown with the figures in the game files. Where the rings stop, it is too slow to
		catch a jet or past its limit.
	</p>
</div>

<div class="filters">
	<BrRange bind:from={view.from} bind:to={view.to} lowest={LOWEST} />
	<Choice label="Sites" options={[{ value: 'players', label: 'Player vehicles' }, { value: 'all', label: 'With AI sites' }]} bind:value={view.sites} />
	<Choice label="Distance shown" options={SCALES} bind:value={view.range} />
</div>

<div class="stage">
	<figure>
		<SkyPlot {range} {ceiling} label="Side view of the sky with your jet {km(jet.distance)} km from the launcher at {km(jet.altitude)} km">
			{#snippet layer(scale)}
				{#if picked}
					<Rings sam={picked} {scale} />
					{#if hovered && hovered !== picked}<path class="other" d={envelopePath(hovered.reach, (x, y) => [scale.x(x), scale.y(y)])} />{/if}
					{#if pickedTime !== null}<Shot sam={picked} {scale} />{/if}
					{#if picked.carriers[0]}<image href="/units/{picked.carriers[0].id}.webp" x="-18" y={scale.height - 62} width="128" height="64" />{/if}
				{/if}
			{/snippet}
		</SkyPlot>
		<figcaption>
			<Slider label="Distance from launcher" bind:value={jet.distance} min={200} max={range} step={50} text="{km(jet.distance)} km" />
			<Slider label="Altitude" bind:value={jet.altitude} min={50} max={ceiling} step={50} text="{jet.altitude.toLocaleString('en')} m" />
		</figcaption>
	</figure>

	<aside>
		{#if picked}
			<div class="picked">
				<Picture id={picked.carriers[0]?.id ?? ''} name={picked.carriers[0]?.name ?? ''} width={170} />
				<div>
					<h2>{picked.name}</h2>
					<p class="time num">{pickedTime === null ? 'Out of reach' : `${pickedTime.toFixed(1)} s`}</p>
					<p class="guidance">{SEEKER_LABEL[picked.seeker]}</p>
				</div>
			</div>
		{/if}
		<ol>
			{#each threats as { sam, time } (sam.id)}
				<li>
					<button type="button" aria-pressed={sam === picked} class:safe={time === null} onclick={() => (view.missile = sam.id)} onpointerenter={() => (hovered = sam)} onpointerleave={() => (hovered = undefined)}>
						<span class="name">{sam.name}</span>
						<span class="from">{sam.carriers[0]?.name ?? 'AI site'}</span>
						<span class="bar">{#if time !== null}<i style:width="{Math.max(1.5, (time / slowest) * 100)}%"></i>{/if}</span>
						<span class="num seconds">{time === null ? 'safe' : `${time.toFixed(1)} s`}</span>
					</button>
				</li>
			{/each}
		</ol>
	</aside>
</div>

<h2 class="table-title">All missiles</h2>
<DataTable rows={shown} {columns} sort={{ key: 'range', descending: true }} caption="Surface-to-air missiles" selected={picked?.id} onselect={(sam) => (view.missile = sam.id)} />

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
		grid-template-columns: minmax(0, 1fr) 400px;
		gap: 24px;
		align-items: start;
	}
	figcaption {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 32px;
		padding: 10px 8px 0 46px;
	}
	.other {
		fill: none;
		stroke: var(--ink);
		stroke-width: 1.5;
		stroke-dasharray: 3 5;
	}
	.picked {
		display: flex;
		align-items: center;
		gap: 16px;
		min-height: 96px;
		padding-bottom: 12px;
	}
	.time {
		font-size: 2.1rem;
		font-weight: 660;
		font-stretch: 105%;
		line-height: 1.1;
		letter-spacing: -0.02em;
	}
	.guidance {
		color: var(--ink-2);
		font-size: 14px;
	}
	ol {
		max-height: min(640px, 66vh);
		overflow-y: auto;
		border-top: 1px solid var(--line-strong);
	}
	li button {
		display: grid;
		grid-template-columns: 112px minmax(0, 1fr) 84px 50px;
		gap: 10px;
		align-items: center;
		width: 100%;
		padding: 5px 8px;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: none;
		text-align: left;
		font-size: 14px;
		font-stretch: 86%;
	}
	li button:hover {
		background: var(--panel);
	}
	li button[aria-pressed='true'] {
		background: var(--raised);
		box-shadow: inset 3px 0 var(--ink);
	}
	.name {
		font-weight: 600;
	}
	.from {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--ink-2);
	}
	.bar {
		height: 8px;
	}
	.bar i {
		display: block;
		height: 100%;
		border-radius: 0 4px 4px 0;
		background: var(--threat);
	}
	.seconds {
		text-align: right;
	}
	.safe,
	.safe .from,
	.safe .name {
		color: var(--ink-3);
		font-weight: 400;
	}
	.table-title {
		margin: 44px 0 8px;
	}
	.carriers {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
	}
	@media (max-width: 1080px) {
		.stage {
			grid-template-columns: minmax(0, 1fr);
		}
		figcaption {
			padding-left: 0;
		}
	}
</style>
