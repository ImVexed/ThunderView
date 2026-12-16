import { describe, expect, it } from 'vitest';
import { standing } from '../src/lib/compare/heat.ts';
import { colourOf, pickedRows, SLOTS, toggle } from '../src/lib/compare/picks.ts';
import { axisOf, labelsThatFit } from '../src/lib/charts/scale.ts';
import { beamProfile, gridStep, skinOf, sliceOf } from '../src/lib/scene/solids.ts';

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
	it('gives a low score to a value that most rows share', () => {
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
	const look = { colour: '#fff', face: 1, skin: 1 };
	it('go all the way round a launcher', () => {
		const ring = skinOf({ kind: 'dome', profile: [[10, 0], [0, 5]], ...look }).map(([edge]) => edge);
		expect(Math.min(...ring.map(([x]) => x))).toBeCloseTo(-10);
		expect(Math.max(...ring.map(([, , z]) => z))).toBeCloseTo(10);
		expect(Math.min(...ring.map(([, , z]) => z))).toBeCloseTo(-10);
	});
	it('spread a nose radar over its width, level with the jet', () => {
		const fan = { kind: 'fan' as const, azimuth: [-60, 60] as [number, number], elevation: [-30, 30] as [number, number], range: 100, ...look };
		const [, first] = sliceOf(fan).faces[0];
		expect(first[0]).toBeCloseTo(50);
		expect(first[2]).toBeCloseTo(-86.6, 1);
		expect(Math.min(...skinOf(fan).flat().map(([, y]) => y))).toBeCloseTo(-50);
	});
	it('open a seeker cone equally far to all sides', () => {
		const points = skinOf({ kind: 'cone', half: 30, range: 10, ...look }).flat();
		expect(Math.max(...points.map(([, y]) => y))).toBeCloseTo(5);
		expect(Math.max(...points.map(([, , z]) => z))).toBeCloseTo(5);
		expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(10);
	});
	it('label the grid at round steps', () => {
		expect([gridStep(47), gridStep(120), gridStep(3)]).toEqual([10, 50, 1]);
	});
});

describe('the axes of the map', () => {
	it('spread values evenly when they are alike', () => {
		const { at, ticks } = axisOf([10, 20, 30]);
		expect(at(20)).toBeCloseTo(0.5);
		expect(ticks).toEqual([10, 15, 20, 25, 30]);
	});
	it('count in powers when a few values dwarf the rest', () => {
		const { at, ticks } = axisOf([2, 3, 4, 5, 100]);
		expect(at(20) - at(2)).toBeCloseTo(at(50) - at(5));
		expect(ticks).toEqual([2, 5, 10, 20, 50, 100]);
	});
	it('name the first of two points that would overlap', () => {
		expect([...labelsThatFit([{ x: 0, y: 0, width: 50 }, { x: 20, y: 5, width: 50 }, { x: 20, y: 30, width: 50 }, { x: 180, y: 60, width: 50 }], 200)]).toEqual([0, 2]);
	});
});
