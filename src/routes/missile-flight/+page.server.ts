import fighters from '#lib/generated/fighters.json';
import missiles from '#lib/generated/missiles.json';
import { simulatedRange } from '#lib/duel/duel.ts';
import type { Fighter, Missile } from '#lib/model/types.ts';
import { atmosphere } from '#lib/sim/atmosphere.ts';

/** Altitudes that the launch tables in the game files cover, in metres. */
const ALTITUDES = [1000, 5000, 10_000, 15_000];
const MACH = 0.9;

export const load = () => {
	const radarJets = (fighters as Fighter[]).filter(({ radar }) => radar).sort((a, b) => a.br - b.br);
	return {
		altitudes: ALTITUDES,
		missiles: (missiles as unknown as Missile[]).map((missile) => {
			const tables = missile.zones.filter(({ fighterMach }) => fighterMach === MACH);
			const ranges = ALTITUDES.map((altitude) => {
				const zone = tables.find((candidate) => candidate.altitude === altitude);
				if (zone) return { head: zone.head, tail: zone.tail, evadingHead: zone.dogfightHead, evadingTail: zone.dogfightTail };
				const speed = MACH * atmosphere(altitude).sound;
				return { head: simulatedRange(missile.flight, altitude, speed, speed), tail: simulatedRange(missile.flight, altitude, speed, -speed), evadingHead: 0, evadingTail: 0 };
			});
			const { zones, ...rest } = missile;
			// The jet that flies this missile when it is taken to the air radar page.
			const jet = missile.seeker === 'ir' ? undefined : radarJets.find((fighter) => fighter.missiles.includes(missile.id))?.id;
			return { ...rest, ranges, simulated: zones.length === 0, jet };
		})
	};
};
