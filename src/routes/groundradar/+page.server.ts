import units from '#lib/generated/groundRadars.json';
import type { GroundRadarUnit } from '#lib/model/types.ts';

export const load = () => ({ units: units as unknown as GroundRadarUnit[] });
