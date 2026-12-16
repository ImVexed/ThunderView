import { bestRange, detectionRange } from '#lib/model/radar.ts';
import type { AirRadar, GroundRadar } from '#lib/model/types.ts';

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

/** Whether a nose radar picks up a jet at its own level, this far ahead and to the side. */
export function lookAhead(radar: AirRadar, target: { ahead: number; aside: number; rcs: number; closing: boolean }): Look {
	const range = bestRange(radar.search, target.rcs, target.closing);
	const bearing = (Math.atan2(target.aside, target.ahead) * 180) / Math.PI;
	if (Math.hypot(target.ahead, target.aside) > range) return { sight: 'far', range };
	return { sight: bearing >= radar.azimuth[0] && bearing <= radar.azimuth[1] ? 'seen' : 'aside', range };
}

/** Radar cross-sections to fly with. The game files give none for aircraft, so these are typical figures. */
export const TARGET_SIZES = [
	{ value: 0.02, label: '0.02 m²', hint: 'An F-35 from the front' },
	{ value: 1, label: '1 m²', hint: 'A small jet' },
	{ value: 5, label: '5 m²', hint: 'A fighter' },
	{ value: 25, label: '25 m²', hint: 'A bomber' }
];
