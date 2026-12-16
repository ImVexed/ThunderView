import type { Fighter, Missile } from '../src/lib/model/types.ts';
import { num } from './source.ts';
import { unitOf, type SourceUnit } from './units.ts';

/** Aircraft with an air-to-air missile or a radar, for the head-on comparison. */
export function readFighters(units: SourceUnit[], missiles: Missile[], radarOf: Map<string, string>): Fighter[] {
	const carried = new Map<string, string[]>();
	for (const missile of missiles) {
		for (const carrier of missile.carriers) carried.set(carrier.id, [...(carried.get(carrier.id) ?? []), missile.id]);
	}
	return units
		.filter((unit) => unit.domain === 'air' && radarOf.has(unit.id))
		.map((unit) => ({
			...unitOf(unit),
			radar: radarOf.get(unit.id) ?? null,
			missiles: carried.get(unit.id) ?? [],
			stealth: num(unit.file.radarCrossSectionAspectMultFront, 1)
		}));
}
