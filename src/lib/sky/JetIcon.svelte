<script lang="ts">
	/** A fighter seen from above, nose to the left, centred on the origin. */
	let { scale = 1, flip = false }: { scale?: number; flip?: boolean } = $props();
</script>

<path
	transform="scale({flip ? -scale : scale} {scale})"
	d="M-17 0C-13-1.800-8-2.200-5-2.400L4-11H7.500L5-2.600 11-2.400 14-6.500H16.500L15.300 0 16.500 6.500H14L11 2.400 5 2.600 7.500 11H4L-5 2.400C-8 2.200-13 1.800-17 0Z"
/>
