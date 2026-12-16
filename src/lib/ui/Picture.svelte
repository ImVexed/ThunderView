<script lang="ts">
	let { id, name, width = 160 }: { id: string; name: string; width?: number } = $props();
	let missing = $state<string | null>(null);
</script>

<!-- A few vehicles have no render in the game files, so the box stays empty for those. -->
<div style:width="{width}px">
	{#if missing !== id}
		<img src="/units/{id}.webp" alt={name} width="400" height="200" loading="lazy" onerror={() => (missing = id)} />
	{/if}
</div>

<style>
	div {
		max-width: 100%;
		aspect-ratio: 2;
		max-width: 100%;
		flex: none;
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
</style>
