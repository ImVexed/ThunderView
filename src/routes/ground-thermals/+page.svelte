<script lang="ts">
	import { GROUND_STATIONS } from '#lib/model/types.ts';
	import ThermalsPage from '#lib/thermals/ThermalsPage.svelte';

	let { data } = $props();
</script>

<ThermalsPage
	title="Ground thermals"
	units={data.units}
	stations={GROUND_STATIONS}
	classes={[
		{ value: 'all', label: 'All' },
		{ value: 'light', label: 'Light' },
		{ value: 'medium', label: 'Medium' },
		{ value: 'heavy', label: 'Heavy' },
		{ value: 'td', label: 'TD' },
		{ value: 'spaa', label: 'SPAA' }
	]}
/>
