import { detectionRange } from '#lib/model/radar.ts';
import type { AirRadar, Fighter, FlightModel, Missile } from '#lib/model/types.ts';
import { AIR_BATTLE_START } from '#lib/scene/standoff.ts';
import { atmosphere } from '#lib/sim/atmosphere.ts';
import { fly, type Sample } from '#lib/sim/missile.ts';

/** Radar cross-section of every jet in square metres, before it is multiplied by the stealth figure in the game files. */
export const JET_RCS = 5;

/** Farthest head-on launch that still hits in the simulation, in metres. */
export function simulatedRange(model: FlightModel, altitude: number, speed: number, targetSpeed: number): number {
	const hits = (distance: number) =>
		fly(model, { carrierAltitude: altitude, carrierSpeed: speed, targetAltitude: altitude, targetSpeed: -targetSpeed, targetDistance: distance }, { step: 0.05, sampleEvery: 0 }).outcome === 'hit';
	let near = 0;
	let far = 4000;
	while (far < 400_000 && hits(far)) {
		near = far;
		far *= 1.5;
	}
	while (far - near > 100) {
		const middle = (near + far) / 2;
		if (hits(middle)) near = middle;
		else far = middle;
	}
	return near;
}

const corrections = new Map<string, [altitude: number, factor: number][]>();

/** How far the game's own launch tables fall short of the simulation, by altitude. */
function correctionsOf(missile: Missile): [number, number][] {
	let known = corrections.get(missile.id);
	if (!known) {
		known = missile.zones
			.filter(({ fighterMach }) => fighterMach === 0.9)
			.map(({ altitude, head }): [number, number] => {
				const speed = 0.9 * atmosphere(altitude).sound;
				return [altitude, Math.min(1, head / simulatedRange(missile.flight, altitude, speed, speed))];
			})
			.sort(([a], [b]) => a - b);
		corrections.set(missile.id, known);
	}
	return known;
}

/**
 * Farthest head-on launch that hits, in metres. The game's tables cover a few
 * altitudes at one speed, so they correct the simulation, which covers the rest.
 */
export function launchRange(missile: Missile, altitude: number, speed: number, targetSpeed: number): number {
	const simulated = simulatedRange(missile.flight, altitude, speed, targetSpeed);
	const known = correctionsOf(missile);
	if (!known.length) return simulated;
	const above = known.findIndex(([height]) => height >= altitude);
	if (above === 0) return simulated * known[0][1];
	if (above < 0) return simulated * known.at(-1)![1];
	const [[low, a], [high, b]] = [known[above - 1], known[above]];
	return simulated * (a + ((b - a) * (altitude - low)) / (high - low));
}

export interface Contender {
	fighter: Fighter;
	radar: AirRadar;
	missile: Missile | null;
	/** Mach number. */
	mach: number;
}

/** `active` is when the missile's own radar takes over and the launcher can turn away. */
export type Moment = 'sees' | 'locks' | 'shoots' | 'active' | 'hits';
export interface Happening {
	moment: Moment;
	/** Seconds after the start. */
	time: number;
	/** Metres between the jets. */
	distance: number;
}

export interface Side {
	speed: number;
	/** Distances at which this side could see, lock and shoot the other. They can exceed the distance at the start. */
	sees: number;
	locks: number;
	shoots: number;
	happenings: Happening[];
	/** The missile at every tenth of a second after launch. Its `x` is 0 where it was fired. */
	shot: Sample[];
}

export interface Duel {
	/** Metres between the jets at the start. */
	start: number;
	/** Seconds until they pass each other. */
	length: number;
	closing: number;
	sides: [Side, Side];
}

function rangesOf(me: Contender, other: Contender, altitude: number, sound: number) {
	const rcs = JET_RCS * other.fighter.stealth;
	const sees = Math.max(...me.radar.search.map((beam) => detectionRange(beam, rcs)));
	const locks = me.radar.lock ? Math.min(sees, detectionRange(me.radar.lock, rcs)) : 0;
	// A radar missile cannot be fired without a lock.
	const shoots = me.missile ? Math.min(locks, launchRange(me.missile, altitude, me.mach * sound, other.mach * sound)) : 0;
	return { speed: me.mach * sound, sees, locks, shoots };
}

