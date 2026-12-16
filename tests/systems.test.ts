import { describe, expect, it } from 'vitest';
import { systemsOf } from '../src/lib/defence/systems.ts';
import radars from '../src/lib/generated/groundRadars.json' with { type: 'json' };
import sams from '../src/lib/generated/sams.json' with { type: 'json' };
import type { GroundRadarSet, Sam } from '../src/lib/model/types.ts';

const missiles = sams as unknown as Sam[];
const sets = radars as unknown as GroundRadarSet[];
const systems = systemsOf(missiles, sets);
const pairs = (missile: string) => systems.filter(({ sam }) => sam?.name === missile).map(({ carriers, radar }) => [carriers[0].name, radar?.name]);

describe('air defence systems', () => {
	it('join a missile with the radar on the same vehicle', () => {
		expect(pairs('9M331')).toEqual([['Tor-M1', '9K330 TA']]);
	});
	it('join a launcher with the radar vehicle of its battery', () => {
		expect(pairs('Aster-30').every(([, radar]) => radar === 'Arabel')).toBe(true);
		expect(pairs('AMRAAM-ER').every(([, radar]) => radar === 'AN/MPQ-64')).toBe(true);
	});
	it('list a missile once for each radar it is fielded with', () => {
		expect(pairs('95Ya6').map(([, radar]) => radar).sort()).toEqual(['1RS1', '1RS1-4']);
	});
	it('keep vehicles without a radar, and radars with guns alone', () => {
		expect(pairs('Type 91')).toEqual([['Type 93', undefined]]);
		expect(systems.some(({ sam, carriers }) => !sam && carriers.some(({ name }) => name === 'Gepard'))).toBe(true);
	});
	it('leave out no missile and no radar, and give each system its own id', () => {
		expect(new Set(systems.flatMap(({ sam }) => sam?.id ?? [])).size).toBe(missiles.length);
		expect(new Set(systems.flatMap(({ radar }) => radar?.id ?? [])).size).toBe(sets.length);
		expect(new Set(systems.map(({ id }) => id)).size).toBe(systems.length);
	});
});
