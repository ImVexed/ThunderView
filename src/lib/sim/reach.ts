import type { Envelope, FlightModel } from '../model/types.ts';
import { atmosphere } from './atmosphere.ts';
import { fly, type Flight, type FlightOptions } from './missile.ts';

/** Mach number of the target that envelopes are simulated against. The game's own launch tables use the same. */
export const JET_MACH = 0.9;
/** Altitude up to which envelopes are drawn, in metres. Few jets fly higher. */
export const CEILING = 15_000;
/** Envelopes are worked out somewhat past the ceiling, so that cutting them there leaves a clean edge. */
const TOP = 20_000;
const RAYS = 37;
const SCAN = 60;

/** Elevation of each ray in radians. They are closer together near the horizon, where long-range missiles fly. */
export const ELEVATIONS = Array.from({ length: RAYS }, (_, i) => (Math.PI / 2) * (i / (RAYS - 1)) ** 1.7);

/** Point on a ray, as ground distance and altitude. */
export const pointOn = (ray: number, slant: number): [number, number] => [slant * Math.cos(ELEVATIONS[ray]), slant * Math.sin(ELEVATIONS[ray])];

/** Which way the jet flies: away from the launcher, towards it, or not at all. */
export type Heading = 1 | -1 | 0;

export interface GroundShot extends Flight {
	/** Hits, with the launcher and the point of impact both inside the missile's range limit. */
	hits: boolean;
}

/** Fires a ground-launched missile at a jet in level flight. */
export function shoot(model: FlightModel, maxRange: number, jet: { distance: number; altitude: number }, heading: Heading, options: FlightOptions = {}): GroundShot {
	const altitude = Math.max(jet.altitude, 30);
	const speed = heading * JET_MACH * atmosphere(altitude).sound;
	const flight = fly(model, { carrierAltitude: 0, carrierSpeed: 0, targetAltitude: altitude, targetSpeed: speed, targetDistance: Math.max(jet.distance, 1) }, { step: 0.04, sampleEvery: 0, ...options });
	const impact = Math.hypot(jet.distance + speed * flight.time, altitude);
	return { ...flight, hits: flight.outcome === 'hit' && impact <= maxRange && Math.hypot(jet.distance, altitude) <= maxRange * 1.0001 };
}

/** Moves `good` towards `bad` until they are within ten metres. */
function edge(hits: (slant: number) => boolean, good: number, bad: number): number {
	while (Math.abs(bad - good) > 10) {
		const middle = (good + bad) / 2;
		if (hits(middle)) good = middle;
		else bad = middle;
	}
	return Math.round(good);
}

/** The longest unbroken run of hits, so that a single hit beyond the edge does not stretch the envelope. */
function longestRun(hits: boolean[]): [first: number, last: number] | null {
	let best: [number, number] | null = null;
	let start = -1;
	hits.concat(false).forEach((hit, i) => {
		if (hit && start < 0) start = i;
		if (!hit && start >= 0) {
			if (!best || i - 1 - start > best[1] - best[0]) best = [start, i - 1];
			start = -1;
		}
	});
	return best;
}

/** Flies the missile along rays from the launcher and notes where the jet has to be for it to hit. */
export function envelopeOf(model: FlightModel, maxRange: number, heading: 1 | -1): Envelope {
	const envelope: Envelope = { near: [], far: [] };
	for (let ray = 0; ray < RAYS; ray++) {
		const limit = Math.min(maxRange, TOP / Math.sin(ELEVATIONS[ray]) || Infinity);
		const hits = (slant: number) => {
			const [distance, altitude] = pointOn(ray, slant);
			return shoot(model, maxRange, { distance, altitude }, heading).hits;
		};
		const scan = Array.from({ length: SCAN }, (_, i) => (limit * (i + 1)) / SCAN);
		const run = longestRun(scan.map(hits));
		envelope.near.push(run ? edge(hits, scan[run[0]], run[0] === 0 ? 0 : scan[run[0] - 1]) : 0);
		envelope.far.push(run ? (run[1] === SCAN - 1 ? Math.round(limit) : edge(hits, scan[run[1]], scan[run[1] + 1])) : 0);
	}
	return envelope;
}

/** Outer edge of an envelope from the ground up, as ground distance and altitude, cut at the ceiling. */
export function outline(envelope: Envelope, ceiling = CEILING): [number, number][] {
	const points: [number, number][] = [];
	const live = envelope.far.map((_, ray) => ray).filter((ray) => envelope.far[ray] > 0);
	for (let ray = 0; ray < RAYS; ray++) {
		// Skips a ray without a hit when rays on both sides of it have one, so that the outline does not dip to the launcher.
		if (envelope.far[ray] === 0 && ray > live[0] && ray < live.at(-1)!) continue;
		const point = pointOn(ray, envelope.far[ray]);
		if (point[1] > ceiling) {
			const last = points.at(-1) ?? [0, 0];
			const share = (ceiling - last[1]) / (point[1] - last[1]);
			points.push([last[0] + (point[0] - last[0]) * share, ceiling], [0, ceiling]);
			return points;
		}
		points.push(point);
	}
	return points;
}

/** Ground distance to the outermost edge of an envelope at one altitude; 0 above its top. */
export function reachAt(envelope: Envelope, altitude: number): number {
	const points = outline(envelope, TOP);
	let farthest = 0;
	for (let i = 1; i < points.length; i++) {
		const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
		if (Math.min(y0, y1) > altitude || altitude > Math.max(y0, y1)) continue;
		farthest = Math.max(farthest, y0 === y1 ? Math.max(x0, x1) : x0 + ((x1 - x0) * (altitude - y0)) / (y1 - y0));
	}
	return farthest;
}
