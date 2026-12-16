import type { Missile, Sam, Seeker, SeekerView, UnitRef } from '../src/lib/model/types.ts';
import { burnTime } from '../src/lib/sim/missile.ts';
import { envelopeOf } from '../src/lib/sim/reach.ts';
import { readFlight, readZones } from './flight.ts';
import { block, isBlock, list, num, readFolder, readGamedata, readNames, references, type Block, type Json } from './source.ts';
import { refOf, type SourceUnit } from './units.ts';

const slug = (name: string) =>
	name
		.toLowerCase()
		.replace(/[^\p{L}\p{N}+]+/gu, '-')
		.replace(/^-|-$/g, '');

function seekerOf(rocket: Block): Seeker {
	const guidance = block(rocket.guidance);
	const radar = guidance.radarSeeker;
	if (isBlock(guidance.opticalSeeker) || isBlock(guidance.irSeeker) || rocket.guidanceType === 'optical' || rocket.guidanceType === 'ir') return 'ir';
	if (isBlock(radar)) {
		// These home on the target's own radar, so they are no use against a jet.
		if (radar.targetSignatureType === 'radarIntercept') return 'antirad';
		return radar.semiActive ? 'sarh' : 'arh';
	}
	return 'command';
}

/** Guidance in the game's own shorthand, such as ARH+IOG+DL. */
function guidanceOf(rocket: Block, seeker: Seeker): string {
	const guidance = block(rocket.guidance);
	if (seeker === 'command') return guidance.beamRider ? 'Beam' : 'SACLOS';
	const parts = [{ ir: 'IR', sarh: 'SARH', arh: 'ARH', antirad: 'PRH' }[seeker]];
	if (guidance.inertialNavigation) parts.push('IOG');
	if (block(guidance.inertialGuidance).datalink) parts.push('DL');
	return parts.join('+');
}

function viewOf(rocket: Block): SeekerView | null {
	const guidance = block(rocket.guidance);
	const eye = guidance.opticalSeeker ?? guidance.irSeeker;
	if (isBlock(eye)) {
		return {
			lockAngle: num(eye.lockAngleMax),
			gimbal: num(eye.angleMax),
			rate: num(eye.rateMax),
			heat: {
				rear: num(eye.rangeBand0),
				allAspect: num(eye.rangeBand1),
				imaging: isBlock(eye.targetsResolution) || eye.targetsResolution !== undefined,
				gate: num(eye.gateWidth),
				twoColour: num(eye.bandMaskToReject) > 0
			},
			radar: null
		};
	}
	const radar = guidance.radarSeeker;
	if (!isBlock(radar)) return null;
	const receiver = block(radar.receiver);
	return {
		lockAngle: num(radar.lockAngleMax),
		gimbal: num(radar.angleMax),
		rate: num(radar.rateMax),
		heat: null,
		radar: {
			range: num(receiver.range),
			rcs: num(receiver.rcs, 1),
			cap: num(receiver.rangeMax, num(receiver.range)),
			activates: radar.semiActive ? 0 : num(guidance.lockDistance, num(receiver.rangeMax))
		}
	};
}

/** Seconds of straight flight after launch: a set pause, or a steering gain that starts at zero. */
function steerDelayOf(flight: Missile['flight']): number {
	const silent = flight.gainByTime.findLast(([, gain]) => gain === 0)?.[0] ?? 0;
	return Math.max(flight.controlDelay, silent);
}

let explosives: Block | null = null;
function tntOf(rocket: Block): number {
	explosives ??= block(block(readGamedata('damage_model/explosive.blkx').explosiveTypes));
	const strength = num(block(explosives[String(rocket.explosiveType)]).strengthEquivalent, 1);
	return Math.round(num(rocket.explosiveMass) * strength * 100) / 100;
}

function describe(id: string, name: string, rocket: Block, surface: boolean): Omit<Missile, 'carriers'> {
	const guidance = block(rocket.guidance);
	const limits = [num(rocket.maxDistance), num(guidance.controlRangeMax), num(rocket.rangeMax)].filter((range) => range > 0);
	const seeker = seekerOf(rocket);
	const flight = readFlight(rocket, surface);
	const stages = Object.values(block(rocket.propulsion0)).map(block);
	return {
		id,
		name,
		seeker,
		guidance: guidanceOf(rocket, seeker),
		view: viewOf(rocket),
		overload: num(rocket.loadFactorMax),
		thrustVectoring: num(rocket.thrustVectoringAngle) > 0 || stages.some((stage) => num(stage.thrustVectoringAngle) > 0),
		steerDelay: steerDelayOf(flight),
		burn: Math.round((burnTime(flight) - flight.fireDelay) * 10) / 10,
		tnt: tntOf(rocket),
		fuse: num(block(rocket.proximityFuse).radius),
		maxRange: Math.min(...limits),
		mass: num(rocket.mass),
		flight,
		zones: readZones(rocket)
	};
}

