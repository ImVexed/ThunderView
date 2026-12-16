/** Facts shared by the datamine extraction and the site. */

export const NATIONS = ['usa', 'germany', 'ussr', 'britain', 'japan', 'china', 'italy', 'france', 'sweden', 'israel'] as const;
export type Nation = (typeof NATIONS)[number];

export const UNIT_CLASSES = ['light', 'medium', 'heavy', 'td', 'spaa', 'plane', 'heli'] as const;
export type UnitClass = (typeof UNIT_CLASSES)[number];

export interface Unit {
	id: string;
	name: string;
	nation: Nation;
	/** Country that flew or drove it, when it differs from the tech tree's nation. */
	operator?: string;
	cls: UnitClass;
	/** Realistic-battle rating. */
	br: number;
}

/** Enough of a unit to draw it beside something it carries. */
export type UnitRef = Pick<Unit, 'id' | 'name' | 'nation' | 'operator' | 'br' | 'cls'>;

export type SensorKind = 'thermal' | 'nv';
export interface Optic {
	kind: SensorKind;
	width: number;
	height: number;
	/** Fitted from the start, or unlocked by a modification. */
	stock: boolean;
}

export const GROUND_STATIONS = ['gunner', 'commander', 'driver'] as const;
export const AIR_STATIONS = ['gunner', 'sight', 'pilot', 'pod'] as const;
export type Station = (typeof GROUND_STATIONS)[number] | (typeof AIR_STATIONS)[number];

export interface OpticsUnit extends Unit {
	optics: Partial<Record<Station, Optic>>;
}

/** How a missile finds its target. */
export const SEEKERS = ['ir', 'sarh', 'arh', 'command', 'antirad'] as const;
export type Seeker = (typeof SEEKERS)[number];

/** Motor stage: thrust in newtons over `time` seconds, burning `massLost` kilograms. */
export interface MotorStage {
	time: number;
	force: number;
	massLost: number;
}
export type Curve = [number, number][];

/** Everything the flight simulation reads, reduced from a datamine rocket block. */
export interface FlightModel {
	mass: number;
	caliber: number;
	cxk: number;
	wingAreaMult: number;
	cyk: number;
	cyMach: Curve;
	stages: MotorStage[];
	thrustByPressure: Curve;
	fireDelay: number;
	startSpeed: number;
	/** Speed cap in m/s; 0 when the file sets none. */
	endSpeed: number;
	timeLife: number;
	shootElevation: number;
	staticElevation: boolean;
	surface: boolean;
	command: { crossDistToVel: number; crossVelRatioMax: number; velToAccel: number } | null;
	orientation: { start: number; end: number; elevationAdd: number; elevationAddByRange: Curve; rate: number } | null;
	maxG: number;
	navGain: number;
	controlDelay: number;
	gainByTime: Curve;
	gainByTimeToHit: Curve;
	loft: { elevation: number; elevationByRange: Curve; targetElevation: number; angleToAccel: number; omegaMax: number } | null;
}

/** One row of the game's own launch range tables. Ranges in metres against a Mach 0.9 target. */
export interface LaunchZone {
	altitude: number;
	fighterMach: number;
	/** Target flying away. */
	tail: [min: number, max: number];
	/** Target flying towards the launcher. */
	head: [min: number, max: number];
}

export interface Missile {
	id: string;
	name: string;
	seeker: Seeker;
	/** Pull limit in G. */
	overload: number;
	/** Warhead in kilograms of TNT. */
	tnt: number;
	/** Proximity fuse radius in metres; 0 for contact fuses. */
	fuse: number;
	/** Range limit in metres. */
	maxRange: number;
	mass: number;
	flight: FlightModel;
	zones: LaunchZone[];
	carriers: UnitRef[];
}

export interface Sam extends Missile {
	/** False for missiles only AI-controlled sites fire. */
	playable: boolean;
	reach: Reach;
}

/**
 * Where a ground-launched missile can hit, along rays up from the launcher.
 * `sim/reach.ts` holds the elevation of each ray.
 */
export interface Reach {
	/** Nearest and farthest hit on each ray, in metres from the launcher. */
	near: number[];
	far: number[];
	/** Seconds to impact at even steps from near to far; empty when a ray is out of reach. */
	times: number[][];
}

/** One way a radar looks for targets. */
export interface RadarBeam {
	label: string;
	/** Distance in metres at which a target of `rcs` square metres is seen. */
	range: number;
	rcs: number;
	/** Distance beyond which nothing is seen, however large. */
	cap: number;
	/** Sees only targets that are closing. */
	closingOnly: boolean;
	/** Filters out ground clutter. */
	lookDown: boolean;
}

export interface ScanPattern {
	label: string;
	/** Half the width of the sweep in degrees; 180 for a full circle. */
	halfAzimuth: number;
	/** Elevation covered at once. */
	elevation: [min: number, max: number];
	/** Seconds between two looks at the same spot. */
	refresh: number;
	/** Seconds for one sweep or one turn of the antenna. */
	sweep: number;
}

export interface AirRadar {
	id: string;
	name: string;
	azimuth: [number, number];
	elevation: [number, number];
	search: RadarBeam[];
	/** Longest distance a lock is held, by the same range rule as the search beams. */
	lock: RadarBeam | null;
	trackWhileScan: boolean;
	irst: number;
	helmet: boolean;
	carriers: UnitRef[];
}

export interface GroundRadar {
	id: string;
	name: string;
	/** Optical and infrared searchers give no radar warning. */
	passive: boolean;
	beam: RadarBeam;
	patterns: ScanPattern[];
	/** Limits the beam can be steered between. */
	steer: [number, number];
	track: RadarBeam | null;
	/** Optical or infrared tracking range in metres; 0 when there is none. */
	optical: number;
}
export interface GroundRadarUnit extends Unit {
	radar: GroundRadar;
}

/** What a jet brings to a head-on pass. */
export interface Fighter extends Unit {
	radar: string | null;
	missiles: string[];
	/** Share of a normal jet's radar reflection seen from the front; 1 when not stealthy. */
	stealth: number;
}

export interface Meta {
	version: string;
	datamineDate: string;
}
