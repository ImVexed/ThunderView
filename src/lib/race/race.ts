import type { Missile } from '#lib/model/types.ts';
import { atmosphere } from '#lib/sim/atmosphere.ts';
import { fly, G, type Flight, type Sample } from '#lib/sim/missile.ts';

/** Below this speed in m/s a spent missile catches nothing that flies. */
const USEFUL_SPEED = 300;

/** What the missiles are fired at: a jet running away, one coming on, or nothing. */
export type Target = 'away' | 'towards' | 'none';

export interface Setup {
	altitude: number;
	/** Mach numbers of the launching jet and of the target. */
	mach: number;
	target: Target;
	targetMach: number;
	/** Metres to the target at launch. */
	distance: number;
}

export interface Lane {
	missile: Missile;
	flight: Flight;
	/** Every tenth of a second, up to the moment the missile hits or is too slow to matter. */
	samples: Sample[];
	hit: boolean;
	/** Seconds to the end of the lane, and metres from the launch point. */
	time: number;
	end: number;
}

export const SAMPLES_PER_SECOND = 10;

/** Speed of the target along the track in m/s; positive when it runs. */
export function targetSpeed(setup: Setup): number {
	const speed = setup.targetMach * atmosphere(setup.altitude).sound;
	return setup.target === 'away' ? speed : setup.target === 'towards' ? -speed : 0;
}

/** Flies one missile and cuts the flight where it stops being a threat. */
export function runLane(missile: Missile, setup: Setup): Lane {
	const chasing = setup.target !== 'none';
	const flight = fly(
		missile.flight,
		{
			carrierAltitude: setup.altitude,
			carrierSpeed: setup.mach * atmosphere(setup.altitude).sound,
			targetAltitude: setup.altitude,
			targetSpeed: targetSpeed(setup),
			targetDistance: chasing ? setup.distance : 1e7
		},
		{ sampleEvery: 1 / SAMPLES_PER_SECOND, level: !chasing }
	);
	const hit = flight.outcome === 'hit';
	const top = flight.samples.reduce((best, sample, i) => (sample.speed > flight.samples[best].speed ? i : best), 0);
	const spent = flight.samples.findIndex((sample, i) => i > top && !sample.burning && sample.speed < USEFUL_SPEED);
	const samples = hit || spent < 0 ? flight.samples : flight.samples.slice(0, spent + 1);
	const last = samples[samples.length - 1];
	return { missile, flight, samples, hit, time: last.t, end: last.x };
}

/** Radius in metres of the circle flown at a steady pull, and the seconds it takes to come about on it. */
export function turnCircle(overload: number, speed: number): { radius: number; reversal: number } {
	const radius = (speed * speed) / (overload * G);
	return { radius, reversal: (Math.PI * radius) / speed };
}

/** Seconds between marks, the same in every lane so that gaps compare: as few as keep the longest flight readable. */
export function markEvery(lanes: Lane[]): number {
	const longest = Math.max(0, ...lanes.map(({ time }) => time));
	return [1, 2, 5, 10].find((seconds) => longest / seconds <= 45) ?? 20;
}

/** Hits first, soonest first; then the others by how far they got. */
export function rank(lanes: Lane[]): Lane[] {
	return lanes.toSorted((a, b) => Number(b.hit) - Number(a.hit) || (a.hit ? a.time - b.time : b.end - a.end));
}
