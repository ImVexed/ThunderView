import { bestRange, detectionRange } from '#lib/model/radar.ts';
import type { AirRadar, GroundRadar, SeekerView } from '#lib/model/types.ts';

export type Sight = 'seen' | 'far' | 'above' | 'below' | 'aside';

export interface Look {
	sight: Sight;
	/** Distance at which this radar first sees a target of this size, in metres. */
	range: number;
}

export const SIGHT_LABEL: Record<Sight, string> = { seen: 'Seen', far: 'Too far', above: 'Above beam', below: 'Below beam', aside: 'Outside view' };

/** Whether a ground radar picks up a jet at this spot. */
export function look(radar: GroundRadar, jet: { distance: number; altitude: number; rcs: number }): Look {
	// Infrared searchers look for heat, so the size on radar does not matter.
	const range = radar.passive ? bestRange([{ ...radar.beam, rcs: 1 }], 1, true) : detectionRange(radar.beam, jet.rcs);
	const slant = Math.hypot(jet.distance, jet.altitude);
	const elevation = (Math.atan2(jet.altitude, jet.distance) * 180) / Math.PI;
	const [lowest, highest] = radar.patterns[0].elevation;
	if (slant > range) return { sight: 'far', range };
	if (elevation > highest) return { sight: 'above', range };
	if (elevation < lowest) return { sight: 'below', range };
	return { sight: 'seen', range };
}

/** A target as seen from a jet flying along x, in metres. */
export interface Ahead {
	ahead: number;
	above: number;
	aside: number;
	rcs: number;
	closing: boolean;
}
const DEG = 180 / Math.PI;

/** Whether a missile's seeker can lock a target before launch. */
export function lockAhead(view: SeekerView, target: Ahead): Look {
	const range = view.heat ? (target.closing ? view.heat.allAspect : Math.max(view.heat.rear, view.heat.allAspect)) : view.radar ? detectionRange(view.radar, target.rcs) : 0;
	const off = Math.atan2(Math.hypot(target.above, target.aside), target.ahead) * DEG;
	if (Math.hypot(target.ahead, target.above, target.aside) > range) return { sight: 'far', range };
	return { sight: off <= view.lockAngle ? 'seen' : 'aside', range };
}

/** Whether a nose radar picks up a jet. */
export function lookAhead(radar: AirRadar, target: Ahead): Look {
	const range = bestRange(radar.search, target.rcs, target.closing);
	const bearing = Math.atan2(target.aside, target.ahead) * DEG;
	const pitch = Math.atan2(target.above, Math.hypot(target.ahead, target.aside)) * DEG;
	if (Math.hypot(target.ahead, target.above, target.aside) > range) return { sight: 'far', range };
	if (bearing < radar.azimuth[0] || bearing > radar.azimuth[1]) return { sight: 'aside', range };
	if (pitch > radar.elevation[1]) return { sight: 'above', range };
	return { sight: pitch < radar.elevation[0] ? 'below' : 'seen', range };
}

/** Radar cross-sections to fly with. The game files give none for aircraft, so these are typical figures. */
export const TARGET_SIZES = [
	{ value: 0.02, label: '0.02 m²', hint: 'An F-35 from the front' },
	{ value: 1, label: '1 m²', hint: 'A small jet' },
	{ value: 5, label: '5 m²', hint: 'A fighter' },
	{ value: 25, label: '25 m²', hint: 'A bomber' }
];
