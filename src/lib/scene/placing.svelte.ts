import type { Point3 } from './solids.ts';

/** The target of a 3D view. It stays where the page puts it until someone drags it. */
export class Placing {
	#start: () => Point3;
	#moved = $state.raw<Point3>();
	#released = $state.raw<Point3>();
	#dragging = $state(false);

	constructor(start: () => Point3) {
		this.#start = start;
	}
	get at(): Point3 {
		return this.#moved ?? this.#start();
	}
	/** Where it was last let go. Scales are computed from this, so that they stay fixed during a drag. */
	get settled(): Point3 {
		return this.#released ?? this.#start();
	}
	get dragging(): boolean {
		return this.#dragging;
	}
	set dragging(on: boolean) {
		if (on) this.#released = this.at;
		else if (this.#dragging) this.#released = this.#moved;
		this.#dragging = on;
	}
	move(to: Point3) {
		this.#moved = to;
		if (!this.#dragging) this.#released = to;
	}
	/** Moves it, but no farther from the centre than `reach`. */
	moveWithin(reach: number, to: Point3) {
		const share = Math.min(1, reach / Math.hypot(...to));
		this.move([to[0] * share, to[1] * share, to[2] * share]);
	}
}
