import radars from '#lib/generated/groundRadars.json';
import type { GroundRadarSet } from '#lib/model/types.ts';

export const load = () => ({ radars: radars as unknown as GroundRadarSet[] });
