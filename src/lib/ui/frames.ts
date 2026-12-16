/**
 * Calls `step` with the seconds since the last frame until it returns false.
 * The first frame can carry a time from before the loop began, so time never
 * runs backwards, and a tab that was hidden does not jump ahead.
 */
export function everyFrame(step: (seconds: number) => boolean | void): () => void {
	let last = performance.now();
	let frame = requestAnimationFrame(function tick(time) {
		const seconds = Math.min(0.1, Math.max(0, (time - last) / 1000));
		last = time;
		if (step(seconds) !== false) frame = requestAnimationFrame(tick);
	});
	return () => cancelAnimationFrame(frame);
}

export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
