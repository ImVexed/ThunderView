import units from '#lib/generated/air.json';
import type { OpticsUnit } from '#lib/model/types.ts';

export const load = () => ({ units: units as OpticsUnit[] });
