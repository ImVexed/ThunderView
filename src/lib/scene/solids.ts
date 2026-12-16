/**
 * Bodies cut open so that their inside can be read: a dome or a ring sliced
 * down the middle, or a fan of sky with its top half taken off. Kilometres.
 * x runs to the right and y up; the cut face of a dome lies in the plane z = 0,
 * and that of a fan in the plane y = 0.
 */
export type Point = [x: number, y: number];
export type Point3 = [x: number, y: number, z: number];

export interface Solid {
	colour: string;
	/** Opacity of the cut face and of the skin behind it. */
	face: number;
	skin: number;
	/** The cut face, as closed outlines, and the part of its edge that is drawn. */
	faces: Point3[][];
	edges: Point3[][];
	/** Skin of the body, as strips of points with equal lengths. */
	strips: Point3[][];
	dashed?: boolean;
}

const TURNS = 48;
const DEG = Math.PI / 180;

/** Revolves a profile around the upright axis through the half circle away from the viewer. */
export function revolve(profile: Point[], look: Pick<Solid, 'colour' | 'face' | 'skin' | 'dashed'>): Solid {
	const strips = Array.from({ length: TURNS + 1 }, (_, i) => {
		const angle = (Math.PI * i) / TURNS;
		return profile.map(([x, y]): Point3 => [x * Math.cos(angle), y, -x * Math.sin(angle)]);
	});
	const half = (side: 1 | -1) => profile.map(([x, y]): Point3 => [side * x, y, 0]);
	const closed = (side: 1 | -1): Point3[] => (profile[0][0] === 0 ? half(side) : [[0, 0, 0], ...half(side)]);
	return { ...look, strips, faces: [closed(1), closed(-1)], edges: [half(1), half(-1)] };
}

/** Upright slice through what a turning radar covers, cut at a ceiling. Starts and ends at the radar. */
export function beamProfile(elevation: [number, number], range: number, ceiling: number): Point[] {
	const low = Math.max(0, elevation[0]);
	const high = Math.min(180 - 1e-6, elevation[1]);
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

/** What a nose radar covers, with everything above the level of the jet taken off. x is ahead. */
export function fan(azimuth: [number, number], elevation: [number, number], range: number, look: Pick<Solid, 'colour' | 'face' | 'skin' | 'dashed'>): Solid {
	const point = (turn: number, pitch: number): Point3 => [range * Math.cos(pitch * DEG) * Math.cos(turn * DEG), range * Math.sin(pitch * DEG), range * Math.cos(pitch * DEG) * Math.sin(turn * DEG)];
	const lowest = Math.max(-90, Math.min(0, elevation[0]));
	const turns = Array.from({ length: TURNS + 1 }, (_, i) => azimuth[0] + ((azimuth[1] - azimuth[0]) * i) / TURNS);
	const strips = turns.map((turn) => [...Array.from({ length: 13 }, (_, i) => point(turn, (lowest * i) / 12)), [0, 0, 0] as Point3]);
	const face: Point3[] = [[0, 0, 0], ...turns.map((turn) => point(turn, 0))];
	return { ...look, strips, faces: [face], edges: [[...face, face[0]]] };
}

/** A round step for grid lines, so that about `count` of them fit. */
export function gridStep(extent: number, count = 5): number {
	const rough = extent / count;
	const power = 10 ** Math.floor(Math.log10(rough));
	return power * ([1, 2, 5, 10].find((step) => step * power >= rough) ?? 10);
}
