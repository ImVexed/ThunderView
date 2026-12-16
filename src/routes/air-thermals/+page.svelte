<script lang="ts">
	import { AIR_STATIONS } from '#lib/model/types.ts';
	import ThermalsPage from '#lib/thermals/ThermalsPage.svelte';

	let { data } = $props();
</script>

<ThermalsPage
	title="Air thermals and night vision"
	lead="Every aircraft with a thermal or night-vision sight, lined up by battle rating. Pick one to look through its sights."
	units={data.units}
	stations={AIR_STATIONS}
	lowest={0}
	classes={[
		{ value: 'all', label: 'All' },
		{ value: 'plane', label: 'Planes' },
		{ value: 'heli', label: 'Helicopters' }
	]}
/>
