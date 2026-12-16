<script lang="ts">
	import { SIGHT_LABEL, type Sight } from './see.ts';

	let { sight }: { sight: Sight } = $props();
	const MARK: Record<Sight, string> = { seen: '●', far: '→', above: '↑', below: '↓', aside: '↷' };
</script>

<span class:seen={sight === 'seen'}><i aria-hidden="true">{MARK[sight]}</i>{SIGHT_LABEL[sight]}</span>

<style>
	span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		min-width: 92px;
		color: var(--ink-3);
	}
	i {
		width: 12px;
		text-align: center;
		font-style: normal;
	}
	.seen {
		color: var(--ink);
		font-weight: 680;
	}
	.seen i {
		color: var(--threat);
	}
</style>
