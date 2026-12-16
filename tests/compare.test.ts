import { describe, expect, it } from 'vitest';
import { standing } from '../src/lib/compare/heat.ts';
import { colourOf, pickedRows, SLOTS, toggle } from '../src/lib/compare/picks.ts';
import { beamProfile, fan, gridStep, revolve } from '../src/lib/scene/solids.ts';

describe('picked rows', () => {
	it('keep their colour when another is dropped', () => {
		const picks = toggle(['a', 'b', 'c'], 'b');
		expect(picks).toEqual(['a', '', 'c']);
		expect(colourOf(picks, 'c')).toBe('var(--s3)');
		expect(toggle(picks, 'd')).toEqual(['a', 'd', 'c']);
	});
	it('never outnumber the colours', () => {
		const picks = 'abcdefg'.split('').reduce(toggle, [] as string[]);
		expect(picks).toHaveLength(SLOTS);
		expect(picks.at(-1)).toBe('g');
	});
	it('leave out rows that no longer exist', () => {
		expect(pickedRows([{ id: 'a' }], ['x', 'a'])).toEqual([{ row: { id: 'a' }, colour: 'var(--s2)' }]);
	});
});

describe('the standing of a value in its column', () => {
	it('runs from the worst to the best', () => {
		expect(standing([10, 30, null, 20], 'high')).toEqual([0, 1, null, 0.5]);
		expect(standing([10, 30, null, 20], 'low')).toEqual([1, 0, null, 0.5]);
	});
	it('gives little to a value that most rows share', () => {
		const marks = standing([360, 360, 360, 360, 90], 'high');
		expect(marks[0]).toBe(0.25);
		expect(standing([5, 5], 'high')).toEqual([0, 0]);
	});
});

describe('bodies in the 3D view', () => {
	it('cut a beam at its range and at the ceiling', () => {
		const profile = beamProfile([0, 60], 40, 15);
		expect(Math.max(...profile.map(([, y]) => y))).toBeCloseTo(15);
		expect(Math.max(...profile.map(([x]) => x))).toBeCloseTo(40);
		expect(profile.every(([x, y]) => Math.hypot(x, y) <= 40.001)).toBe(true);
		// The corner where range and ceiling meet.
		expect(profile.some(([x, y]) => Math.abs(x - Math.sqrt(40 ** 2 - 15 ** 2)) < 1e-6 && Math.abs(y - 15) < 1e-6)).toBe(true);
	});
	it('keep the near half open', () => {
		const { strips } = revolve([[10, 0], [0, 5]], { colour: '#fff', face: 1, skin: 1 });
		expect(strips.flat().every(([, , z]) => z <= 1e-9)).toBe(true);
	});
	it('spread a nose radar over its width, level with the jet', () => {
		const { faces, strips } = fan([-60, 60], [-30, 30], 100, { colour: '#fff', face: 1, skin: 1 });
		const [, first] = faces[0];
		expect(first[0]).toBeCloseTo(50);
		expect(first[2]).toBeCloseTo(-86.6, 1);
		expect(Math.min(...strips.flat().map(([, y]) => y))).toBeCloseTo(-50);
	});
	it('label the grid at round steps', () => {
		expect([gridStep(47), gridStep(120), gridStep(3)]).toEqual([10, 50, 1]);
	});
});
