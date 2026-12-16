import type { FlightModel, Reach } from '../model/types.ts';
import { fly } from './missile.ts';

/** Slower than this, a missile cannot run down a jet, so the point counts as out of reach. */
export const USEFUL_SPEED = 300;
/** Altitude up to which reach is worked out, in metres. */
export const CEILING = 18000;
/** Lowest a target flies, in metres. */
const FLOOR = 30;
const RAYS = 26;
const STEPS = 20;

/** Elevation of each ray in radians. They crowd towards the horizon, where long-range missiles do their work. */
export const ELEVATIONS = Array.from({ length: RAYS }, (_, i) => (Math.PI / 2) * (i / (RAYS - 1)) ** 2);

/** Point on a ray, as ground distance and altitude. */
export const pointOn = (ray: number, slant: number): [number, number] => [slant * Math.cos(ELEVATIONS[ray]), slant * Math.sin(ELEVATIONS[ray])];

function timeTo(model: FlightModel, ray: number, slant: number): number | null {
	const [x, y] = pointOn(ray, slant);
	const flight = fly(
		model,
		{ carrierAltitude: 0, carrierSpeed: 0, targetAltitude: Math.max(y, FLOOR), targetSpeed: 0, targetDistance: Math.max(x, 1) },
		{ step: 0.04, sampleEvery: 0 }
	);
	return flight.outcome === 'hit' && (flight.endSpeed >= USEFUL_SPEED || flight.time < 3) ? flight.time : null;
}

/** Moves `good` towards `bad` until they are within ten metres. */
function edge(hits: (slant: number) => boolean, good: number, bad: number): number {
	while (Math.abs(bad - good) > 10) {
		const middle = (good + bad) / 2;
		if (hits(middle)) good = middle;
		else bad = middle;
	}
	return good;
}

/** Flies the missile along rays from the launcher and notes where it arrives and when. */
export function reachOf(model: FlightModel, maxRange: number): Reach {
	const reach: Reach = { near: [], far: [], times: [] };
	for (let ray = 0; ray < RAYS; ray++) {
		const limit = Math.min(maxRange, CEILING / Math.sin(ELEVATIONS[ray]) || Infinity);
		const hits = (slant: number) => timeTo(model, ray, slant) !== null;
		const scan = Array.from({ length: 40 }, (_, i) => (limit * (i + 1)) / 40);
		const last = scan.findLastIndex(hits);
		if (last < 0) {
			reach.near.push(0);
			reach.far.push(0);
			reach.times.push([]);
			continue;
		}
		const first = scan.findIndex(hits);
		const far = last === scan.length - 1 ? limit : edge(hits, scan[last], scan[last + 1]);
		const near = edge(hits, scan[first], first === 0 ? 0 : scan[first - 1]);
		let previous = 0;
		const times = Array.from({ length: STEPS + 1 }, (_, i) => {
			// A rare gap between hits takes the time before it.
			previous = Math.max(previous, timeTo(model, ray, near + ((far - near) * i) / STEPS) ?? previous);
			return Math.round(previous * 100) / 100;
		});
		reach.near.push(Math.round(near));
		reach.far.push(Math.round(far));
		reach.times.push(times);
	}
	return reach;
}

function timeOnRay(reach: Reach, ray: number, share: number): number {
	const at = Math.min(1, Math.max(0, share)) * STEPS;
	const step = Math.min(STEPS - 1, Math.floor(at));
	const times = reach.times[ray];
	return times[step] + (times[step + 1] - times[step]) * (at - step);
}

/** Seconds from launch to impact at a point, or null when the missile cannot get there. */
export function timeToReach(reach: Reach, x: number, y: number): number | null {
	const slant = Math.hypot(x, y);
	const elevation = Math.atan2(y, x);
	const ray = Math.min(RAYS - 2, ELEVATIONS.findLastIndex((angle) => angle <= elevation));
	const blend = (elevation - ELEVATIONS[ray]) / (ELEVATIONS[ray + 1] - ELEVATIONS[ray]);
	const mix = (values: number[]) => values[ray] + (values[ray + 1] - values[ray]) * blend;
	const near = mix(reach.near);
	const far = mix(reach.far);
	if (slant > far || slant < near || !reach.times[ray].length || !reach.times[ray + 1].length) return null;
	const share = (slant - near) / (far - near);
	return timeOnRay(reach, ray, share) + (timeOnRay(reach, ray + 1, share) - timeOnRay(reach, ray, share)) * blend;
}

/** Distance covered along a ray after so many seconds. */
export function slantAfter(reach: Reach, ray: number, seconds: number): number {
	const times = reach.times[ray];
	if (!times.length || seconds <= times[0]) return Math.min(reach.near[ray], reach.near[ray] * (seconds / (times[0] || 1)));
	const step = times.findIndex((time) => time > seconds);
	if (step < 0) return reach.far[ray];
	const share = (step - 1 + (seconds - times[step - 1]) / (times[step] - times[step - 1])) / STEPS;
	return reach.near[ray] + (reach.far[ray] - reach.near[ray]) * share;
}

export const longestTime = (reach: Reach) => Math.max(...reach.times.map((times) => times.at(-1) ?? 0));
