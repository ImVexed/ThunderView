import { describe, expect, it } from 'vitest';
import { problems, type Dataset } from '../datamine/checks.ts';
import { readOptics } from '../datamine/optics.ts';
import type { Block } from '../datamine/source.ts';
import type { SourceUnit } from '../datamine/units.ts';
import ground from '../src/lib/generated/ground.json' with { type: 'json' };
import air from '../src/lib/generated/air.json' with { type: 'json' };
import sams from '../src/lib/generated/sams.json' with { type: 'json' };
import groundRadars from '../src/lib/generated/groundRadars.json' with { type: 'json' };
import airRadars from '../src/lib/generated/airRadars.json' with { type: 'json' };
import fighters from '../src/lib/generated/fighters.json' with { type: 'json' };
import missiles from '../src/lib/generated/missiles.json' with { type: 'json' };
import meta from '../src/lib/generated/meta.json' with { type: 'json' };
import { generationOf } from '../src/lib/model/optics.ts';

const unit = (file: Block, domain: 'ground' | 'air' = 'ground'): SourceUnit => ({ id: 'x', name: 'X', nation: 'usa', cls: 'medium', br: 10, domain, file, modifications: new Set() });
const modification = (nightVision: Block): Block => ({ thermal_sight: { effects: { nightVision } } });

describe('sights of a vehicle', () => {
	it('include the ones fitted from the start', () => {
		const found = readOptics(unit({ nightVision: { driverIr: { resolution: [800, 600] } } }))!;
		expect(found.optics).toEqual({ driver: { kind: 'nv', width: 800, height: 600, stock: true } });
	});
	it('are replaced by a researched one at the same station', () => {
		const file = { nightVision: { gunnerIr: { resolution: [800, 600] } }, modifications: modification({ gunnerThermal: { resolution: [1200, 800] } }) };
		expect(readOptics(unit(file))!.optics.gunner).toEqual({ kind: 'thermal', width: 1200, height: 800, stock: false });
	});
	it('take the sharpest of several pods', () => {
		const file = { nightVision: { sightTPodThermal: [{ resolution: [500, 300] }, { resolution: [1024, 768] }] } };
		expect(readOptics(unit(file, 'air'))!.optics.pod).toMatchObject({ width: 1024, height: 768 });
	});
	it('skip a thermal overlay that names no resolution', () => {
		const file = { nightVision: { pilotThermal: { passthrough: true }, pilotIr: { resolution: [1920, 1080] } } };
		expect(readOptics(unit(file, 'air'))!.optics.pilot?.kind).toBe('nv');
	});
	it('always get a generation', () => {
		expect(generationOf({ kind: 'thermal', width: 320, height: 240 })).toBe('1');
		expect(generationOf({ kind: 'thermal', width: 1280, height: 1024 })).toBe('3+');
	});
});

describe('the build checks', () => {
	const data = { ground, air, sams, groundRadars, airRadars, fighters, missiles, version: meta.version } as unknown as Dataset;

	it('pass on the current data', () => {
		expect(problems(data)).toEqual([]);
	});
	it.each(['ground', 'air', 'sams', 'groundRadars', 'airRadars', 'fighters', 'missiles'] as const)('stop the build when %s comes out empty', (section) => {
		expect(problems({ ...data, [section]: [] })).not.toEqual([]);
	});
	it('stop the build when the game version is missing', () => {
		expect(problems({ ...data, version: '' })).not.toEqual([]);
	});
});
