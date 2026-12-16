/**
 * How good each value is among its neighbours: the share of the others that are
 * worse. The best of a spread-out column gets 1, and a value that most rows
 * have gets little, since it sets nothing apart.
 */
export function standing(values: (number | null)[], better: 'high' | 'low'): (number | null)[] {
	const known = values.filter((value) => value !== null).sort((a, b) => a - b);
	if (known.length < 2) return values.map(() => null);
	const worse = new Map(
		known.map((value) => [value, better === 'high' ? known.indexOf(value) : known.length - 1 - known.lastIndexOf(value)])
	);
	return values.map((value) => (value === null ? null : worse.get(value)! / (known.length - 1)));
}
