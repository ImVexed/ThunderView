import fighters from '#lib/generated/fighters.json';
import missiles from '#lib/generated/missiles.json';
import radars from '#lib/generated/airRadars.json';
import type { AirRadar, Fighter, Missile } from '#lib/model/types.ts';

/** Only radar missiles take part in the head-on pass; who carries them is not shown. */
const guided = (missiles as unknown as Missile[]).filter(({ seeker }) => seeker === 'arh' || seeker === 'sarh').map((missile) => ({ ...missile, carriers: [] }));
/** Radars picked when the page opens. */
const FEATURED = ['f_15c_msip2', 'su_27sm', 'f_16c_block_50'];

export const load = () => ({
	fighters: fighters as Fighter[],
	radars: radars as unknown as AirRadar[],
	missiles: guided,
	featured: FEATURED.flatMap((id) => (fighters as Fighter[]).find((fighter) => fighter.id === id)?.radar ?? [])
});
