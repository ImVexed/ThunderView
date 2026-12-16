/** Clones the parts of the War Thunder datamine the site reads, or updates them. */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { DATAMINE } from './source.ts';

const REPOSITORY = 'https://github.com/gszabi99/War-Thunder-Datamine';
const FOLDERS = [
	'aces.vromfs.bin_u/gamedata',
	'char.vromfs.bin_u/config',
	'lang.vromfs.bin_u/lang',
	'tex.vromfs.bin_u/tanks',
	'tex.vromfs.bin_u/aircrafts',
	'atlases.vromfs.bin_u/units'
];

const git = (...args: string[]) => execFileSync('git', args, { stdio: 'inherit' });

if (!existsSync(DATAMINE)) git('clone', '--depth=1', '--filter=blob:none', '--sparse', REPOSITORY, DATAMINE);
else git('-C', DATAMINE, 'pull', '--depth=1', '--rebase');
git('-C', DATAMINE, 'sparse-checkout', 'set', ...FOLDERS);
