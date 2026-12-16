import { bestRange, detectionRange } from '#lib/model/radar.ts';
import type { GroundRadar } from '#lib/model/types.ts';

export type Sight = 'seen' | 'far' | 'above' | 'below';

export interface Look {
	sight: Sight;
	/** Distance at which this radar first sees a target of this size, in metres. */
	range: number;
}

/** Whether a ground radar picks up a jet at this spot. */
export function look(radar: GroundRadar, jet: { distance: number; altitude: number; rcs: number }, pattern = 0): Look {
	// Infrared searchers look for heat, so the size on radar does not matter.
	const range = radar.passive ? bestRange([{ ...radar.beam, rcs: 1 }], 1, true) : detectionRange(radar.beam, jet.rcs);
	const slant = Math.hypot(jet.distance, jet.altitude);
	const elevation = (Math.atan2(jet.altitude, jet.distance) * 180) / Math.PI;
	const [lowest, highest] = radar.patterns[pattern].elevation;
	if (slant > range) return { sight: 'far', range };
	if (elevation > highest) return { sight: 'above', range };
	if (elevation < lowest) return { sight: 'below', range };
	return { sight: 'seen', range };
}

/** Radar cross-sections to fly with. The game files give none for aircraft, so these are typical figures. */
export const TARGET_SIZES = [
	{ value: 0.02, label: 'Stealth', hint: 'An F-35 from the front, about 0.02 m²' },
	{ value: 1, label: 'Small jet', hint: 'About 1 m²' },
	{ value: 5, label: 'Fighter', hint: 'About 5 m²' },
	{ value: 25, label: 'Bomber', hint: 'About 25 m²' }
];
