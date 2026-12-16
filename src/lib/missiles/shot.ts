import type { Missile } from '#lib/model/types.ts';
import { atmosphere } from '#lib/sim/atmosphere.ts';
import { fly, G, type Sample } from '#lib/sim/missile.ts';

/** Below this speed in m/s a spent missile catches nothing that flies. */
const USEFUL_SPEED = 300;

/** A level shot at nothing, up to the moment the missile is too slow to matter. */
export function levelShot(missile: Missile, altitude: number, mach: number): Sample[] {
	const { samples } = fly(
		missile.flight,
		{ carrierAltitude: altitude, carrierSpeed: mach * atmosphere(altitude).sound, targetAltitude: altitude, targetSpeed: 0, targetDistance: 1e7 },
		{ sampleEvery: 0.1, level: true }
	);
	const top = samples.reduce((best, sample, i) => (sample.speed > samples[best].speed ? i : best), 0);
	const spent = samples.findIndex((sample, i) => i > top && !sample.burning && sample.speed < USEFUL_SPEED);
	return spent < 0 ? samples : samples.slice(0, spent + 1);
}

/** Radius in metres of the circle flown at a steady pull, and the seconds it takes to come about on it. */
export function turnCircle(overload: number, speed: number): { radius: number; reversal: number } {
	const radius = (speed * speed) / (overload * G);
	return { radius, reversal: (Math.PI * radius) / speed };
}