/** Plays out two jets flying straight at each other at one altitude. */
export function playDuel(contenders: [Contender, Contender], altitude: number): Duel {
	const { sound } = atmosphere(altitude);
	const ranges = [rangesOf(contenders[0], contenders[1], altitude, sound), rangesOf(contenders[1], contenders[0], altitude, sound)];
	const closing = ranges[0].speed + ranges[1].speed;
	const start = Math.min(AIR_BATTLE_START, Math.max(20_000, ...ranges.map(({ sees }) => sees)) * 1.06);
	const sides = ranges.map((range, i): Side => {
		const happenings: Happening[] = [];
		const add = (moment: Moment, reach: number) => {
			const distance = Math.min(reach, start);
			if (distance > 0) happenings.push({ moment, distance, time: (start - distance) / closing });
		};
		add('sees', range.sees);
		add('locks', range.locks);
		add('shoots', range.shoots);
		let shot: Sample[] = [];
		const { missile } = contenders[i];
		if (missile && range.shoots > 0) {
			const launch = happenings.at(-1)!;
			const flight = fly(
				missile.flight,
				{ carrierAltitude: altitude, carrierSpeed: range.speed, targetAltitude: altitude, targetSpeed: -ranges[1 - i].speed, targetDistance: launch.distance },
				{ step: 0.05, sampleEvery: 0.1 }
			);
			shot = flight.samples;
			const activates = missile.view?.radar?.activates ?? 0;
			const active = activates ? shot.find(({ toTarget }) => toTarget <= activates) : undefined;
			if (active) happenings.push({ moment: 'active', time: launch.time + active.t, distance: Math.max(0, launch.distance - closing * active.t) });
			if (flight.outcome === 'hit') {
				happenings.push({ moment: 'hits', time: launch.time + flight.time, distance: Math.max(0, launch.distance - closing * flight.time) });
			}
		}
		return { ...range, happenings, shot };
	}) as [Side, Side];
	return { start, length: start / closing, closing, sides };
}

const when = (side: Side, moment: Moment) => side.happenings.find((happening) => happening.moment === moment);

/** The outcome in one sentence. */
export function verdict(duel: Duel, names: [string, string]): string {
	const [a, b] = duel.sides;
	const shots = [when(a, 'shoots'), when(b, 'shoots')];
	if (shots[0] && shots[1]) {
		const first = shots[0].time <= shots[1].time ? 0 : 1;
		const lead = Math.abs(shots[0].time - shots[1].time);
		const hit = when(duel.sides[first], 'hits');
		if (hit && hit.time < shots[1 - first]!.time) return `${names[first]} hits before ${names[1 - first]} can shoot`;
		const reply = when(duel.sides[1 - first], 'hits');
		if (lead >= 0.5 && hit && reply && reply.time < hit.time - 0.05) return `${names[first]} shoots first, but ${names[1 - first]} hits first`;
		if (lead < 0.5) return 'Both shoot at the same moment';
		return `${names[first]} shoots first, by ${lead.toFixed(lead < 10 ? 1 : 0)} seconds`;
	}
	if (shots[0] || shots[1]) return `Only ${names[shots[0] ? 0 : 1]} gets a radar shot`;
	const [seesA, seesB] = [Math.min(a.sees, duel.start), Math.min(b.sees, duel.start)];
	if (seesA === duel.start && seesB === duel.start) return 'Both see each other from the start';
	if (Math.abs(seesA - seesB) < 500) return 'Both see each other at the same moment';
	const first = seesA > seesB ? 0 : 1;
	return `${names[first]} sees first, by ${Math.round(Math.abs(seesA - seesB) / 1000)} km`;
}
