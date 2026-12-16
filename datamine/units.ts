import { brOfRank } from '../src/lib/model/br.ts';
import { NATIONS, type Nation, type Unit, type UnitClass, type UnitRef } from '../src/lib/model/types.ts';
import { block, readConfig, readFolder, readNames, type Block } from './source.ts';

export interface SourceUnit extends Unit {
	domain: 'ground' | 'air';
	file: Block;
	/** Modifications that can be researched for the unit, in lower case. */
	modifications: Set<string>;
}

const GROUND_CLASS: Record<string, UnitClass> = {
	typeLightTank: 'light',
	typeMediumTank: 'medium',
	typeHeavyTank: 'heavy',
	typeTankDestroyer: 'td',
	typeSPAA: 'spaa'
};

/** Copies of real vehicles made for events, tutorials and drone strikes. */
const NOT_PLAYABLE = /_(race|cup|killstreak|tutorial|football|missile_test)(_|$)|_for_tutorial/;

/** Countries whose record name is a historical variant of a tech tree nation. */
const SAME_COUNTRY: Record<string, Nation> = { russia: 'ussr', gdr: 'germany' };

function operatorOf(tag: string | undefined, nation: Nation): string | undefined {
	if (!tag) return undefined;
	const country = tag.replace(/^country_/, '').replace(/_(modern|early|empire|kingdom|navy)$/, '');
	if (country === 'invisible' || country === nation) return undefined;
	if (SAME_COUNTRY[country] === nation && country !== 'gdr') return undefined;
	return country;
}

/** Names start with a symbol from the game's own font when another country flew the vehicle. */
function plainName(name: string): string {
	return name.replace(/^[^\p{L}\p{N}"'(]+/u, '').replaceAll(' ', ' ').trim();
}

export function readUnits(): SourceUnit[] {
	const costs = readConfig('wpcost');
	const tags = readConfig('unittags');
	const names = readNames('units');
	const units: SourceUnit[] = [];

	const add = (id: string, file: Block, domain: 'ground' | 'air', classify: (tag: Block) => UnitClass | null) => {
		const cost = costs.get(id);
		const name = names.get(`${id}_shop`);
		if (!cost || !name || typeof cost.economicRankHistorical !== 'number' || NOT_PLAYABLE.test(id)) return;
		const tag = tags.get(id) ?? {};
		const nation = String(cost.country).replace('country_', '') as Nation;
		const cls = classify(tag);
		if (!NATIONS.includes(nation) || !cls) return;
		const modifications = [...Object.keys(block(file.modifications)), ...Object.keys(block(cost.modifications))];
		const operator = typeof tag.operatorCountry === 'string' ? tag.operatorCountry : undefined;
		units.push({
			id,
			name: plainName(name),
			nation,
			operator: operatorOf(operator, nation),
			cls,
			br: brOfRank(cost.economicRankHistorical),
			domain,
			file,
			modifications: new Set(modifications.map((key) => key.toLowerCase()))
		});
	};

	for (const [id, file] of readFolder('units/tankmodels')) {
		add(id, file, 'ground', () => (file.subclass === 'human' ? null : (GROUND_CLASS[String(file.type)] ?? null)));
	}
	for (const [id, file] of readFolder('flightmodels')) {
		add(id, file, 'air', (tag) => {
			if (block(tag.tags).type_strike_ucav) return null;
			if (tag.type === 'helicopter') return 'heli';
			return tag.type === 'aircraft' ? 'plane' : null;
		});
	}
	return units.sort((a, b) => b.br - a.br || a.name.localeCompare(b.name));
}

export function unitOf({ id, name, nation, operator, cls, br }: SourceUnit): Unit {
	return { id, name, nation, ...(operator ? { operator } : {}), cls, br };
}
export function refOf(unit: SourceUnit): UnitRef {
	return unitOf(unit);
}
