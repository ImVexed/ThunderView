import { describe, expect, it } from 'vitest';
import sams from '../src/lib/generated/sams.json' with { type: 'json' };
import type { Envelope, Sam } from '../src/lib/model/types.ts';
import { CEILING, ELEVATIONS, outline, pointOn, reachAt, shoot } from '../src/lib/sim/reach.ts';

const all = sams as unknown as Sam[];
const sam = (id: string) => all.find((candidate) => candidate.id === id)!;

describe('a shot at a jet that runs', () => {
	// The distance grows until the missile is faster than the jet. That turning
	// point used to count as flying past, for whichever shots a step landed on.
	it('hits from every distance up to the edge of reach', () => {
		for (const id of ['vt1', '9m331', 'roland-3', '9m311-1m']) {
			const { flight, maxRange, running } = sam(id);
			const edge = reachAt(running, 3000);
			for (let distance = 1500; distance < edge * 0.97; distance += 37) {
				expect(shoot(flight, maxRange, { distance, altitude: 3000 }, 1).hits, `${id} at ${distance} m`).toBe(true);
			}
		}
	});
	it('reaches less far than at one that comes in', () => {
		for (const { name, incoming, running } of all) {
			expect(reachAt(running, 500), name).toBeLessThan(reachAt(incoming, 500));
		}
	});
});

describe('envelopes', () => {
	it('have no notches', () => {
		// A notch is an edge that falls back and then recovers by more than a tenth of the reach.
		// Rays without any hit say nothing about where the edge is.
		const notch = (envelope: Envelope) => {
			const far = envelope.far.filter((slant) => slant > 0);
			const top = Math.max(...far);
			return Math.max(...far.slice(1, -1).map((edge, i) => Math.min(far[i], far[i + 2]) - edge)) / top;
		};
		const bad = all.flatMap(({ name, incoming, running }) => [...(notch(incoming) > 0.1 ? [`${name} incoming`] : []), ...(notch(running) > 0.1 ? [`${name} running`] : [])]);
		expect(bad).toEqual([]);
	});
	it('draw across a ray without a hit, unless it is the first or last', () => {
		const far = ELEVATIONS.map((_, ray) => (ray === 10 || ray < 2 ? 0 : 5000));
		const points = outline({ near: [], far });
		expect(points.slice(0, 2)).toEqual([[0, 0], [0, 0]]);
		expect(points.slice(2).every(([x, y]) => Math.abs(Math.hypot(x, y) - 5000) < 1)).toBe(true);
	});
	it('are cut flat at the ceiling', () => {
		const points = outline({ near: [], far: ELEVATIONS.map(() => 40_000) });
		expect(points.at(-1)).toEqual([0, CEILING]);
		expect(points.at(-2)![1]).toBe(CEILING);
		expect(points.at(-2)![0]).toBeCloseTo(Math.sqrt(40_000 ** 2 - CEILING ** 2), -3);
	});
	it('give the ground distance at an altitude', () => {
		const sphere = { near: [], far: ELEVATIONS.map(() => 10_000) };
		expect(reachAt(sphere, 6000)).toBeCloseTo(8000, -2);
		expect(reachAt(sphere, 11_000)).toBe(0);
		expect(pointOn(0, 10_000)).toEqual([10_000, 0]);
	});
});
