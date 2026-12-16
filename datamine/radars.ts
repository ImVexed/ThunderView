import type { AirRadar, GroundRadar, GroundRadarSet, RadarBeam, ScanPattern } from '../src/lib/model/types.ts';
import { block, isBlock, list, num, pair, readFolder, type Block } from './source.ts';
import { refOf, type SourceUnit } from './units.ts';

let sensors: Map<string, Block> | null = null;
function sensorsOf(unit: SourceUnit): [string, Block][] {
	sensors ??= readFolder('sensors');
	return list(block(unit.file.sensors).sensor).flatMap((entry) => {
		const id = String(block(entry).blk ?? '')
			.toLowerCase()
			.replace(/^.*\/|\.blk$/g, '');
		// A file named like another plus _ai is a simplified copy for computer-controlled crews.
		const copy = id.endsWith('_ai') && sensors!.has(id.slice(0, -3));
		const file = copy ? undefined : sensors!.get(id);
		return file && file.type === 'radar' ? [[id, file] as [string, Block]] : [];
	});
}

/** Radar cross-section in square metres that most radar files are rated against. Used for the few early radars whose files give none. */
const USUAL_RCS = 3;

/** The same field holds a few square metres for radar beams, and a heat value in the thousands for optical trackers. */
const isRadar = (transceiver: Block) => num(transceiver.rcs, USUAL_RCS) < 100;

/** Names of beams that look for aircraft, rather than at the ground, at sea or down a gun sight. */
const AIR_SEARCH: [RegExp, string][] = [
	[/^hprfvelocity$/i, 'PD velocity'],
	[/^hprf$/i, 'PD high PRF'],
	[/^mprf$/i, 'PD medium PRF'],
	[/^lprf$/i, 'Pulse'],
	[/^pulse$/i, 'Pulse'],
	[/^(mti|atm)$/i, 'Moving targets'],
	[/^(common|search|radar|airsearch)$/i, 'Search']
];

function signalOf(file: Block, transceiver: string, role: 'search' | 'track'): Block {
	const signals = Object.entries(block(file.signals));
	const wanted = [`${transceiver}${role}`, transceiver, role, `${role}radar`].map((name) => name.toLowerCase());
	for (const name of wanted) {
		const match = signals.find(([key]) => key.toLowerCase() === name);
		if (match) return block(match[1]);
	}
	return {};
}

function beamOf(file: Block, key: string, role: 'search' | 'track', label: string): RadarBeam | null {
	const transceiver = block(block(file.transivers)[key]);
	const range = num(transceiver.range);
	if (range <= 100) return null;
	const signal = signalOf(file, key, role);
	const distance = block(signal.distance);
	const doppler = block(signal.dopplerSpeed);
	const gate = distance.presents ? num(distance.maxValue, Infinity) : Infinity;
	return {
		label,
		range,
		rcs: num(transceiver.rcs, USUAL_RCS),
		cap: Math.min(num(transceiver.rangeMax, range), gate),
		closingOnly: Boolean(doppler.presents) && num(doppler.minValue) > 0 && signal.mainBeamDopplerSpeed === true,
		lookDown: Boolean(doppler.presents) && signal.groundClutter === false
	};
}

const reachOf = (beam: RadarBeam) => Math.min(beam.cap, beam.range);
const longest = (beams: RadarBeam[]) => beams.reduce<RadarBeam | null>((best, beam) => (!best || reachOf(beam) > reachOf(best) ? beam : best), null);

export function readAirRadars(units: SourceUnit[]): { radars: AirRadar[]; byUnit: Map<string, string> } {
	const radars = new Map<string, AirRadar>();
	const byUnit = new Map<string, string>();
	for (const unit of units) {
		if (unit.domain !== 'air') continue;
		for (const [id, file] of sensorsOf(unit)) {
			if (!radars.has(id)) {
				const radar = describeAirRadar(id, file);
				if (!radar) continue;
				radars.set(id, radar);
			}
			if (byUnit.has(unit.id)) continue;
			byUnit.set(unit.id, id);
			radars.get(id)!.carriers.push(refOf(unit));
		}
	}
	return { radars: [...radars.values()].filter((radar) => radar.carriers.length > 0), byUnit };
}

function describeAirRadar(id: string, file: Block): AirRadar | null {
	const transceivers = Object.entries(block(file.transivers)).filter((entry): entry is [string, Block] => isBlock(entry[1]));
	const search = transceivers.flatMap(([key, transceiver]) => {
		const kind = AIR_SEARCH.find(([pattern]) => pattern.test(key));
		const beam = kind && isRadar(transceiver) ? beamOf(file, key, 'search', kind[1]) : null;
		return beam ? [beam] : [];
	});
	if (!search.length) return null;
	const lock = longest(
		transceivers.flatMap(([key, transceiver]) => {
			const tracks = /^track$/i.test(key) || AIR_SEARCH.some(([pattern]) => pattern.test(key));
			const beam = tracks && isRadar(transceiver) ? beamOf(file, key, 'track', 'Lock') : null;
			return beam ? [beam] : [];
		})
	);
	const patterns = Object.entries(block(file.scanPatterns)).map(([key, value]): [string, Block] => [key.toLowerCase(), block(value)]);
	const wide = patterns.filter(([key]) => !key.startsWith('irst'));
	const widest = (limits: 'azimuthLimits' | 'elevationLimits'): [number, number] =>
		wide.flatMap(([, pattern]) => [pair(pattern[limits])].filter((limit) => limit !== null)).sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0] ?? [0, 0];
	const irst = transceivers.filter(([key]) => /^irst/i.test(key)).map(([, transceiver]) => num(transceiver.range));
	return {
		id,
		name: String(file.name ?? id),
		azimuth: widest('azimuthLimits'),
		elevation: widest('elevationLimits'),
		search: search.sort((a, b) => reachOf(b) - reachOf(a)),
		lock,
		trackWhileScan: patterns.some(([key, pattern]) => key.includes('tws') || pattern.tws === true),
		irst: Math.max(0, ...irst),
		helmet: patterns.some(([key]) => key.includes('hmd')),
		carriers: []
	};
}