/** Air-to-air missiles, with the aircraft that can carry them. */
export function readAirMissiles(units: SourceUnit[]): Missile[] {
	const names = readNames('units_weaponry');
	const containers = readFolder('weapons/containers');
	const byFile = new Map<string, string>();
	const missiles = new Map<string, Omit<Missile, 'carriers'>>();
	for (const [file, gun] of readFolder('weapons/rocketguns')) {
		const rocket = block(gun.rocket);
		if (rocket.bulletType !== 'aam' || !isBlock(rocket.guidance)) continue;
		const name = names.get(`weapons/${file}/short`) || names.get(`weapons/${file}`);
		if (!name) continue;
		// Pylon and aircraft variants of one missile share its name and its figures.
		const id = slug(name);
		byFile.set(file, id);
		if (!missiles.has(id)) missiles.set(id, describe(id, name, rocket, false));
	}

	const presets = readFolder('flightmodels/weaponpresets');
	const carriers = new Map<string, Map<string, UnitRef>>();
	for (const unit of units) {
		if (unit.domain !== 'air') continue;
		const weapons: Json = isBlock(unit.file.WeaponSlots)
			? unit.file.WeaponSlots
			: references(unit.file.weapon_presets, 'weaponpresets').map((preset) => presets.get(preset) ?? null);
		const pods = references(weapons, 'containers').map((container) => containers.get(container) ?? null);
		for (const file of references([weapons, pods], 'rocketguns')) {
			const id = byFile.get(file);
			if (!id) continue;
			if (!carriers.has(id)) carriers.set(id, new Map());
			carriers.get(id)!.set(unit.id, refOf(unit));
		}
	}
	return [...missiles.values()]
		.filter((missile) => missile.seeker !== 'antirad' && carriers.has(missile.id))
		.map((missile) => ({ ...missile, carriers: [...carriers.get(missile.id)!.values()] }))
		.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}

interface Round {
	bullet: string;
	rocket: Block;
	/** Modification that unlocks the round; null for the one a launcher starts with. */
	modification: string | null;
}

/** The anti-air missiles a launcher file can fire. */
function roundsOf(launcher: Block): Round[] {
	return Object.entries(launcher).flatMap(([key, value]) => {
		const standard = key === 'bullet' || key === 'rocket';
		return list(standard ? value : block(value).bullet).flatMap((entry) => {
			const bullet = block(entry);
			const inner = block(bullet.rocket);
			const rocket = 'mass' in inner ? inner : bullet;
			const antiAir = bullet.bulletType === 'sam_tank' || rocket.bulletType === 'sam_tank';
			// "sns" missiles share the type and are fired at ground targets.
			if (!antiAir || rocket.guidanceType === 'sns' || !isBlock(rocket.guidance)) return [];
			const name = String(bullet.bulletName ?? rocket.bulletName ?? '').toLowerCase();
			return name ? [{ bullet: name, rocket, modification: standard ? null : key.toLowerCase() }] : [];
		});
	});
}

/** Surface-to-air missiles, with the vehicles players fire them from. */
export function readSams(units: SourceUnit[]): Sam[] {
	const names = readNames('units_weaponry');
	const launchers = new Map([...readFolder('weapons/groundmodels_weapons')].map(([file, launcher]) => [file, roundsOf(launcher)]));
	const carriers = new Map<string, Map<string, UnitRef>>();
	for (const unit of units) {
		if (unit.domain !== 'ground') continue;
		const weapons = [unit.file.commonWeapons, unit.file.modifications, unit.file.WeaponPilons, unit.file.WeaponSlots].map((part) => part ?? null);
		for (const file of references(weapons, 'groundmodels_weapons')) {
			for (const round of launchers.get(file) ?? []) {
				if (round.modification && !unit.modifications.has(round.modification)) continue;
				if (!carriers.has(round.bullet)) carriers.set(round.bullet, new Map());
				carriers.get(round.bullet)!.set(unit.id, refOf(unit));
			}
		}
	}

	const sams = new Map<string, Sam>();
	for (const { bullet, rocket } of [...launchers.values()].flat()) {
		const name = names.get(bullet) || names.get(`weapons/${bullet}/short`) || names.get(`weapons/${bullet}`);
		if (!name) continue;
		const id = slug(name);
		const fielded = [...(carriers.get(bullet)?.values() ?? [])];
		// Missiles that only computer-controlled sites fire have no carrier.
		if (!fielded.length) continue;
		const known = sams.get(id);
		if (known) {
			const ids = new Set(known.carriers.map((unit) => unit.id));
			known.carriers.push(...fielded.filter((unit) => !ids.has(unit.id)));
			continue;
		}
		const missile = describe(id, name, rocket, true);
		const envelope = (direction: 1 | -1) => envelopeOf(missile.flight, missile.maxRange, direction);
		sams.set(id, { ...missile, carriers: fielded, incoming: envelope(-1), running: envelope(1) });
	}
	return [...sams.values()].sort((a, b) => b.maxRange - a.maxRange);
}
