/** Turns the datamine checkout into the JSON and pictures the site is built from. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Meta, OpticsUnit } from '../src/lib/model/types.ts';
import { problems, type Dataset } from './checks.ts';
import { readFighters } from './fighters.ts';
import { writeImages } from './images.ts';
import { readAirMissiles, readSams } from './missiles.ts';
import { readOptics } from './optics.ts';
import { readAirRadars, readGroundRadar } from './radars.ts';
import { DATAMINE, ROOT, readVersion } from './source.ts';
import { readUnits } from './units.ts';

const units = readUnits();
const optics = (domain: 'ground' | 'air') =>
	units.filter((unit) => unit.domain === domain).flatMap((unit): OpticsUnit[] => {
		const found = readOptics(unit);
		return found ? [found] : [];
	});
const { radars: airRadars, byUnit } = readAirRadars(units);
const missiles = readAirMissiles(units);
const data: Dataset = {
	ground: optics('ground'),
	air: optics('air'),
	sams: readSams(units),
	groundRadars: units.flatMap((unit) => readGroundRadar(unit) ?? []),
	airRadars,
	fighters: readFighters(units, missiles, byUnit),
	missiles,
	version: readVersion()
};

const found = problems(data);
if (found.length) {
	console.error(`The datamine gave ${found.length} implausible results:\n${found.slice(0, 40).map((line) => `  ${line}`).join('\n')}`);
	process.exit(1);
}

const datamineDate = execFileSync('git', ['-C', DATAMINE, 'log', '-1', '--format=%cI'], { encoding: 'utf8' }).trim();
const meta: Meta = { version: data.version, datamineDate };
const output = join(ROOT, 'src/lib/generated');
mkdirSync(output, { recursive: true });
const { version: _version, ...tables } = data;
for (const [name, rows] of Object.entries({ ...tables, meta })) writeFileSync(join(output, `${name}.json`), JSON.stringify(rows));

const pictured = [data.ground, data.air, data.groundRadars, data.fighters, ...data.sams.map((sam) => sam.carriers)].flat().map((unit) => unit.id);
const missing = await writeImages(pictured);

console.log(`Datamine ${data.version}`);
for (const [name, rows] of Object.entries(tables)) console.log(`  ${name.padEnd(14)}${rows.length}`);
console.log(`  pictures      ${new Set(pictured).size - missing.length}, ${missing.length} units without one`);
