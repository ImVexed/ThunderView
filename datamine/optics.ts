import { AIR_STATIONS, GROUND_STATIONS, type Optic, type OpticsUnit, type Station } from '../src/lib/model/types.ts';
import { block, isBlock, list, pair, type Block, type Json } from './source.ts';
import { unitOf, type SourceUnit } from './units.ts';

/** What the game calls each station, without the trailing Thermal or Ir. */
const GAME_NAME: Record<'ground' | 'air', Partial<Record<Station, string>>> = {
	ground: { gunner: 'gunner', commander: 'commanderView', driver: 'driver' },
	air: { gunner: 'gunner', sight: 'sight', pilot: 'pilot', pod: 'sightTPod' }
};

/** Resolutions in an entry: one device, a bare resolution, or a list of pods to choose from. */
function sizesOf(entry: Json | undefined): [number, number][] {
	const bare = pair(entry);
	if (bare) return [bare];
	return list(entry).flatMap((device) => {
		const size = isBlock(device) ? pair(device.resolution) : null;
		return size ? [size] : [];
	});
}

/** The thermal device with the highest resolution at a station, or the best night-vision device when it has no thermal. */
function sharpest(devices: Block, name: string, stock: boolean): Optic | null {
	for (const [suffix, kind] of [['Thermal', 'thermal'], ['Ir', 'nv']] as const) {
		const [size] = sizesOf(devices[name + suffix]).sort((a, b) => b[0] * b[1] - a[0] * a[1]);
		if (size) return { kind, width: size[0], height: size[1], stock };
	}
	return null;
}

export function readOptics(unit: SourceUnit): OpticsUnit | null {
	const fitted = block(unit.file.nightVision);
	const researched = Object.values(block(unit.file.modifications))
		.map((modification) => block(block(block(modification).effects).nightVision))
		.filter((devices) => Object.keys(devices).length > 0);
	const stations = unit.domain === 'ground' ? GROUND_STATIONS : AIR_STATIONS;
	const optics: OpticsUnit['optics'] = {};
	for (const station of stations) {
		const name = GAME_NAME[unit.domain][station]!;
		// A modification replaces the device the vehicle came with.
		const upgrades = researched.flatMap((devices) => sharpest(devices, name, false) ?? []);
		const upgrade = upgrades.find((optic) => optic.kind === 'thermal') ?? upgrades[0];
		const optic = upgrade ?? sharpest(fitted, name, true);
		if (optic) optics[station] = optic;
	}
	return Object.keys(optics).length ? { ...unitOf(unit), optics } : null;
}
