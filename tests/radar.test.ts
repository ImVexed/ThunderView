import { describe, expect, it } from 'vitest';
import { bestRange, detectionRange } from '../src/lib/model/radar.ts';
import type { GroundRadar, RadarBeam } from '../src/lib/model/types.ts';
import { look } from '../src/lib/radar/see.ts';

const beam: RadarBeam = { label: 'Search', range: 20_000, rcs: 1, cap: 35_000, closingOnly: false, lookDown: false };
const radar: GroundRadar = {
	id: 'test',
	name: 'Test',
	passive: false,
	beam,
	patterns: [{ label: 'Full circle', halfAzimuth: 180, elevation: [2, 30], refresh: 2, sweep: 1 }],
	steer: [0, 30],
	track: null,
	optical: 0
};

describe('detection range', () => {
	it('doubles for a target sixteen times as large', () => {
		expect(detectionRange({ ...beam, cap: 1e6 }, 16)).toBeCloseTo(40_000);
	});
	it('stops at the limit of the beam', () => {
		expect(detectionRange(beam, 16)).toBe(35_000);
	});
	it('leaves out beams that only see closing targets when the target runs', () => {
		const beams = [beam, { ...beam, range: 30_000, closingOnly: true }];
		expect(bestRange(beams, 1, true)).toBe(30_000);
		expect(bestRange(beams, 1, false)).toBe(20_000);
	});
});

describe('a ground radar looking for a jet', () => {
	it.each([
		['seen', { distance: 10_000, altitude: 2000 }],
		['far', { distance: 21_000, altitude: 2000 }],
		['above', { distance: 2000, altitude: 2000 }],
		['below', { distance: 10_000, altitude: 100 }]
	] as const)('finds it %s', (sight, place) => {
		expect(look(radar, { ...place, rcs: 1 }).sight).toBe(sight);
	});
	it('ignores the size on radar when the searcher is infrared', () => {
		const passive = { ...radar, passive: true };
		expect(look(passive, { distance: 1, altitude: 1, rcs: 0.01 }).range).toBe(look(passive, { distance: 1, altitude: 1, rcs: 25 }).range);
	});
});
