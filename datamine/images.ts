import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { DATAMINE, ROOT } from './source.ts';

const TARGET = join(ROOT, 'static/units');
const SOURCES = ['tex.vromfs.bin_u/tanks', 'tex.vromfs.bin_u/aircrafts'];

/** Converts the game's vehicle renders to small WebP files. Returns the units that have none. */
export async function writeImages(ids: Iterable<string>): Promise<string[]> {
	mkdirSync(TARGET, { recursive: true });
	const renders = new Map(
		SOURCES.flatMap((folder) =>
			readdirSync(join(DATAMINE, folder))
				.filter((file) => file.endsWith('.png'))
				.map((file): [string, string] => [file.slice(0, -4).toLowerCase(), join(DATAMINE, folder, file)])
		)
	);
	const wanted = new Set(ids);
	for (const file of readdirSync(TARGET)) if (!wanted.has(file.slice(0, -5))) rmSync(join(TARGET, file));
	const missing: string[] = [];
	await Promise.all(
		[...wanted].map(async (id) => {
			const source = renders.get(id);
			const target = join(TARGET, `${id}.webp`);
			if (!source) missing.push(id);
			else if (!existsSync(target)) await sharp(source).resize({ width: 400 }).webp({ quality: 78 }).toFile(target);
		})
	);
	return missing;
}
