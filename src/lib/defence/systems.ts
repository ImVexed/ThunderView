import type { GroundRadarSet, UnitRef } from '#lib/model/types.ts';

/** A missile with the radar that finds its targets, and the vehicles that field the two together. */
export interface System<Sam> {
	id: string;
	name: string;
	carriers: UnitRef[];
	/** Null for vehicles that have a radar and only guns. */
	sam: Sam | null;
	radar: GroundRadarSet | null;
}

/** Launcher and radar vehicles of one battery share a name and differ in what follows it. */
const battery = ({ name, nation }: UnitRef) => `${nation} ${name.replace(/\s*\((TEL|TELAR|TLAR|TADS)\)/, '')}`;

export function systemsOf<Sam extends { id: string; name: string; carriers: UnitRef[] }>(sams: Sam[], radars: GroundRadarSet[]): System<Sam>[] {
	const radarOf = (unit: UnitRef) => radars.find(({ carriers }) => carriers.some(({ id }) => id === unit.id)) ?? radars.find(({ carriers }) => carriers.some((other) => battery(other) === battery(unit))) ?? null;
	const armed = new Set(sams.flatMap(({ carriers }) => carriers.map(battery)));

	const withMissiles = sams.flatMap((sam) => {
		const groups = Map.groupBy(sam.carriers, radarOf);
		return [...groups].map(([radar, carriers]): System<Sam> => ({ id: `${sam.id}.${radar?.id ?? 'none'}`, name: `${sam.name}, ${carriers[0].name}`, carriers, sam, radar }));
	});
	const withGuns = radars.flatMap((radar): System<Sam>[] => {
		const carriers = radar.carriers.filter((unit) => !armed.has(battery(unit)));
		return carriers.length ? [{ id: `guns.${radar.id}`, name: carriers[0].name, carriers, sam: null, radar }] : [];
	});
	return [...withMissiles, ...withGuns];
}
