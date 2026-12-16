<script lang="ts">
	import { FLAG_CODE } from '#lib/model/flags.ts';
	import type { Nation } from '#lib/model/types.ts';

	let { country, size = 18 }: { country: Nation | (string & {}); size?: number } = $props();

	const code = $derived(FLAG_CODE[country]);
	const title = $derived(country === 'usa' || country === 'ussr' || country === 'gdr' || country === 'uae' ? country.toUpperCase() : country.replaceAll('_', ' '));
</script>

{#if code}
	<img src="/flags/{code}.svg" alt={title} {title} width={size} height={Math.round((size * 2) / 3)} loading="lazy" />
{/if}

<style>
	img {
		object-fit: cover;
		border-radius: 2px;
		flex: none;
		text-transform: capitalize;
	}
</style>
