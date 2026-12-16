import missiles from '#lib/generated/missiles.json';
import { simulatedRange } from '#lib/duel/duel.ts';
import type { Missile } from '#lib/model/types.ts';
import { atmosphere } from '#lib/sim/atmosphere.ts';

/** Altitudes that the launch tables in the game files cover, in metres. */
const ALTITUDES = [1000, 5000, 10_000, 15_000];

export const load = () => ({
	altitudes: ALTITUDES,
	missiles: (missiles as unknown as Missile[]).map((missile) => {
		const tables = missile.zones.filter(({ fighterMach }) => fighterMach === 0.9);
		const ranges = ALTITUDES.map((altitude) => {
			const zone = tables.find((candidate) => candidate.altitude === altitude);
			if (zone) return { head: zone.head, tail: zone.tail, evading: zone.dogfightTail };
			const speed = 0.9 * atmosphere(altitude).sound;
			return { head: simulatedRange(missile.flight, altitude, speed, speed), tail: simulatedRange(missile.flight, altitude, speed, -speed), evading: 0 };
		});
		const { zones, ...rest } = missile;
		return { ...rest, ranges, simulated: zones.length === 0 };
	})
});
