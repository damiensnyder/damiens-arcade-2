// The mutants a team brings: the practice squad of its league, with the money moved to what the team is known for.

import {
	MAX_LEVEL,
	PARTS,
	PRICES,
	payroll,
	type Levels,
	type Mutant,
	type Part,
	type TeamSize
} from '../parts.js';
import { drawWeighted, hash, mutantNames, randomFrom, randomFromText } from '../random.js';
import { capOf, type Tier } from './leagues.js';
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

/** What makes each group good at its job. A lineup built around one of them wants these. */
const STRENGTHS: Record<Exclude<Group, 'all'>, readonly Wish[]> = {
	qb: [
		['qb', 'arms', 6],
		['qb', 'eyes', 3],
		['qb', 'hips', 3],
		['qb', 'legs', 3]
	],
	rb: [
		['rb', 'hips', 5],
		['rb', 'legs', 5],
		['rb', 'feet', 3],
		['rb', 'abs', 2]
	],
	wr: [
		['wr', 'legs', 5],
		['wr', 'hands', 4],
		['wr', 'feet', 3],
		['wr', 'hips', 3]
	],
	te: [
		['te', 'abs', 4],
		['te', 'hands', 4],
		['te', 'legs', 4],
		['te', 'pecs', 2]
	],
	ol: [
		['ol', 'abs', 7],
		['ol', 'pecs', 4],
		['ol', 'legs', 2],
		['ol', 'feet', 2]
	]
};
const GROUPS = Object.keys(STRENGTHS) as (keyof typeof STRENGTHS)[];

/**
 * What a level more is worth in a game, in points, from thousands of games between lineups that cost the same. Brains
 * don't count, since a playbook is made to fit them.
 */
const WORTH: Record<Exclude<Group, 'all'>, Partial<Levels>> = {
	qb: { eyes: 0.15, arms: 0.3, pecs: 0.2, legs: 0.1, feet: 0.55 },
	rb: { eyes: 0.2, hands: 0.1, pecs: 0.45, abs: 0.4, hips: 0.6, legs: 0.4, feet: 0.95 },
	wr: { eyes: 0.15, hands: 0.05, pecs: 0.35, abs: 0.25, hips: 0.2, feet: 0.4 },
	te: { eyes: 0.15, hands: 0.1, pecs: 0.3, abs: 0.4, hips: 0.05, feet: 0.45 },
	ol: { eyes: 0.05, pecs: 0.1, abs: 0.2, hips: 0.1, legs: 0.1, feet: 0.1 }
};

/** The least a lineup may be worth at the full cap by tier, next to the practice squad, and what less money takes off. */
const LEAST = [-7, -6, -3];
const LESS_MONEY = 42;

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
	/** Whether it may put its money into one group at the cost of another. */
	daring?: boolean;
}

export function teamRoster({ team, key, size, tier, limit, daring }: RosterFor): Mutant[] {
	const random = randomFrom(hash(key));
	const start = squadLevels(size, tier);
	const { offense, defense, talent } = tendenciesOf(team);
	const groups = groupsOf(size);
	const bet = daring ? betOf(team, key) : null;
	const wishes = [
		...offense.flatMap((style, i) => WISHES[style].map((w) => ({ w, much: i ? 0.5 : 1 }))),
		...WISHES[defense].map((w) => ({ w, much: 1 })),
		...(bet ? STRENGTHS[bet.on].map((w) => ({ w, much: bet.much })) : [])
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
		for (let tries = 0; tries < (bet ? 400 : 200); tries++) {
			const from = bet && random() < 0.6 ? groups[bet.against] : groups.all;
			const i = from[Math.floor(random() * from.length)];
			const part = PARTS[1 + Math.floor(random() * 8)];
			const kept = tries < 200 && wanted(i, part);
			if (men[i][part] > 1 && !kept && !(i === 0 && part === 'arms')) {
				men[i][part]--;
				return true;
			}
		}
		return false;
	};

	const step = (v: number) => PRICES[v + 1] - PRICES[v];
	const dearest = limit * (offense.includes('star') ? 0.12 : 0.075);
	for (let n = 0; n < size * (bet ? 1.8 : 1.6); n++) {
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
	return daring ? shoreUp() : men;

	/** Trades levels for better ones until the lineup has a chance. What the team is known for goes last. */
	function shoreUp(): Mutant[] {
		const worth = start.map((_, i) => WORTH[GROUPS.find((g) => groups[g].includes(i))!]);
		const gain = (team: Mutant[], from: readonly Levels[]) =>
			team.reduce(
				(sum, m, i) =>
					sum + PARTS.reduce((s, part) => s + (worth[i][part] ?? 0) * (m[part] - from[i][part]), 0),
				0
			);
		const points =
			LEAST[tier] +
			(typeof talent === 'object' ? talent[tier] : (talent ?? 0)) -
			LESS_MONEY * Math.max(0, 1 - limit / capOf(tier, size));
		const least = (points * size) / 9;
		for (let n = 0; n < 800 && gain(men, start) < least; n++) {
			const i = Math.floor(random() * size);
			const part = PARTS[1 + Math.floor(random() * 8)];
			const v = men[i][part];
			if (!worth[i][part] || v >= MAX_LEVEL || v >= start[i][part] + 2) continue;
			const other = men.map((m) => ({ ...m }));
			other[i][part]++;
			for (let tries = 0; tries < 60 && payroll(other) > limit; tries++) {
				const k = Math.floor(random() * size);
				const less = PARTS[Math.floor(random() * 9)];
				const lowest = less === 'brains' ? start[k].brains : 1;
				if (other[k][less] <= lowest || (k === i && less === part)) continue;
				if (!wanted(k, less) || random() < 0.3) other[k][less]--;
			}
			if (payroll(other) <= limit && gain(other, men) > 0) men.splice(0, size, ...other);
		}
		return men;
	}
}

/** The group a lineup is built around, and the one that pays for it. A team looks for another every year. */
function betOf(team: string, key: string) {
	const random = randomFromText(key);
	const own = tendenciesOf(team).offense.flatMap((style) => WISHES[style].map(([group]) => group));
	// more often than not it suits how the team plays
	const suits = (group: Group) => (own.includes(group) ? 2 : 1);
	const [on] = drawWeighted(GROUPS, 1, suits, random);
	const [against] = drawWeighted(
		GROUPS.filter((g) => g !== on && g !== 'qb'),
		1,
		(g) => 2 / suits(g),
		random
	);
	return { on, against, much: 0.6 + random() * 1.2 };
}

/** No two of a team share a last name, and there is only one Mack. */
function freshNames(names: string[]): string[] {
	const last = new Set<string>();
	return names.filter((name) => {
		const family = name.split(' ').pop()!;
		return !name.startsWith('Mack ') && !last.has(family) && !!last.add(family);
	});
}
