<script lang="ts">
	import type { Station, UnitClass } from '#lib/model/types.ts';

	const FILE: Record<Station | UnitClass, string> = {
		gunner: 'gunner',
		commander: 'commander',
		driver: 'driver',
		sight: 'commander',
		pilot: 'pilot',
		pod: 'tpod',
		light: 'light_tank',
		medium: 'medium_tank',
		heavy: 'heavy_tank',
		td: 'destroyer_tank',
		spaa: 'spaa_tank',
		plane: 'airplane',
		heli: 'heli'
	};
	let { name, label, size = 14 }: { name: Station | UnitClass; label: string; size?: number } = $props();
</script>

<span role="img" aria-label={label} title={label} style:width="{size}px" style:height="{size}px" style:mask-image="url(/icons/{FILE[name]}.svg)"></span>

<style>
	span {
		display: inline-block;
		flex: none;
		background: currentColor;
		mask-size: contain;
		mask-position: center;
		mask-repeat: no-repeat;
	}
</style>
