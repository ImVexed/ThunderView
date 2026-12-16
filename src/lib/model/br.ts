/** Battle rating of an economic rank: ranks count in thirds from 1.0. */
export function brOfRank(rank: number): number {
	return Math.round((rank / 3 + 1) * 10) / 10;
}
export function formatBr(br: number): string {
	return br.toFixed(1);
}
