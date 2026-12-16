/**
 * The bodies shown in the 3D view, in kilometres. The launcher or the jet sits
 * at the origin with x ahead, y up and z to the right. A dome is the same all
 * the way round. A fan and a cone look ahead from a jet's nose.
 */
export type Point = [x: number, y: number];
export type Point3 = [x: number, y: number, z: number];

export interface Look {
	colour: string;
	/** Opacity of the skin, and of the slice through the target. */
	skin: number;
	face: number;
	dashed?: boolean;
}
export type Solid = Look & ({ kind: 'dome'; profile: Point[] } | { kind: 'fan'; azimuth: [number, number]; elevation: [number, number]; range: number } | { kind: 'cone'; half: number; range: number });

const DEG = Math.PI / 180;
const TURNS = 96;

/** Skin of a body, as neighbouring strips of points with equal lengths. */
export function skinOf(solid: Solid): Point3[][] {
	if (solid.kind === 'dome') {
		return Array.from({ length: TURNS + 1 }, (_, i) => {
			const angle = (2 * Math.PI * i) / TURNS;
			return solid.profile.map(([x, y]): Point3 => [x * Math.cos(angle), y, x * Math.sin(angle)]);
		});
	}
	if (solid.kind === 'cone') {
		return Array.from({ length: TURNS + 1 }, (_, i) => {
			const roll = (2 * Math.PI * i) / TURNS;
			const arc = Array.from({ length: 25 }, (_, j) => ahead((solid.half * (24 - j)) / 24, 0, solid.range));
			return [[0, 0, 0] as Point3, ...arc.map(([x, , z]): Point3 => [x, z * Math.sin(roll), z * Math.cos(roll)])];
		});
	}
	const { azimuth, elevation, range } = solid;
	const [low, high] = [Math.max(-90, elevation[0]), Math.min(90, elevation[1])];
	return turnsOf(azimuth).map((turn) => [[0, 0, 0], ...Array.from({ length: 25 }, (_, i) => ahead(turn, low + ((high - low) * i) / 24, range)), [0, 0, 0]]);
}

const turnsOf = ([from, to]: [number, number]) => Array.from({ length: TURNS / 2 + 1 }, (_, i) => from + ((to - from) * i) / (TURNS / 2));
const ahead = (turn: number, pitch: number, range: number): Point3 => [range * Math.cos(pitch * DEG) * Math.cos(turn * DEG), range * Math.sin(pitch * DEG), range * Math.cos(pitch * DEG) * Math.sin(turn * DEG)];

/**
 * The slice through a body that the target is read against: upright through a
 * dome, along x on both sides, and level with the jet through a fan or cone.
 */
export function sliceOf(solid: Solid): { faces: Point3[][]; edges: Point3[][] } {
	if (solid.kind !== 'dome') {
		const azimuth: [number, number] = solid.kind === 'fan' ? solid.azimuth : [-solid.half, solid.half];
		const face: Point3[] = [[0, 0, 0], ...turnsOf(azimuth).map((turn) => ahead(turn, 0, solid.range))];
		return { faces: [face], edges: [[...face, face[0]]] };
	}
	const half = (side: 1 | -1) => solid.profile.map(([x, y]): Point3 => [side * x, y, 0]);
	const closed = (side: 1 | -1): Point3[] => (solid.profile[0][0] === 0 ? half(side) : [[0, 0, 0], ...half(side)]);
	return { faces: [closed(1), closed(-1)], edges: [half(1), half(-1)] };
}

/** Upright slice through what a turning radar covers, cut at a ceiling. Starts and ends at the radar. */
export function beamProfile(elevation: [number, number], range: number, ceiling: number): Point[] {
	const low = Math.max(0, elevation[0]);
	const high = Math.min(90, elevation[1]);
	// The edge meets the ceiling at this elevation, which needs a point of its own for a sharp corner.
	const corner = range > ceiling ? Math.asin(ceiling / range) / DEG : 90;
	const angles = Array.from({ length: 49 }, (_, i) => low + ((high - low) * i) / 48);
	if (corner > low && corner < high) angles.push(corner);
	const arc = angles
		.sort((a, b) => a - b)
		.map((angle): Point => {
			const slant = Math.min(range, ceiling / Math.max(1e-9, Math.sin(angle * DEG)));
			return [Math.max(0, slant * Math.cos(angle * DEG)), slant * Math.sin(angle * DEG)];
		});
	return [[0, 0], ...arc, [0, 0]];
}

/** A round step for grid lines, so that about `count` of them fit. */
export function gridStep(extent: number, count = 5): number {
	const rough = extent / count;
	const power = 10 ** Math.floor(Math.log10(rough));
	return power * ([1, 2, 5, 10].find((step) => step * power >= rough) ?? 10);
}
