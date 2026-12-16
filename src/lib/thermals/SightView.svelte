<script lang="ts">
	import type { Optic } from '#lib/model/types.ts';

	let { optic, width = 240, height = 120 }: { optic: Pick<Optic, 'kind' | 'width' | 'height'>; width?: number; height?: number } = $props();

	/** The vehicle in the simulated sight: a T-80BVM, side on. */
	const TARGET = '/units/ussr_t_80bvm.webp';
	const SCREEN = 1920;

	let canvas = $state<HTMLCanvasElement>();

	/** Small repeatable random numbers, so the grain does not jump between redraws. */
	function random(seed: number) {
		let state = seed;
		return () => {
			state = (state * 1664525 + 1013904223) >>> 0;
			return state / 2 ** 32;
		};
	}

	function draw(context: CanvasRenderingContext2D, target: HTMLImageElement) {
		const thermal = optic.kind === 'thermal';
		const pixel = SCREEN / optic.width;
		const columns = Math.round(width / pixel);
		const rows = Math.round(height / pixel);
		context.canvas.width = columns;
		context.canvas.height = rows;
		context.scale(columns / width, rows / height);

		const ground = context.createLinearGradient(0, 0, 0, height);
		for (const [stop, level] of thermal ? [[0, 12], [0.5, 34], [0.54, 70], [1, 52]] : [[0, 96], [0.5, 120], [0.54, 74], [1, 100]]) {
			ground.addColorStop(stop, `rgb(${level} ${level} ${level})`);
		}
		context.fillStyle = ground;
		context.fillRect(0, 0, width, height);
		const next = random(7);
		for (let x = -10; x < width + 20; x += 9 + next() * 14) {
			const size = 6 + next() * 13;
			const level = thermal ? 44 + next() * 22 : 40 + next() * 26;
			context.fillStyle = `rgb(${level} ${level} ${level})`;
			context.beginPath();
			context.ellipse(x, height * 0.54 - size * 0.35, size * 0.7, size, 0, 0, Math.PI * 2);
			context.fill();
		}

		// A running tank glows; through night vision it is only a dark shape.
		const size = Math.min(width * 0.62, height * 1.25);
		const left = (width - size) / 2;
		const top = height * 0.74 - size * 0.4;
		context.filter = thermal ? 'grayscale(1) brightness(2.3) contrast(0.75)' : 'grayscale(1) brightness(0.62)';
		context.drawImage(target, left, top, size, size / 2);
		context.filter = 'none';

		const image = context.getImageData(0, 0, columns, rows);
		const grain = random(11);
		const noise = (thermal ? 10 : 26) * Math.min(1.6, pixel / 2);
		for (let i = 0; i < image.data.length; i += 4) {
			const level = image.data[i] + (grain() - 0.5) * noise;
			image.data[i] = thermal ? level : level * 0.3;
			image.data[i + 1] = thermal ? level : level * 1.25;
			image.data[i + 2] = thermal ? level : level * 0.45;
		}
		context.putImageData(image, 0, 0);
	}

	$effect(() => {
		const context = canvas?.getContext('2d', { willReadFrequently: true });
		if (!context) return;
		const target = new Image();
		// Read here so the effect runs again when the sight changes.
		const key = `${optic.kind}${optic.width}${width}${height}`;
		target.onload = () => key && draw(context, target);
		target.src = TARGET;
		return () => (target.onload = null);
	});
</script>

<canvas bind:this={canvas} class={optic.kind} style:aspect-ratio="{width} / {height}" aria-label="Simulated view at {optic.width} by {optic.height}"></canvas>

<style>
	canvas {
		width: 100%;
		image-rendering: pixelated;
		border-radius: 4px;
		background: var(--raised);
	}
	:global([data-polarity='black-hot']) .thermal {
		filter: invert(1);
	}
</style>
