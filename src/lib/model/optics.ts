import type { Optic, SensorKind } from './types.ts';

export const GENERATIONS = ['1', '1+', '2', '2+', '3', '3+'] as const;
export type Generation = (typeof GENERATIONS)[number];

/**
 * Smallest pixel count of each generation, as players number them. Thermal and
 * night-vision devices of one generation differ in resolution.
 */
const FLOORS: Record<SensorKind, [Generation, number][]> = {
	thermal: [
		['3+', 1280 * 1024],
		['3', 1200 * 800],
		['2+', 1024 * 720],
		['2', 800 * 500],
		['1+', 640 * 480],
		['1', 0]
	],
	nv: [
		['3+', 1920 * 1080],
		['3', 1600 * 1200],
		['2+', 1200 * 800],
		['2', 1024 * 768],
		['1', 0]
	]
};

export function generationOf(optic: Pick<Optic, 'kind' | 'width' | 'height'>): Generation {
	const pixels = optic.width * optic.height;
	return FLOORS[optic.kind].find(([, floor]) => pixels >= floor)![0];
}

/** A typical resolution of each generation, for the legend. */
export const TYPICAL: Record<SensorKind, [Generation, string][]> = {
	thermal: [
		['1', '500×300'],
		['2', '800×600'],
		['2+', '1024×768'],
		['3', '1200×800'],
		['3+', '1920×1080']
	],
	nv: [
		['1', '800×600'],
		['2', '1024×768'],
		['2+', '1200×800'],
		['3', '1600×1200'],
		['3+', '1920×1080']
	]
};
