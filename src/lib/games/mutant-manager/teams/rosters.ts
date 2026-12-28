// The mutants a team brings: the practice squad of its league, with the money moved to what the team is known for.

import {
	MAX_LEVEL,
	PARTS,
	PRICES,
	payroll,
	type Mutant,
	type Part,
	type TeamSize
} from '../parts.js';
import { hash, mutantNames, randomFrom } from '../random.js';
import type { Tier } from './leagues.js';
import { squadLevels } from './squads.js';
import { tendenciesOf, type DefenseStyle, type OffenseStyle } from './tendencies.js';

type Group = 'qb' | 'rb' | 'wr' | 'te' | 'ol' | 'all';
type Wish = readonly [group: Group, part: Part, weight: number];

const WISHES: Record<OffenseStyle | DefenseStyle, readonly Wish[]> = {
	power: [
		['ol', 'abs', 6],
		['rb', 'hips', 3],
		['rb', 'abs', 2],
		['te', 'abs', 3],
		['ol', 'pecs', 2]
	],
	speed: [
		['rb', 'legs', 6],
		['wr', 'legs', 6],
		['rb', 'feet', 3],
		['wr', 'feet', 3]
	],
	air: [
		['qb', 'arms', 9],
		['wr', 'legs', 4],
		['wr', 'hands', 4],
		['ol', 'abs', 2]
	],
	short: [
		['qb', 'eyes', 4],
		['qb', 'arms', 4],
		['wr', 'hands', 5],
		['wr', 'feet', 4]
	],
	screen: [
		['rb', 'hands', 5],
		['wr', 'hips', 5],
		['rb', 'hips', 4],
		['wr', 'hands', 3]
	],
	option: [
		['qb', 'legs', 7],
		['qb', 'hips', 5],
		['rb', 'legs', 4]
	],
	trick: [
		['all', 'hands', 3],
		['rb', 'arms', 4],
		['wr', 'arms', 3],
		['wr', 'hips', 3]
	],
	odd: [
		['all', 'brains', 3],
		['rb', 'legs', 3],
		['te', 'hands', 3]
	],
	star: [
		['qb', 'arms', 6],
		['qb', 'hips', 5],
		['qb', 'eyes', 5],
		['rb', 'legs', 4]
	],
	smart: [
		['all', 'eyes', 2],
		['all', 'brains', 2],
		['qb', 'eyes', 3],
		['te', 'hands', 2]
	],
	cross: [
		['wr', 'feet', 5],
		['te', 'feet', 4],
		['wr', 'hands', 4]
	],
	mid: [
		['qb', 'arms', 4],
		['wr', 'legs', 3],
		['te', 'hands', 3]
	],
	man: [
		['all', 'legs', 1.5],
		['wr', 'eyes', 2]
	],
	zone: [
		['all', 'eyes', 1.5],
		['all', 'pecs', 1.5]
	],
	cover: [
		['wr', 'hands', 2],
		['all', 'eyes', 1.5]
	],
	blitz: [
		['ol', 'legs', 3],
		['ol', 'pecs', 3]
	],
	run: [
		['ol', 'pecs', 4],
		['all', 'pecs', 1]
	]
};

function groupsOf(size: TeamSize): Record<Group, number[]> {
	const from = (start: number) => Array.from({ length: size - start }, (_, i) => start + i);
	const te = size === 11 ? 5 : 4;
	const wr = size === 11 ? [2, 3, 4] : [2, 3];
	return { qb: [0], rb: [1], wr, te: [te], ol: from(te + 1), all: from(0) };
}

export interface RosterFor {
	team: string;
	/** What the dice are thrown with. */
	key: string;
	size: TeamSize;
	tier: Tier;
	/** What it may cost, in millions. */
	limit: number;
}

export function teamRoster({ team, key, size, tier, limit }: RosterFor): Mutant[] {
	const random = randomFrom(hash(key));
	const start = squadLevels(size, tier);
	const { offense, defense } = tendenciesOf(team);
	const groups = groupsOf(size);
	const wishes = [
		...offense.flatMap((style, i) => WISHES[style].map((w) => ({ w, much: i ? 0.5 : 1 }))),
		...WISHES[defense].map((w) => ({ w, much: 1 }))
	].map(({ w: [group, part, weight], much }) => ({
		men: groups[group],
		part,
		weight: weight * much
	}));
	const total = wishes.reduce((sum, w) => sum + w.weight, 0);
	const names = freshNames(mutantNames(random, size * 3));
	const men = start.map((levels, i): Mutant => ({ name: names[i], ...levels }));

	const wanted = (i: number, part: Part) =>
		wishes.some((w) => w.part === part && w.weight > 2 && w.men.includes(i));
	const drawWish = (): [number, Part] => {
		let x = random() * total;
		const wish = wishes.find((w) => (x -= w.weight) < 0) ?? wishes[wishes.length - 1];
		return [wish.men[Math.floor(random() * wish.men.length)], wish.part];
	};
	// down where it isn't missed. Nobody loses Brains, so every play stays within reach
	const cut = () => {
		for (let tries = 0; tries < 200; tries++) {
			const i = Math.floor(random() * size);
			const part = PARTS[1 + Math.floor(random() * 8)];
			if (men[i][part] > 1 && !wanted(i, part) && !(i === 0 && part === 'arms')) {
				men[i][part]--;
				return true;
			}
		}
		return false;
	};

	const step = (v: number) => PRICES[v + 1] - PRICES[v];
	const dearest = limit * (offense.includes('star') ? 0.12 : 0.075);
	for (let n = 0; n < size * 1.6; n++) {
		const [i, part] = drawWish();
		const v = men[i][part];
		if (v < start[i][part] + 2 && v < MAX_LEVEL && step(v) <= dearest) men[i][part]++;
	}
	for (let n = 0; n < 900 && payroll(men) > limit; n++) if (!cut()) break;
	for (let n = 0; n < 300; n++) {
		const [i, part] = drawWish();
		const v = men[i][part];
		if (v < MAX_LEVEL && v < start[i][part] + 3 && step(v) <= limit * 0.1) {
			men[i][part]++;
			if (payroll(men) > limit) men[i][part] = v;
		}
	}
	return men;
}

/** No two of a team share a last name, and there is only one Mack. */
function freshNames(names: string[]): string[] {
	const last = new Set<string>();
	return names.filter((name) => {
		const family = name.split(' ').pop()!;
		return !name.startsWith('Mack ') && !last.has(family) && !!last.add(family);
	});
}
