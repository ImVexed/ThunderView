import { describe, expect, it } from 'vitest';
import missiles from '../src/lib/generated/missiles.json' with { type: 'json' };
import type { Missile } from '../src/lib/model/types.ts';
import { markEvery, rank, runLane, turnCircle, type Setup } from '../src/lib/race/race.ts';

const missile = (id: string) => (missiles as unknown as Missile[]).find((candidate) => candidate.id === id)!;
const setup: Setup = { altitude: 5000, mach: 0.9, target: 'away', targetMach: 0.9, distance: 4000 };

describe('the turn circle', () => {
	it('is four times as wide at twice the speed, and half as wide at twice the pull', () => {
		const base = turnCircle(30, 500);
		expect(base.radius).toBeCloseTo(849.8, 1);
		expect(turnCircle(30, 1000).radius).toBeCloseTo(4 * base.radius);
		expect(turnCircle(60, 500).radius).toBeCloseTo(base.radius / 2);
		expect(turnCircle(60, 500).reversal).toBeCloseTo(base.reversal / 2);
	});
});

describe('a race', () => {
	const lanes = rank(['aim-9b', 'r-73', 'aim-9l'].map((id) => runLane(missile(id), setup)));

	it('puts hits first, soonest first, and misses last', () => {
		expect(lanes.map(({ missile: { id } }) => id)).toEqual(['r-73', 'aim-9l', 'aim-9b']);
		expect(lanes.map(({ hit }) => hit)).toEqual([true, true, false]);
	});
	it('takes longer to catch a jet that runs than one that comes on', () => {
		const running = runLane(missile('aim-9l'), setup);
		const coming = runLane(missile('aim-9l'), { ...setup, target: 'towards' });
		expect(coming.time).toBeLessThan(running.time / 1.5);
	});
	it('ends a miss once the missile is too slow to catch anything', () => {
		const last = lanes[2].samples.at(-1)!;
		expect(last.speed).toBeLessThan(300);
		expect(lanes[2].samples.at(-2)!.speed).toBeGreaterThanOrEqual(300);
	});
	it('marks long races more sparsely', () => {
		expect(markEvery(lanes)).toBe(1);
		expect(markEvery([runLane(missile('aim-120d'), { ...setup, distance: 40_000 })])).toBeGreaterThan(1);
	});
});
