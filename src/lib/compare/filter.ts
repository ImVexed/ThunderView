import type { UnitRef } from '#lib/model/types.ts';
import { within } from '#lib/ui/BrRange.svelte';

/** The carriers that pass the nation and battle rating filters. */
export const fielded = <Unit extends Pick<UnitRef, 'nation' | 'br'>>(carriers: Unit[], hidden: string[], from: number, to: number): Unit[] =>
	carriers.filter(({ nation, br }) => !hidden.includes(nation) && within(br, from, to));

/** Whether any of the texts contains every word searched for. */
export function matches(search: string, ...texts: string[]): boolean {
	const all = texts.join(' ').toLowerCase();
	return search.toLowerCase().split(/\s+/).every((word) => all.includes(word));
}
