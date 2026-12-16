<script lang="ts" generics="T extends string | number">
	let { label, options, value = $bindable() }: { label: string; options: readonly { value: T; label: string; hint?: string }[]; value: T } = $props();
</script>

<div role="group" aria-label={label}>
	{#each options as option (option.value)}
		<button type="button" aria-pressed={value === option.value} title={option.hint} onclick={() => (value = option.value)}>{option.label}</button>
	{/each}
</div>

<style>
	div {
		display: inline-flex;
		height: 34px;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		overflow: hidden;
		background: var(--panel);
	}
	button {
		border: 0;
		padding: 0 12px;
		background: none;
		color: var(--ink-2);
		white-space: nowrap;
	}
	button + button {
		border-left: 1px solid var(--line);
	}
	button:hover {
		color: var(--ink);
		background: var(--raised);
	}
	button[aria-pressed='true'] {
		background: var(--ink);
		color: var(--ground);
	}
	button:focus-visible {
		outline-offset: -3px;
	}
</style>
