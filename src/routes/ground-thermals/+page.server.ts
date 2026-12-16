import units from '#lib/generated/ground.json';
import type { OpticsUnit } from '#lib/model/types.ts';

export const load = () => ({ units: units as OpticsUnit[] });