const PATTERN_LABEL: [RegExp, string][] = [
	[/narrow/i, 'Narrow'],
	[/medium/i, 'Medium'],
	[/wide/i, 'Wide'],
	[/vertical/i, 'Vertical'],
	[/(\d+)/, 'Sector']
];

function patternOf(key: string, pattern: Block): ScanPattern | null {
	const limits = pair(pattern.elevationLimits);
	const azimuth = pair(pattern.azimuthLimits);
	const period = num(pattern.period);
	if (!limits || !azimuth || period <= 0) return null;
	const bars = num(pattern.barsCount, 1);
	const stack = num(pattern.barHeight) * bars;
	const circle = pattern.type === 'cylinder';
	// A pyramid scan covers its zone in rows from bottom to top, or in columns side by side.
	const halfElevation = circle || pattern.rowMajor === true ? stack / 2 : num(pattern.width);
	const halfAzimuth = circle ? 180 : Math.min(180, pattern.rowMajor === true ? num(pattern.width) : stack / 2);
	const centre = Math.min(limits[1], Math.max(limits[0], num(pattern.centerElevation)));
	const around = halfAzimuth >= 180;
	return {
		label: around && /^search(360)?$/i.test(key) ? 'Full circle' : (PATTERN_LABEL.find(([name]) => name.test(key))?.[1] ?? 'Search'),
		halfAzimuth,
		elevation: [centre - halfElevation, centre + halfElevation],
		refresh: period,
		// A cylinder scan turns once for each bar, so one turn takes a share of the period.
		sweep: circle ? period / bars : period
	};
}

/** The radar a ground vehicle searches the sky with, or null when it has none. */
function groundRadarOf(unit: SourceUnit): GroundRadar | null {
	if (unit.domain !== 'ground' || unit.cls !== 'spaa') return null;
	const fitted = sensorsOf(unit);
	for (const [id, file] of fitted) {
		const transceivers = block(file.transivers);
		const key = ['search', 'common'].find((name) => isBlock(transceivers[name]));
		const beam = key ? beamOf(file, key, 'search', 'Search') : null;
		if (!key || !beam) continue;
		const patterns = Object.entries(block(file.scanPatterns)).flatMap(([name, pattern]) => {
			const scan = /^search/i.test(name) ? patternOf(name, block(pattern)) : null;
			return scan ? [{ scan, steer: pair(block(pattern).elevationLimits)! }] : [];
		});
		if (!patterns.length) continue;
		// Widest view first: the scope starts on the pattern that covers the most sky.
		const cover = ({ halfAzimuth, elevation }: ScanPattern) => halfAzimuth * (elevation[1] - elevation[0]);
		patterns.sort((a, b) => cover(b.scan) - cover(a.scan));

		const trackers = fitted.flatMap(([, other]) => Object.entries(block(other.transivers)).map(([name, value]) => ({ other, name, value: block(value) })));
		const track = longest(
			trackers.flatMap(({ other, name, value }) => {
				const found = /^(radarTrack|track)$/i.test(name) && isRadar(value) ? beamOf(other, name, 'track', 'Track') : null;
				return found ? [found] : [];
			})
		);
		const optical = trackers.filter(({ name, value }) => /track$/i.test(name) && !isRadar(value)).map(({ value }) => num(value.range));
		const irst = trackers.filter(({ name }) => /^irst/i.test(name)).map(({ value }) => num(value.range));
		return {
			id,
			name: String(file.name ?? id),
			passive: !isRadar(block(transceivers[key])),
			beam,
			patterns: patterns.map(({ scan }) => scan),
			steer: patterns[0].steer,
			track,
			optical: Math.max(0, ...optical, ...irst)
		};
	}
	return null;
}

/** Every ground radar once, with the vehicles that carry it. */
export function readGroundRadars(units: SourceUnit[]): GroundRadarSet[] {
	const sets = new Map<string, GroundRadarSet>();
	for (const unit of units) {
		const radar = groundRadarOf(unit);
		if (!radar) continue;
		const key = JSON.stringify(radar);
		const set = sets.get(key) ?? { ...radar, id: [...sets.values()].some(({ id }) => id === radar.id) ? `${radar.id}-${sets.size}` : radar.id, carriers: [] };
		set.carriers.push(refOf(unit));
		sets.set(key, set);
	}
	return [...sets.values()];
}
