/** Axes for charts whose values may spread over a few units or over several powers of ten. */
import { gridStep } from '#lib/scene/solids.ts';

export interface Axis {
	/** Where a value lies, from 0 to 1. */
	at: (value: number) => number;
	ticks: number[];
}

export function axisOf(values: number[]): Axis {
	const above = values.filter((value) => value > 0).sort((a, b) => a - b);
	if (!above.length) return { at: () => 0, ticks: [0] };
	const [low, high] = [above[0], above.at(-1)!];
	const middle = above[Math.floor(above.length / 2)];
	// On a linear axis, a few very large values would crowd the rest into a corner.
	if (values.every((value) => value > 0) && high / middle > 4 && high / low > 10) {
		const [from, to] = [Math.log(low * 0.85), Math.log(high * 1.15)];
		const ticks = Array.from({ length: 9 }, (_, power) => [1, 2, 5].map((digit) => digit * 10 ** (power - 3))).flat().filter((tick) => tick >= low * 0.85 && tick <= high * 1.15);
		return { at: (value) => (Math.log(Math.max(value, low * 0.85)) - from) / (to - from), ticks };
	}
	const span = high - low || high;
	const [from, to] = [Math.max(0, low - span * 0.08), high + span * 0.08];
	const step = gridStep(to - from, 6);
	const first = Math.ceil(from / step);
	return { at: (value) => (value - from) / (to - from), ticks: Array.from({ length: Math.floor(to / step) - first + 1 }, (_, i) => +((first + i) * step).toFixed(6)) };
}

/** The labels that fit without touching one placed before them or leaving the frame, by index. */
export function labelsThatFit(points: { x: number; y: number; width: number }[], width: number, height = 14): Set<number> {
	const placed: { left: number; right: number; y: number }[] = [];
	const fit = new Set<number>();
	points.forEach((point, i) => {
		const box = { left: point.x + 7, right: point.x + 7 + point.width, y: point.y };
		if (box.right > width || placed.some((other) => Math.abs(other.y - box.y) < height && other.left < box.right && box.left < other.right)) return;
		placed.push(box);
		fit.add(i);
	});
	return fit;
}
