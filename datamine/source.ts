/** Reads the datamine checkout. Its files mix upper and lower case, so lookups ignore case. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const DATAMINE = process.env.DATAMINE ?? join(ROOT, 'War-Thunder-Datamine');

export type Json = string | number | boolean | null | Json[] | Block;
export interface Block {
	[key: string]: Json;
}

const GAMEDATA = 'aces.vromfs.bin_u/gamedata';
const CONFIG = 'char.vromfs.bin_u/config';

export function isBlock(value: Json | undefined): value is Block {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function block(value: Json | undefined): Block {
	return isBlock(value) ? value : {};
}
export function num(value: Json | undefined, fallback = 0): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
/** The datamine writes one entry as a value and several as a list. */
export function list(value: Json | undefined): Json[] {
	if (value === undefined || value === null) return [];
	return Array.isArray(value) ? value : [value];
}
export function pair(value: Json | undefined): [number, number] | null {
	return Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number' ? [value[0], value[1]] : null;
}

function parse(path: string): Json {
	return JSON.parse(readFileSync(path, 'utf8')) as Json;
}

/** Every file of a gamedata folder, by lower-cased name without extension. */
export function readFolder(folder: string): Map<string, Block> {
	const path = join(DATAMINE, GAMEDATA, folder);
	const files = readdirSync(path).filter((name) => name.endsWith('.blkx'));
	const entries = files.map((name): [string, Json] => [name.slice(0, -5).toLowerCase(), parse(join(path, name))]);
	return new Map(entries.filter((entry): entry is [string, Block] => isBlock(entry[1])));
}

export function readGamedata(file: string): Block {
	return block(parse(join(DATAMINE, GAMEDATA, file)));
}

/** A config file with its top-level keys lower-cased. */
export function readConfig(name: string): Map<string, Block> {
	const entries = Object.entries(block(parse(join(DATAMINE, CONFIG, `${name}.blkx`))));
	return new Map(entries.map(([key, value]): [string, Block] => [key.toLowerCase(), block(value)]));
}

/** English names from a language file, by lower-cased key. */
export function readNames(name: string): Map<string, string> {
	const text = readFileSync(join(DATAMINE, 'lang.vromfs.bin_u/lang', `${name}.csv`), 'utf8');
	const names = new Map<string, string>();
	for (const [, key, english] of text.matchAll(/^"((?:[^"]|"")*)";"((?:[^"]|"")*)"/gm)) {
		names.set(key.toLowerCase(), english.replaceAll('""', '"').trim());
	}
	return names;
}

export function readVersion(): string {
	return readFileSync(join(DATAMINE, 'version'), 'utf8').trim();
}

/** Names of the files in `folder` that a block refers to, such as `rocketguns/us_aim9l.blk`. */
export function references(value: Json | undefined, folder: string): string[] {
	const text = JSON.stringify(value ?? null).toLowerCase();
	const found = text.matchAll(new RegExp(`${folder}/([a-z0-9_.-]+)\\.blk`, 'g'));
	return [...new Set([...found].map((match) => match[1]))];
}
