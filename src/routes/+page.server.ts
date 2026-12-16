import fighters from '#lib/generated/fighters.json';
import groundRadars from '#lib/generated/groundRadars.json';
import missiles from '#lib/generated/missiles.json';
import radars from '#lib/generated/airRadars.json';
import sams from '#lib/generated/sams.json';
import type { AirRadar, Fighter, GroundRadarUnit, Missile, Sam } from '#lib/model/types.ts';

const SCOPES = ['ussr_pantsyr_s1', 'us_adats_bradley', 'ussr_zsu_23_4m4', 'germ_flakpz_1a2_gepard', 'ussr_9a33bm3', 'cn_pgz_04a', 'uk_tracked_rapier', 'uk_falcon'];

/** Finds each wanted row, and fails the build when the game files no longer have one. */
function pick<T extends { id: string }>(rows: unknown, ids: string[]): T[] {
	const known = new Map((rows as T[]).map((row) => [row.id, row]));
	return ids.map((id) => {
		const row = known.get(id);
		if (!row) throw new Error(`The front page shows "${id}", which is not in the data any more`);
		return row;
	});
}

export const load = () => {
	const pair = pick<Fighter>(fighters, ['f_15c_msip2', 'su_27sm']);
	return {
		sam: pick<Sam>(sams, ['vt1'])[0],
		scopes: pick<GroundRadarUnit>(groundRadars, SCOPES),
		fighters: pair,
		radars: pick<AirRadar>(radars, pair.map(({ radar }) => radar!)).map((radar) => ({ ...radar, carriers: [] })),
		arms: pick<Missile>(missiles, ['aim-120a', 'r-77']).map((missile) => ({ ...missile, carriers: [] })),
		racers: pick<Missile>(missiles, ['aim-9x-2', 'r-73', 'aim-9l', 'matra-r550-magic-2', 'r-60m', 'aim-9b']).map((missile) => ({ ...missile, carriers: [], zones: [] }))
	};
};
