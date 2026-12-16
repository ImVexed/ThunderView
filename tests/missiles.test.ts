import { describe, expect, it } from 'vitest';
import missiles from '../src/lib/generated/missiles.json' with { type: 'json' };
import { levelShot, turnCircle } from '../src/lib/missiles/shot.ts';
import type { Missile, SeekerView } from '../src/lib/model/types.ts';
import { lockAhead } from '../src/lib/radar/see.ts';

describe('the turn circle', () => {
	it('is four times as wide at twice the speed, and half as wide at twice the pull', () => {
		const base = turnCircle(30, 500);
		expect(base.radius).toBeCloseTo(849.8, 1);
		expect(turnCircle(30, 1000).radius).toBeCloseTo(4 * base.radius);
		expect(turnCircle(60, 500).radius).toBeCloseTo(base.radius / 2);
		expect(turnCircle(60, 500).reversal).toBeCloseTo(base.reversal / 2);
	});
});

describe('a level shot', () => {
	it('ends once the missile is too slow to catch anything', () => {
		const samples = levelShot((missiles as unknown as Missile[]).find(({ id }) => id === 'aim-9b')!, 5000, 0.9);
		expect(samples.at(-1)!.speed).toBeLessThan(300);
		expect(samples.at(-2)!.speed).toBeGreaterThanOrEqual(300);
	});
});

describe('a seeker before launch', () => {
	const heat: SeekerView = { lockAngle: 30, gimbal: 40, rate: 20, heat: { rear: 10_000, allAspect: 4000, imaging: false, gate: 0, twoColour: false }, radar: null };
	const target = { ahead: 8000, above: 0, aside: 0, rcs: 5, closing: false };

	it('sees the exhaust farther than the nose', () => {
		expect(lockAhead(heat, target).sight).toBe('seen');
		expect(lockAhead(heat, { ...target, closing: true }).sight).toBe('far');
	});
	it('measures the angle off the nose upwards as well as sideways', () => {
		expect(lockAhead(heat, { ...target, ahead: 5000, above: 2000, aside: 1000 }).sight).toBe('seen');
		expect(lockAhead(heat, { ...target, ahead: 5000, above: 2400, aside: 2400 }).sight).toBe('aside');
	});
});
