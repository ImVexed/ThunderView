<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import type { UnitRef } from '#lib/model/types.ts';
	import Flag from '#lib/ui/Flag.svelte';

	let { units, show = 2 }: { units: UnitRef[]; show?: number } = $props();
	const flagOf = (unit: UnitRef) => unit.operator ?? unit.nation;
	/** Several nations can field the same vehicle under the same flag. */
	const distinct = $derived(units.filter((unit, i) => units.findIndex((other) => other.name === unit.name && flagOf(other) === flagOf(unit)) === i));
	const title = $derived(units.map(({ name, br }) => `${name} ${formatBr(br)}`).join('\n'));
</script>

<span class="carriers" {title}>
	{#each distinct.slice(0, show) as unit (unit.id)}<span><Flag country={flagOf(unit)} size={14} />{unit.name}</span>{/each}
	{#if distinct.length > show}<small>+{distinct.length - show}</small>{/if}
</span>

<style>
	.carriers,
	span span {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.carriers {
		gap: 9px;
		max-width: 250px;
		overflow: hidden;
	}
	small {
		color: var(--ink-3);
	}
	@media (max-width: 640px) {
		.carriers {
			max-width: 136px;
		}
	}
</style>
