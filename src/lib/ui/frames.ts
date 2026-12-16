/**
 * Calls `step` with the seconds since the last frame until it returns false.
 * The seconds are never negative, because the first frame can be stamped before
 * the loop began, and never above 0.1, so that a hidden tab does not jump ahead.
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
