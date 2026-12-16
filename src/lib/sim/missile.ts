/**
 * Missile flight in the vertical plane, from the parameters in the datamine.
 *
 * Written by Raul Akerman (ThunderView PR 39) and ported to TypeScript. The
 * game does not publish its flight model. The drag curve and lift constants are
 * fitted to the launch range tables that ship with the missiles, and
 * `tests/missile.test.ts` measures how far the two are apart.
 */
import type { Curve, FlightModel } from '../model/types.ts';
import { atmosphere } from './atmosphere.ts';

export const G = 9.80665;
const DEG = Math.PI / 180;

/** Values that are fitted or assumed. Everything else comes from the datamine. */
const FITTED = {
	/** Zero-lift drag multiplier over Mach number. */
	drag: [
		[0, 0.247],
		[0.7, 0.247],
		[0.9, 0.281],
		[1, 0.402],
		[1.1, 0.583],
		[1.3, 0.587],
		[1.6, 0.513],
		[2, 0.436],
		[2.5, 0.393],
		[3, 0.373],
		[4, 0.363],
		[5, 0.3]
	] as Curve,
	/** Lift slope per radian for missiles that state none. */
	cyk: 8.5,
	maxAngleOfAttack: 25 * DEG,
	/** Passing this close counts as a hit, in metres. */
	hitRadius: 30,
	/**
	 * A missile that stops closing within this distance has flown past, in
	 * metres. Farther out it may still be gaining speed on a jet that flies away.
	 */
	passingDistance: 1000,
	/** Once its motor is out, a missile slower than this in m/s counts as a miss. */
	stallSpeed: 50,
	/** A ground-launched missile holds its launch direction up to this speed. */
	railSpeed: 100
};

export interface Shot {
	carrierAltitude: number;
	carrierSpeed: number;
	targetAltitude: number;
	/** Positive when the target flies away from the launcher. */
	targetSpeed: number;
	targetDistance: number;
}

export interface Sample {
	t: number;
	x: number;
	y: number;
	speed: number;
	/** Metres left to the target. */
	toTarget: number;
	burning: boolean;
}

export type Outcome = 'hit' | 'miss' | 'ground' | 'stalled' | 'timeout';

export interface Flight {
	outcome: Outcome;
	time: number;
	/** Metres flown along the path. */
	travelled: number;
	endSpeed: number;
	topSpeed: number;
	peakAltitude: number;
	samples: Sample[];
}

export interface FlightOptions {
	/** Integration step in seconds. */
	step?: number;
	/** Seconds between recorded samples; 0 records none. */
	sampleEvery?: number;
	maxTime?: number;
	/** Hold altitude and ignore the target. Used to compare with the range tables. */
	level?: boolean;
}

function at(curve: Curve, x: number): number {
	if (curve.length === 0) return 1;
	if (x <= curve[0][0]) return curve[0][1];
	for (let i = 1; i < curve.length; i++) {
		if (x <= curve[i][0]) {
			const [x0, y0] = curve[i - 1];
			const [x1, y1] = curve[i];
			return x1 > x0 ? y0 + ((x - x0) / (x1 - x0)) * (y1 - y0) : y1;
		}
	}
	return curve[curve.length - 1][1];
}

export function burnTime(m: FlightModel): number {
	return m.fireDelay + m.stages.reduce((sum, stage) => sum + stage.time, 0);
}

function motor(m: FlightModel, t: number, pressure: number): { thrust: number; mass: number } {
	let mass = m.mass;
	let left = t - m.fireDelay;
	let thrust = 0;
	for (const stage of m.stages) {
		if (left <= 0) break;
		if (stage.time > 0 && left < stage.time) {
			mass -= stage.massLost * (left / stage.time);
			thrust = stage.force;
			break;
		}
		mass -= stage.massLost;
		left -= stage.time;
	}
	if (thrust > 0 && m.thrustByPressure.length > 1) thrust *= at(m.thrustByPressure, pressure);
	return { thrust, mass };
}

