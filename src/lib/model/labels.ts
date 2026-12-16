import type { Nation, Seeker, Station, UnitClass } from './types.ts';

export const NATION_LABEL: Record<Nation, string> = {
	usa: 'USA',
	germany: 'Germany',
	ussr: 'USSR',
	britain: 'Britain',
	japan: 'Japan',
	china: 'China',
	italy: 'Italy',
	france: 'France',
	sweden: 'Sweden',
	israel: 'Israel'
};

export const CLASS_LABEL: Record<UnitClass, string> = {
	light: 'Light tank',
	medium: 'Medium tank',
	heavy: 'Heavy tank',
	td: 'Tank destroyer',
	spaa: 'Anti-air',
	plane: 'Plane',
	heli: 'Helicopter'
};

export const STATION_LABEL: Record<Station, string> = {
	gunner: 'Gunner',
	commander: 'Commander',
	driver: 'Driver',
	sight: 'Sight',
	pilot: 'Pilot',
	pod: 'Pod'
};

export const SEEKER_LABEL: Record<Seeker, string> = {
	ir: 'Heat-seeking',
	sarh: 'Semi-active radar',
	arh: 'Active radar',
	command: 'Steered by the launcher',
	antirad: 'Anti-radiation'
};
export const SEEKER_SHORT: Record<Seeker, string> = { ir: 'IR', sarh: 'SARH', arh: 'ARH', command: 'SACLOS', antirad: 'ARM' };

export const km = (metres: number, digits = metres < 9950 ? 1 : 0) => (metres / 1000).toFixed(digits);
