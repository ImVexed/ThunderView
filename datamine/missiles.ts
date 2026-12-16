import type { Missile, Sam, Seeker, UnitRef } from '../src/lib/model/types.ts';
import { reachOf } from '../src/lib/sim/reach.ts';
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

let explosives: Block | null = null;
function tntOf(rocket: Block): number {
	explosives ??= block(block(readGamedata('damage_model/explosive.blkx').explosiveTypes));
	const strength = num(block(explosives[String(rocket.explosiveType)]).strengthEquivalent, 1);
	return Math.round(num(rocket.explosiveMass) * strength * 100) / 100;
}

function describe(id: string, name: string, rocket: Block, surface: boolean): Omit<Missile, 'carriers'> {
	const guidance = block(rocket.guidance);
	const limits = [num(rocket.maxDistance), num(guidance.controlRangeMax), num(rocket.rangeMax)].filter((range) => range > 0);
	return {
		id,
		name,
		seeker: seekerOf(rocket),
		overload: num(rocket.loadFactorMax),
		tnt: tntOf(rocket),
		fuse: num(block(rocket.proximityFuse).radius),
		maxRange: Math.min(...limits),
		mass: num(rocket.mass),
		flight: readFlight(rocket, surface),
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

/** Surface-to-air missiles, with the vehicles that fire them. */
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
		const known = sams.get(id);
		if (known) {
			const ids = new Set(known.carriers.map((unit) => unit.id));
			known.carriers.push(...fielded.filter((unit) => !ids.has(unit.id)));
			known.playable ||= fielded.length > 0;
			continue;
		}
		const missile = describe(id, name, rocket, true);
		sams.set(id, { ...missile, carriers: fielded, playable: fielded.length > 0, reach: reachOf(missile.flight, missile.maxRange) });
	}
	return [...sams.values()].sort((a, b) => b.maxRange - a.maxRange);
}
