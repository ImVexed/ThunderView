<script lang="ts">
	import { toggle } from './picks.ts';

	/** The rows being compared. This is also the legend of the charts below it. */
	let { picked, picks = $bindable(), only = $bindable(), showing }: { picked: { row: { id: string; name: string }; colour: string }[]; picks: string[]; only: string; showing?: string } = $props();
</script>

<div class="bar">
	{#each picked as { row, colour } (row.id)}
		<button type="button" class="chip" style:--slot={colour} title="Remove {row.name}" onclick={() => (picks = toggle(picks, row.id))}>{row.name}<span aria-hidden="true">×</span></button>
	{:else}
		<span class="none">{#if showing}Showing <b>{showing}</b>.{' '}{/if}Click rows to compare up to five.</span>
	{/each}
	{#if picked.length}
		<button type="button" class="button" aria-pressed={only === 'yes'} onclick={() => (only = only === 'yes' ? 'no' : 'yes')}>Only these</button>
		<button type="button" class="button" onclick={() => { picks = []; only = 'no'; }}>Clear</button>
	{/if}
</div>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		min-height: 28px;
		align-items: center;
	}
	.chip {
		display: flex;
		align-items: center;
		gap: 6px;
		height: 28px;
		padding: 0 8px;
		border: 1px solid var(--line-strong);
		border-left: 5px solid var(--slot);
		border-radius: 4px;
		background: var(--panel);
		font-weight: 620;
		font-stretch: 88%;
	}
	.chip span {
		color: var(--ink-3);
		font-weight: 400;
	}
	.chip:hover {
		background: var(--raised);
	}
	.none {
		color: var(--ink-2);
	}
</style>
