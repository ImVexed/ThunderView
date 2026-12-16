import { systemsOf } from '#lib/defence/systems.ts';
import radars from '#lib/generated/groundRadars.json';
import sams from '#lib/generated/sams.json';
import type { GroundRadarSet, Sam } from '#lib/model/types.ts';
import { shoot } from '#lib/sim/reach.ts';

export const load = () => ({
	systems: systemsOf(
		(sams as unknown as Sam[]).map((sam) => {
			// Fastest on the way to a distant jet, which gives the motor time to burn out.
			const distance = sam.maxRange * 0.7;
			return { ...sam, zones: [], topSpeed: Math.round(shoot(sam.flight, sam.maxRange, { distance, altitude: Math.min(4000, distance * 0.3) }, 0).topSpeed) };
		}),
		radars as unknown as GroundRadarSet[]
	)
});
