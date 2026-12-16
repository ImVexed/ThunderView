<script lang="ts">
	import { AIR_STATIONS } from '#lib/model/types.ts';
	import ThermalsPage from '#lib/thermals/ThermalsPage.svelte';

	let { data } = $props();
</script>

<ThermalsPage
	title="Air thermals"
	units={data.units}
	stations={AIR_STATIONS}
	classes={[
		{ value: 'all', label: 'All' },
		{ value: 'plane', label: 'Planes' },
		{ value: 'heli', label: 'Helicopters' }
	]}
/>
