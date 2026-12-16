<script lang="ts">
	let { label, value = $bindable(), min, max, step = 1, text }: { label: string; value: number; min: number; max: number; step?: number; text: string } = $props();
</script>

<label>
	<span class="name">{label}</span>
	<output class="num">{text}</output>
	<input type="range" bind:value {min} {max} {step} aria-valuetext={text} />
</label>

<style>
	label {
		display: grid;
		grid-template-columns: 1fr auto;
		column-gap: 12px;
		min-width: 150px;
		flex: 1;
	}
	.name {
		color: var(--ink-2);
	}
	output {
		font-weight: 600;
	}
	input {
		grid-column: 1 / -1;
	}
</style>
