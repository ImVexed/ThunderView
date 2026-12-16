import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { FLAG_CODE } from '../src/lib/model/flags.ts';
import { NATIONS, type UnitRef } from '../src/lib/model/types.ts';
import air from '../src/lib/generated/air.json' with { type: 'json' };
import fighters from '../src/lib/generated/fighters.json' with { type: 'json' };
import ground from '../src/lib/generated/ground.json' with { type: 'json' };
import groundRadars from '../src/lib/generated/groundRadars.json' with { type: 'json' };

it('has a flag for every country in the data', () => {
	const units = [ground, air, fighters, groundRadars].flat() as UnitRef[];
	const countries = new Set<string>([...NATIONS, ...units.flatMap(({ operator }) => operator ?? [])]);
	expect([...countries].filter((country) => !existsSync(`static/flags/${FLAG_CODE[country]}.svg`))).toEqual([]);
});
