<script lang="ts">
	import type { ScanPattern } from '#lib/model/types.ts';

	let {
		pattern,
		range,
		scopeRange,
		distance,
		bearing,
		seen,
		passive
	}: {
		pattern: ScanPattern;
		/** How far it sees, and how much ground the scope shows from centre to edge, in metres. */
		range: number;
		scopeRange: number;
		distance: number;
		/** Degrees clockwise from the top. */
		bearing: number;
		seen: boolean;
		passive: boolean;
	} = $props();

	const around = $derived(pattern.halfAzimuth >= 180);
	const radius = $derived((range / scopeRange) * 50);
	/** Turns faster than twice a second would only flicker, so they are drawn as a steady glow. */
	const steady = $derived(pattern.sweep < 0.5);
	const spot = $derived({
		left: 50 + Math.sin((bearing * Math.PI) / 180) * (distance / scopeRange) * 50,
		top: 50 - Math.cos((bearing * Math.PI) / 180) * (distance / scopeRange) * 50
	});
	const onScope = $derived(distance <= scopeRange);
	/** How far into a sweep the beam crosses the jet. */
	const crossing = $derived(around ? ((bearing + 360) % 360) / 360 : 0.5);
</script>

<div
	class="scope"
	class:seen
	class:steady
	class:sector={!around}
	style:--turn="{pattern.sweep}s"
	style:--refresh="{pattern.refresh}s"
	style:--late="{crossing * pattern.sweep - pattern.refresh}s"
	style:--half="{Math.min(pattern.halfAzimuth, 180)}deg"
	style:--reach="{radius * 2}%"
>
	<div class="cover"><div class="beam"></div></div>
	<span class="ring"></span>
	<span class="launcher" class:passive></span>
	{#if onScope}<span class="blip" style:left="{spot.left}%" style:top="{spot.top}%"></span>{/if}
</div>

<style>
	.scope {
		position: relative;
		aspect-ratio: 1;
		border-radius: 50%;
		overflow: hidden;
		background:
			linear-gradient(var(--line), var(--line)) 50% 50% / 1px 100% no-repeat,
			linear-gradient(var(--line), var(--line)) 50% 50% / 100% 1px no-repeat,
			radial-gradient(circle, transparent 24.6%, var(--line) 25% 25.4%, transparent 25.800%),
			var(--panel);
		box-shadow: inset 0 0 0 1px var(--line-strong);
	}
	.cover,
	.ring {
		position: absolute;
		left: 50%;
		top: 50%;
		width: var(--reach);
		height: var(--reach);
		translate: -50% -50%;
		border-radius: 50%;
	}
	.cover {
		overflow: hidden;
		background: color-mix(in oklab, var(--night) 13%, transparent);
	}
	.ring {
		box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--night) 55%, transparent);
	}
	.sector .cover,
	.sector .ring {
		mask: conic-gradient(from calc(-1 * var(--half)), #000 calc(2 * var(--half)), transparent 0);
	}
	.beam {
		position: absolute;
		inset: 0;
		background: conic-gradient(from 0deg, transparent 62%, color-mix(in oklab, var(--night) 10%, transparent) 70%, color-mix(in oklab, var(--night) 88%, transparent));
		animation: turn var(--turn) linear infinite;
	}
	.sector .beam {
		background: conic-gradient(from -5deg, color-mix(in oklab, var(--night) 80%, transparent) 10deg, transparent 0);
		animation: sway var(--turn) ease-in-out infinite alternate;
	}
	.steady .beam {
		animation: none;
		background: radial-gradient(circle, color-mix(in oklab, var(--night) 50%, transparent), transparent);
	}
	.launcher {
		position: absolute;
		left: calc(50% - 3px);
		top: calc(50% - 3px);
		width: 6px;
		height: 6px;
		background: var(--ink);
	}
	.blip {
		position: absolute;
		width: 9px;
		height: 9px;
		margin: -4.500px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1.500px var(--ink-3);
	}
	.seen .blip {
		width: 13px;
		height: 13px;
		margin: -6.500px;
		box-shadow: none;
		background: var(--you);
		animation: glow var(--refresh) linear var(--late) infinite;
	}
	.steady.seen .blip {
		animation: none;
	}
	@keyframes turn {
		to {
			rotate: 360deg;
		}
	}
	@keyframes sway {
		from {
			rotate: calc(-1 * var(--half));
		}
		to {
			rotate: var(--half);
		}
	}
	@keyframes glow {
		0% {
			opacity: 1;
			scale: 1.35;
		}
		18% {
			scale: 1;
		}
		100% {
			opacity: 0.28;
		}
	}
</style>
