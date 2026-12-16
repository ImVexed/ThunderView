import fighters from '#lib/generated/fighters.json';
import missiles from '#lib/generated/missiles.json';
import radars from '#lib/generated/airRadars.json';
import { simulatedRange } from '#lib/duel/duel.ts';
import type { AirRadar, Fighter, Missile } from '#lib/model/types.ts';
import { JET_MACH } from '#lib/sim/reach.ts';
import { atmosphere } from '#lib/sim/atmosphere.ts';

/** Only radar missiles take part in the head-on pass; who carries them is not shown. */
const guided = (missiles as unknown as Missile[]).filter(({ seeker }) => seeker === 'arh' || seeker === 'sarh').map((missile) => ({ ...missile, carriers: [] }));
/** Radars picked when the page opens. */
const FEATURED = ['f_15c_msip2', 'su_27sm', 'f_16c_block_50'];
const ALTITUDE = 6000;

export const load = () => {
	const speed = JET_MACH * atmosphere(ALTITUDE).sound;
	const ranges = guided.map(({ id, name, flight }) => ({ id, name, range: simulatedRange(flight, ALTITUDE, speed, speed) })).sort((a, b) => b.range - a.range);
	const longest = (radar: string) => {
		const carried = new Set((fighters as Fighter[]).filter((fighter) => fighter.radar === radar).flatMap(({ missiles }) => missiles));
		return ranges.find(({ id }) => carried.has(id)) ?? null;
	};
	return {
		fighters: fighters as Fighter[],
		radars: (radars as unknown as AirRadar[]).map((radar) => ({ ...radar, missile: longest(radar.id) })),
		missiles: guided,
		featured: FEATURED.flatMap((id) => (fighters as Fighter[]).find((fighter) => fighter.id === id)?.radar ?? [])
	};
};
