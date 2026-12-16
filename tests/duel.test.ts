import { describe, expect, it } from 'vitest';
import fighters from '../src/lib/generated/fighters.json' with { type: 'json' };
import missiles from '../src/lib/generated/missiles.json' with { type: 'json' };
import radars from '../src/lib/generated/airRadars.json' with { type: 'json' };
import { launchRange, playDuel, verdict, type Contender, type Duel, type Side } from '../src/lib/duel/duel.ts';
import type { AirRadar, Fighter, Missile } from '../src/lib/model/types.ts';
import { atmosphere } from '../src/lib/sim/atmosphere.ts';

const missile = (id: string) => (missiles as unknown as Missile[]).find((candidate) => candidate.id === id)!;
function contender(id: string, arm: string): Contender {
	const fighter = (fighters as Fighter[]).find((candidate) => candidate.id === id)!;
	return { fighter, radar: (radars as unknown as AirRadar[]).find((radar) => radar.id === fighter.radar)!, missile: missile(arm), mach: 1 };
}

describe('head-on launch range', () => {
	it('never exceeds the game tables where they apply', () => {
		const guided = (missiles as unknown as Missile[]).filter(({ seeker }) => seeker === 'arh' || seeker === 'sarh');
		for (const candidate of guided) {
			for (const zone of candidate.zones.filter(({ fighterMach }) => fighterMach === 0.9)) {
				const speed = 0.9 * atmosphere(zone.altitude).sound;
				expect(launchRange(candidate, zone.altitude, speed, speed), `${candidate.name} at ${zone.altitude} m`).toBeLessThanOrEqual(zone.head * 1.001);
			}
		}
	});
});

describe('a head-on pass', () => {
	const duel = playDuel([contender('f_15c_msip2', 'aim-120a'), contender('su_27sm', 'r-77')], 6000);

	it('puts each side through its steps in order', () => {
		for (const side of duel.sides) {
			expect(side.happenings.map(({ moment }) => moment)).toEqual(['sees', 'locks', 'shoots', 'active', 'hits']);
			const times = side.happenings.map(({ time }) => time);
			expect(times).toEqual(times.toSorted((a, b) => a - b));
			expect(times.at(-1)).toBeLessThan(duel.length);
		}
	});
	it('brings a missile to where the other jet is when it hits', () => {
		const [me, other] = duel.sides;
		const [launch, hit] = ['shoots', 'hits'].map((moment) => me.happenings.find((happening) => happening.moment === moment)!);
		const missileAt = me.speed * launch.time + me.shot.at(-1)!.x;
		const jetAt = duel.start - other.speed * hit.time;
		expect(Math.abs(missileAt - jetAt)).toBeLessThan(150);
	});
	it('switches the seeker on at the distance in the game files', () => {
		const [me] = duel.sides;
		const [launch, active] = ['shoots', 'active'].map((moment) => me.happenings.find((happening) => happening.moment === moment)!);
		const sample = me.shot[Math.round((active.time - launch.time) * 10)];
		expect(sample.toTarget).toBeLessThanOrEqual(20_000);
		expect(sample.toTarget).toBeGreaterThan(19_700);
	});
	it('lets a stealthy jet get much closer before it is seen', () => {
		const stealthy = playDuel([contender('f_35a', 'aim-120c-5'), contender('su_27sm', 'r-77')], 6000);
		expect(stealthy.sides[1].sees).toBeLessThan(duel.sides[1].sees / 3);
	});
	it('starts no farther apart than the two sides of an air battle', () => {
		const far = playDuel([contender('su_30sm2', 'r-77-1'), contender('su_27sm', 'r-77')], 6000);
		expect(far.sides[0].sees).toBeGreaterThan(300_000);
		expect(far.start).toBe(100_000);
		for (const { happenings } of far.sides) {
			for (const { time, distance } of happenings) {
				expect(time).toBeGreaterThanOrEqual(0);
				expect(distance).toBeLessThanOrEqual(100_000);
			}
		}
	});
	it('calls it even when both see each other from the start', () => {
		const unarmed = (id: string) => ({ ...contender(id, 'r-77'), missile: null });
		const far = playDuel([unarmed('su_30sm2'), unarmed('f_15c_msip2')], 6000);
		expect(verdict(far, ['A', 'B'])).toBe('Both see each other from the start');
	});
});

describe('the verdict', () => {
	const side = (times: Partial<Record<'sees' | 'shoots' | 'hits', number>>, sees = 1000): Side => ({
		speed: 300,
		sees,
		locks: 0,
		shoots: 0,
		shot: [],
		happenings: Object.entries(times).map(([moment, time]) => ({ moment: moment as 'sees', time, distance: 1 }))
	});
	const duel = (a: Side, b: Side): Duel => ({ start: 100_000, length: 1, closing: 1, sides: [a, b] });

	it.each([
		[side({ shoots: 10, hits: 20 }), side({ shoots: 25, hits: 30 }), 'A hits before B can shoot'],
		[side({ shoots: 10, hits: 30 }), side({ shoots: 14, hits: 40 }), 'A shoots first, by 4.0 seconds'],
		[side({ shoots: 10, hits: 30 }), side({ shoots: 14, hits: 28 }), 'A shoots first, but B hits first'],
		[side({ sees: 1 }), side({ shoots: 14, hits: 28 }), 'Only B gets a radar shot'],
		[side({}, 90_000), side({}, 60_000), 'A sees first, by 30 km']
	])('reads %#', (a, b, text) => {
		expect(verdict(duel(a, b), ['A', 'B'])).toBe(text);
	});
});
