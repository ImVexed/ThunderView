<script lang="ts">
	import { formatBr } from '#lib/model/br.ts';
	import type { UnitRef } from '#lib/model/types.ts';
	import Flag from './Flag.svelte';

	let { unit, br = true }: { unit: UnitRef; br?: boolean } = $props();
</script>

<a href="https://wiki.warthunder.com/unit/{unit.id}" target="_blank" rel="noopener" title="{unit.name} on the War Thunder wiki">
	<Flag country={unit.operator ?? unit.nation} size={16} />
	<span class="name">{unit.name}</span>
	{#if br}<span class="br num">{formatBr(unit.br)}</span>{/if}
</a>

<style>
	a {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
		text-decoration: none;
	}
	a:hover .name {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.br {
		color: var(--ink-3);
		font-size: 0.87em;
	}
</style>
