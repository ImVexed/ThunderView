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

/** One row of the game's own launch range tables. Farthest ranges in metres against a Mach 0.9 target. */
export interface LaunchZone {
	altitude: number;
	fighterMach: number;
	/** Target flying away. */
	tail: number;
	/** Target flying towards the launcher. */
	head: number;
	/** The same two against a target that turns to evade. */
	dogfightTail: number;
	dogfightHead: number;
}

/** What a homing missile can see. Angles in degrees off its nose, distances in metres. */
export interface SeekerView {
	/** How far off the nose a target can be locked before launch. */
	lockAngle: number;
	/** How far the seeker turns once the missile flies. */
	gimbal: number;
	/** Fastest the seeker follows a target, in degrees per second. */
	rate: number;
	heat: {
		/** Lock range on a jet seen from behind. */
		rear: number;
		/** Lock range from any side; 0 for seekers that need the exhaust. */
		allAspect: number;
		/** Sees a picture rather than a point of heat. */
		imaging: boolean;
		/** Inner field of view that flares must enter to distract it; 0 when there is none. */
		gate: number;
		/** Tells flares from jets by their colour. */
		twoColour: boolean;
	} | null;
	radar: {
		/** Distance at which the seeker sees a target of `rcs` square metres, and the limit beyond that. */
		range: number;
		rcs: number;
		cap: number;
		/** Distance to the target at which an active seeker switches on; 0 for seekers that need the launcher's radar. */
		activates: number;
	} | null;
}

export interface Missile {
	id: string;
	name: string;
	seeker: Seeker;
	/** Guidance as the game writes it, such as ARH+IOG+DL. */
	guidance: string;
	view: SeekerView | null;
	/** Pull limit in G. */
	overload: number;
	/** Steers with its motor as well as its fins. */
	thrustVectoring: boolean;
	/** Seconds after launch before it starts to turn. */
	steerDelay: number;
	/** Seconds of thrust. */
	burn: number;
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

/** Farthest and nearest hits along rays up from the launcher, in metres. `sim/reach.ts` holds the elevation of each ray. */
export interface Envelope {
	near: number[];
	far: number[];
}

export interface Sam extends Missile {
	/** Where a jet has to be at launch to be hit: flying straight in, or running straight away. */
	incoming: Envelope;
	running: Envelope;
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
/** A ground radar with the vehicles it is fitted to. */
export interface GroundRadarSet extends GroundRadar {
	carriers: UnitRef[];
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
