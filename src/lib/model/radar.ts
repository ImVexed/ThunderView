import type { RadarBeam } from './types.ts';

/**
 * Distance at which a beam sees a target of a given radar cross-section.
 * Received power falls with the fourth power of distance, so range grows with
 * the fourth root of the target's size, up to the beam's cap.
 */
export function detectionRange(beam: Pick<RadarBeam, 'range' | 'rcs' | 'cap'>, rcs: number): number {
	return Math.min(beam.cap, beam.range * Math.pow(rcs / beam.rcs, 0.25));
}

/** Farthest detection over several beams, for a target that is or is not closing. */
export function bestRange(beams: RadarBeam[], rcs: number, closing: boolean): number {
	return beams.reduce((best, beam) => (beam.closingOnly && !closing ? best : Math.max(best, detectionRange(beam, rcs))), 0);
}
