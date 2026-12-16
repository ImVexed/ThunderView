import missiles from '#lib/generated/missiles.json';
import type { Missile } from '#lib/model/types.ts';

export const load = () => ({
	missiles: (missiles as unknown as Missile[]).map((missile) => {
		// Some missiles hang on a hundred jets, so the page gets a count and the range of ratings.
		const ratings = missile.carriers.map(({ br }) => br);
		return { ...missile, zones: [], carriers: [], jets: ratings.length, lowest: Math.min(...ratings), highest: Math.max(...ratings) };
	})
});
