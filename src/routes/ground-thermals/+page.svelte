<script lang="ts">
	import { GROUND_STATIONS } from '#lib/model/types.ts';
	import ThermalsPage from '#lib/thermals/ThermalsPage.svelte';

	let { data } = $props();
</script>

<ThermalsPage
	title="Ground thermals and night vision"
	lead="Every ground vehicle with a thermal or night-vision sight, lined up by battle rating. Pick one to look through its sights."
	units={data.units}
	stations={GROUND_STATIONS}
	lowest={0}
	classes={[
		{ value: 'all', label: 'All' },
		{ value: 'light', label: 'Light' },
		{ value: 'medium', label: 'Medium' },
		{ value: 'heavy', label: 'Heavy' },
		{ value: 'td', label: 'Destroyer' },
		{ value: 'spaa', label: 'Anti-air' }
	]}
/>