export function fly(m: FlightModel, shot: Shot, options: FlightOptions = {}): Flight {
	const { step = 0.02, sampleEvery = 0.1, level = false } = options;
	const end = Math.min(m.timeLife, options.maxTime ?? Infinity);
	const surface = m.surface && !level;
	const area = (Math.PI * m.caliber * m.caliber) / 4;
	const cap = m.endSpeed > 0 ? m.endSpeed : Infinity;
	const cyk = m.cyk > 0 ? m.cyk : FITTED.cyk;

	const y0 = surface ? 0 : shot.carrierAltitude;
	const ty = shot.targetAltitude;
	const targetVx = shot.targetSpeed;
	let tx = shot.targetDistance;
	let t = 0;
	let x = 0;
	let y = y0;
	let v = Math.max(1, (surface ? 0 : shot.carrierSpeed) + m.startSpeed);
	let travelled = 0;

	let pitch = m.shootElevation * DEG;
	if (surface) {
		if (!m.staticElevation) pitch += Math.atan2(ty - y0, tx);
		pitch = Math.min(90 * DEG, Math.max(DEG, pitch));
	}

	const turnOver = level ? null : m.orientation;
	const guidanceStart = Math.max(m.fireDelay + m.controlDelay, turnOver ? turnOver.end : 0);
	const burnout = burnTime(m);
	let onRail = surface;
	let lofting = m.loft !== null && !level;
	let wasClosing = false;
	let outcome: Outcome = 'timeout';
	let topSpeed = v;
	let peakAltitude = y;
	let nextSample = 0;
	const samples: Sample[] = [];
	const record = () => {
		samples.push({ t, x, y, speed: v, toTarget: Math.hypot(tx - x, ty - y), burning: t >= m.fireDelay && t < burnout });
	};

	while (t < end) {
		if (sampleEvery > 0 && t >= nextSample - 1e-9) {
			record();
			nextSample += sampleEvery;
		}
		const air = atmosphere(y);
		const mach = v / air.sound;
		const q = 0.5 * air.density * v * v;
		const { thrust, mass } = motor(m, t, air.pressure);
		const vx = v * Math.cos(pitch);
		const vy = v * Math.sin(pitch);
		const hold = G * Math.cos(pitch);

		const rx = tx - x;
		const ry = ty - y;
		const range = Math.hypot(rx, ry);
		const rvx = targetVx - vx;
		const rvy = -vy;
		const closing = range > 1e-6 ? -(rx * rvx + ry * rvy) / range : 0;
		const sightElevation = Math.atan2(ry, rx) / DEG;

		// Either an acceleration across the flight path, or a turn rate applied to it.
		let across = 0;
		let turn: number | null = null;
		if (onRail && v >= FITTED.railSpeed) onRail = false;

		if (level) {
			across = hold;
		} else if (turnOver && t >= turnOver.start && t < turnOver.end) {
			const add = turnOver.elevationAddByRange.length ? at(turnOver.elevationAddByRange, range) : turnOver.elevationAdd;
			turn = turnOver.rate * (Math.min(90, sightElevation + add) * DEG - pitch);
		} else if (onRail) {
			turn = 0;
		} else if (t >= guidanceStart && m.command) {
			// The launcher steers the missile onto its own line of sight to the target.
			const length = Math.hypot(tx, ty - y0) || 1;
			const ux = tx / length;
			const uy = (ty - y0) / length;
			const along = x * ux + (y - y0) * uy;
			const off = (y - y0) * ux - x * uy;
			const lineRate = -((ty - y0) * targetVx) / (length * length);
			const crossSpeed = vy * ux - vx * uy - lineRate * along;
			const limit = m.command.crossVelRatioMax * v;
			const wanted = Math.max(-limit, Math.min(limit, -m.command.crossDistToVel * off));
			across = at(m.gainByTime, t) * m.command.velToAccel * (wanted - crossSpeed) + hold;
		} else if (t >= guidanceStart) {
			const sightRate = range > 1 ? (rx * rvy - ry * rvx) / (range * range) : 0;
			if (lofting && m.loft) {
				if (sightElevation <= m.loft.targetElevation || Math.abs(sightRate) / DEG > m.loft.omegaMax || closing <= 0) {
					lofting = false;
				} else {
					const above = m.loft.elevationByRange.length ? at(m.loft.elevationByRange, range) : m.loft.elevation;
					across = m.loft.angleToAccel * (sightElevation + above - pitch / DEG) + hold;
				}
			}
			if (!lofting) {
				let gain = m.navGain * at(m.gainByTime, t);
				if (closing > 1) gain *= at(m.gainByTimeToHit, range / closing);
				across = gain * closing * sightRate + hold;
			}
		}

		const liftPerRadian = q * area * Math.max(0.1, m.wingAreaMult * cyk * at(m.cyMach, mach));
		const limit = Math.min(m.maxG * G, (liftPerRadian * FITTED.maxAngleOfAttack) / mass);
		across = Math.max(-limit, Math.min(limit, across));

		const angleOfAttack = liftPerRadian > 1e-9 ? (mass * Math.abs(across)) / liftPerRadian : 0;
		const drag = q * area * m.cxk * at(FITTED.drag, mach) + mass * Math.abs(across) * angleOfAttack;
		const dv = (thrust - drag) / mass - G * Math.sin(pitch);
		const dPitch = turn ?? (across - hold) / Math.max(v, 1);

		if (!level) {
			const opening = rx * rvx + ry * rvy;
			if (opening < 0) {
				const closest = -opening / (rvx * rvx + rvy * rvy);
				if (closest <= step && Math.hypot(rx + rvx * closest, ry + rvy * closest) <= FITTED.hitRadius) {
					outcome = 'hit';
					x += vx * closest;
					y += vy * closest;
					tx += targetVx * closest;
					travelled += v * closest;
					t += closest;
					break;
				}
			} else if (wasClosing && range < FITTED.passingDistance) {
				outcome = 'miss';
				break;
			}
			wasClosing = opening < 0;
		}

		v = Math.max(1, Math.min(cap, v + dv * step));
		pitch += dPitch * step;
		x += vx * step;
		y += vy * step;
		tx += targetVx * step;
		travelled += Math.hypot(vx, vy) * step;
		t += step;
		topSpeed = Math.max(topSpeed, v);
		peakAltitude = Math.max(peakAltitude, y);

		if (y <= 0 && vy < 0) {
			outcome = 'ground';
			break;
		}
		if (v < FITTED.stallSpeed && t > burnout) {
			outcome = 'stalled';
			break;
		}
	}
	if (sampleEvery > 0) record();
	return { outcome, time: t, travelled, endSpeed: v, topSpeed, peakAltitude, samples };
}
