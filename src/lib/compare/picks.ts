/** How many rows can be compared at once. There is one checked colour for each. */
export const SLOTS = 5;

/**
 * Picked rows by colour slot, with '' for a free slot. A row keeps its slot,
 * and so its colour, when others are dropped.
 */
export function toggle(picks: string[], id: string): string[] {
	const slots = Array.from({ length: SLOTS }, (_, i) => picks[i] ?? '');
	const held = slots.indexOf(id);
	const free = slots.indexOf('');
	slots[held >= 0 ? held : free >= 0 ? free : SLOTS - 1] = held >= 0 ? '' : id;
	while (slots.at(-1) === '') slots.pop();
	return slots;
}

export const colourOf = (picks: string[], id: string): string | null => {
	const slot = picks.indexOf(id);
	return slot < 0 ? null : `var(--s${slot + 1})`;
};

/** The picked rows that exist, in slot order, with their colours. */
export function pickedRows<Row extends { id: string }>(rows: Row[], picks: string[]): { row: Row; colour: string }[] {
	return picks.flatMap((id, slot) => {
		const row = id && rows.find((candidate) => candidate.id === id);
		return row ? [{ row, colour: `var(--s${slot + 1})` }] : [];
	});
}
