/** Reduces a datamine rocket block to what the flight simulation reads. */
import type { Curve, FlightModel, LaunchZone, MotorStage } from '../src/lib/model/types.ts';
import { block, isBlock, num, pair, type Block, type Json } from './source.ts';

const ascending = (a: [number, number], b: [number, number]) => a[0] - b[0];

/** Curves written as numbered keys: name0, name1, ... each holding [x, y]. */
function numbered(source: Json | undefined, prefix: string): Curve {
	return Object.entries(block(source))
		.filter(([key]) => key.startsWith(prefix) && /^\d+$/.test(key.slice(prefix.length)))
		.flatMap(([, value]) => {
			const point = pair(value);
			return point ? [point] : [];
		})
		.sort(ascending);
}

/** Curves written as one flat list: [x0, y0, x1, y1, ...]. */
function flat(source: Json | undefined): Curve {
	const values = Array.isArray(source) ? source : [];
	const curve: Curve = [];
	for (let i = 0; i + 1 < values.length; i += 2) {
		const point = pair([values[i], values[i + 1]]);
		if (point) curve.push(point);
	}
	return curve.sort(ascending);
}

function numberedBlocks(source: Block, prefix: string): Block[] {
	return Object.keys(source)
		.filter((key) => key.startsWith(prefix) && /^\d+$/.test(key.slice(prefix.length)))
		.sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)))
		.map((key) => block(source[key]));
}

function readStages(rocket: Block): MotorStage[] {
	const stages: MotorStage[] = [];
	let mass = num(rocket.mass);
	for (const propulsion of numberedBlocks(rocket, 'propulsion')) {
		const delay = num(propulsion.fireDelay);
		if (delay > 0) stages.push({ time: delay, force: 0, massLost: 0 });
		for (const impulse of numberedBlocks(propulsion, 'impulse')) {
			// The mass burnt is given directly, or as the mass left afterwards.
			const given = num(impulse.massLost, typeof impulse.massEnd === 'number' ? mass - impulse.massEnd : 0);
			const massLost = Math.max(0, Math.min(given, mass));
			const time = Math.max(0, num(impulse.time));
			if (time > 0 || massLost > 0) stages.push({ time, force: time > 0 ? num(impulse.force) : 0, massLost });
			mass -= massLost;
		}
	}
	if (stages.length) return stages;

	const afterFirst = num(rocket.massEnd, mass);
	if (num(rocket.timeFire) > 0) {
		stages.push({ time: num(rocket.timeFire), force: num(rocket.force), massLost: Math.max(0, mass - afterFirst) });
	}
	if (num(rocket.timeFire1) > 0) {
		const afterSecond = num(rocket.massEnd1, afterFirst);
		stages.push({ time: num(rocket.timeFire1), force: num(rocket.force1), massLost: Math.max(0, afterFirst - afterSecond) });
	}
	return stages;
}

export function readFlight(rocket: Block, surface: boolean): FlightModel {
	const guidance = block(rocket.guidance);
	const homing = guidance.selfHomingAutopilot ?? guidance.guidanceAutopilot;
	const line = !isBlock(homing) && isBlock(guidance.lineOfSightAutopilot) ? guidance.lineOfSightAutopilot : null;
	const autopilot = isBlock(homing) ? homing : (line ?? {});
	const limits = line && isBlock(line.accelControl) ? line.accelControl : autopilot;
	const turnOver = isBlock(guidance.orientationAutopilot) ? guidance.orientationAutopilot : null;
	const endSpeed = Array.isArray(rocket.endSpeed) ? rocket.endSpeed[0] : rocket.endSpeed;
	return {
		mass: num(rocket.mass),
		caliber: num(rocket.caliber, 0.127),
		cxk: num(rocket.CxK, 1),
		wingAreaMult: num(rocket.wingAreaMult, 1),
		cyk: num(rocket.CyK),
		cyMach: numbered(rocket.CyMachMult, 'CyMachMult'),
		stages: readStages(rocket),
		thrustByPressure: flat(rocket.extPressureToThrustMult),
		fireDelay: num(rocket.fireDelay),
		startSpeed: num(rocket.startSpeed),
		endSpeed: num(endSpeed),
		timeLife: num(rocket.timeLife, 60),
		shootElevation: num(rocket.chartShootElevation),
		staticElevation: Boolean(rocket.chartStaticElevation),
		surface,
		command: line
			? {
					crossDistToVel: num(line.crossDistToReqCrossVelMult, 3),
					crossVelRatioMax: num(line.reqCrossVelRationMax, 0.75),
					velToAccel: num(line.velDiffToReqAccelMult, 8)
				}
			: null,
		orientation: turnOver
			? {
					start: num(turnOver.timeOut),
					end: num(turnOver.timeOut) + num(turnOver.controlTime),
					elevationAdd: num(turnOver.elevationAdd),
					elevationAddByRange: flat(turnOver.rangeToElevationAdd),
					rate: num(turnOver.angleToAngularRate, 5)
				}
			: null,
		maxG: num(limits.reqAccelMax, num(rocket.loadFactorMax, 20)),
		navGain: num(autopilot.propNavMult, 4),
		controlDelay: num(autopilot.timeOut),
		gainByTime: numbered(autopilot, 'timeToGain'),
		gainByTimeToHit: numbered(autopilot, 'timeToHitToGain'),
		loft: autopilot.loftEnabled
			? {
					elevation: num(autopilot.loftElevation),
					elevationByRange: flat(autopilot.rangeToLoftElevation),
					targetElevation: num(autopilot.loftTargetElevation),
					angleToAccel: num(autopilot.loftAngleToAccelMult),
					// Stands for no limit, because JSON cannot hold Infinity. No missile turns its sight line this fast.
					omegaMax: num(autopilot.loftTargetOmegaMax, 1e6)
				}
			: null
	};
}

/**
 * The game's own launch ranges. Each list holds four values: a launcher at the
 * first and then the second Mach number, each against a target flying away and
 * then towards it. Only tables laid out that way are read.
 */
export function readZones(rocket: Block): LaunchZone[] {
	return numberedBlocks(block(rocket.guidance), 'table').flatMap((table) => {
		const fighter = pair(table.fighterMach);
		const target = pair(table.targetMach);
		const four = (value: Json | undefined) => (Array.isArray(value) && value.length === 4 ? value.map((entry) => Math.round(num(entry))) : null);
		const max = four(table.rangeMax);
		if (!fighter || !target || target[0] !== 0.9 || table.targetMach2Mult !== -1 || !max) return [];
		const evading = four(table.rangeMaxDogfight) ?? [0, 0, 0, 0];
		return fighter.map((fighterMach, i): LaunchZone => ({
			altitude: num(table.altitude),
			fighterMach,
			tail: max[i * 2],
			head: max[i * 2 + 1],
			dogfightTail: evading[i * 2],
			dogfightHead: evading[i * 2 + 1]
		}));
	});
}
