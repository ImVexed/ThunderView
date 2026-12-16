/**
 * The datamine changes shape without notice, and a lookup that stops matching
 * yields an empty page rather than an error. These checks fail the build instead.
 */
import { NATIONS } from '../src/lib/model/types.ts';
import type { AirRadar, Fighter, GroundRadarSet, Missile, OpticsUnit, Sam } from '../src/lib/model/types.ts';

export interface Dataset {
	ground: OpticsUnit[];
	air: OpticsUnit[];
	sams: Sam[];
	groundRadars: GroundRadarSet[];
	airRadars: AirRadar[];
	fighters: Fighter[];
	missiles: Missile[];
	version: string;
}

export function problems(data: Dataset): string[] {
	const found: string[] = [];
	const expect = (ok: boolean, message: string) => {
		if (!ok) found.push(message);
	};
	const atLeast = (name: string, rows: unknown[], floor: number) => expect(rows.length >= floor, `${name}: ${rows.length} rows, expected at least ${floor}`);

	// Floors sit at roughly three quarters of the counts in datamine 2.63.0.9.
	atLeast('ground optics', data.ground, 400);
	atLeast('air optics', data.air, 220);
	atLeast('surface-to-air missiles', data.sams, 36);
	atLeast('ground radars', data.groundRadars, 32);
	atLeast('air radars', data.airRadars, 110);
	atLeast('fighters', data.fighters, 230);
	atLeast('air-to-air missiles', data.missiles, 95);
	expect(/^\d+(\.\d+)+$/.test(data.version), `version reads "${data.version}"`);

	for (const nation of NATIONS) {
		for (const [name, rows] of [['ground optics', data.ground], ['air optics', data.air]] as const) {
			expect(rows.some((unit) => unit.nation === nation), `${name}: nothing for ${nation}`);
		}
	}
	for (const unit of [...data.ground, ...data.air, ...data.groundRadars.flatMap(({ carriers }) => carriers), ...data.fighters]) {
		expect(unit.br >= 1 && unit.br <= 20, `${unit.id}: battle rating ${unit.br}`);
		expect(unit.name.length > 0, `${unit.id}: no name`);
	}
	for (const missile of [...data.missiles, ...data.sams]) {
		expect(missile.flight.mass > 0, `${missile.name}: no mass`);
		expect(missile.flight.stages.some((stage) => stage.force > 0), `${missile.name}: no motor`);
		expect(missile.overload > 0 && missile.overload <= 100, `${missile.name}: pulls ${missile.overload} G`);
		expect(missile.burn > 0 && missile.burn < 60, `${missile.name}: motor burns ${missile.burn} s`);
		expect(missile.tnt > 0, `${missile.name}: no warhead`);
		expect(missile.seeker === 'command' || (missile.view !== null && missile.view.gimbal > 0), `${missile.name}: no seeker figures`);
		expect(missile.seeker !== 'arh' || missile.view!.radar!.activates > 1000, `${missile.name}: active seeker never switches on`);
		expect(missile.maxRange > 500 && missile.maxRange < 400_000, `${missile.name}: range ${missile.maxRange} m`);
	}
	for (const sam of data.sams) {
		for (const [name, { far }] of [['incoming', sam.incoming], ['running', sam.running]] as const) {
			expect(Math.max(...far) > 500, `${sam.name}: hits no ${name} jet`);
		}
		expect(Math.max(...sam.running.far) < Math.max(...sam.incoming.far), `${sam.name}: reaches farther after a running jet than an incoming one`);
	}
	for (const radar of data.groundRadars) {
		const { name } = radar;
		expect(radar.beam.range > 1000 && radar.beam.cap >= 1000, `${name}: search range ${radar.beam.range} m`);
		expect(radar.patterns.every((pattern) => pattern.refresh > 0 && pattern.elevation[1] > pattern.elevation[0]), `${name}: bad scan pattern`);
	}
	const radarIds = new Set(data.airRadars.map((radar) => radar.id));
	const missileIds = new Set(data.missiles.map((missile) => missile.id));
	for (const fighter of data.fighters) {
		expect(!fighter.radar || radarIds.has(fighter.radar), `${fighter.name}: unknown radar ${fighter.radar}`);
		expect(fighter.missiles.every((id) => missileIds.has(id)), `${fighter.name}: unknown missile`);
	}
	return found;
}
