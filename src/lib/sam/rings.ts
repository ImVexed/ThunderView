import type { Reach } from '#lib/model/types.ts';
import { ELEVATIONS, longestTime, pointOn, slantAfter } from '#lib/sim/reach.ts';

/** Turns metres from the launcher into pixels. */
export type Project = (x: number, y: number) => [number, number];

const line = (points: [number, number][]) => points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

/** Outline of everywhere a missile can hit, less the pocket around the launcher it cannot turn into. */
export function envelopePath(reach: Reach, project: Project): string {
	const rim = reach.far.map((slant, ray) => project(...pointOn(ray, slant)));
	const pocket = reach.near.map((slant, ray) => project(...pointOn(ray, slant))).reverse();
	return `M${line(rim)}L${line(pocket)}Z`;
}

/** Everything reached within so many seconds. */
export function ringPath(reach: Reach, seconds: number, project: Project): string {
	return `M${line([project(0, 0), ...ELEVATIONS.map((_, ray) => project(...pointOn(ray, slantAfter(reach, ray, seconds))))])}Z`;
}

/** Times to draw rings at: the shortest round step that gives at most eight. */
export function ringTimes(reach: Reach): number[] {
	const longest = longestTime(reach);
	const step = [1, 2, 5, 10, 20, 30].find((seconds) => longest / seconds <= 8) ?? 60;
	return Array.from({ length: Math.ceil(longest / step) - 1 }, (_, i) => (i + 1) * step);
}

/** Where to write a ring's time: on the ray nearest to a pleasant slope, if the ring gets there. */
export function labelPoint(reach: Reach, seconds: number, slope: number): [number, number] | null {
	const ray = ELEVATIONS.findIndex((angle) => angle >= slope);
	const slant = slantAfter(reach, ray, seconds);
	return slant < reach.far[ray] ? pointOn(ray, slant) : null;
}
