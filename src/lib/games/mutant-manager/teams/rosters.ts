// The mutants a team brings. Opponents are built to a plan they keep (`opponentRoster`). The player's own team starts from
// the practice squad of its league, with some of the money moved to what the team is known for (`teamRoster`).

import {
	MAX_LEVEL,
	PARTS,
	PRICES,
	costOf,
	payroll,
	type Levels,
	type Mutant,
	type Part,
	type TeamSize
} from '../parts.js';
import { hash, mutantNames, randomFrom, randomFromText } from '../random.js';
import { capOf, type Tier } from './leagues.js';
import { planOf } from './plans.js';
import { squadLevels } from './squads.js';
import { talentOf, tendenciesOf, type DefenseStyle, type OffenseStyle } from './tendencies.js';
import {
	CARRIES,
	HELPS,
	SNAPS,
	THROWS,
	USUAL_HELPS,
	groupsOf,
	playersOf,
	type Group as OneGroup
} from './worth.js';

type Group = OneGroup | 'all';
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

// ---------- opponents

/**
 * What a lineup's ball carriers and receivers bring by tier, in points a game next to the practice squad's, when it costs
 * the usual part of the cap.
 */
const USUAL = { plays: [-1.5, -1, 0.5], cost: 0.95 };
/** The part of its money that a team doesn't find a use for. */
const USUALLY_LEFT = 0.05;
/** How much better one of the two may be, at the cost of the other. */
const LEAN = 2;
/** How carefully a team may spend, from hardly to very, and how much of that goes into who gets the ball. */
const CARE = Array.from({ length: 12 }, (_, i) => -0.8 + i * 0.3);
const ON_STARS = [0.1, 0.3, 0.5, 0.7, 0.9];
/** The part of an offense that usually goes through each, the receivers together. */
const TOUCHES: Record<OneGroup, number> = { qb: 0.07, rb: 0.33, wr: 0.48, te: 0.12, ol: 0 };

export interface OpponentFor extends Omit<RosterFor, 'key'> {
	/** The career's number, which decides the plan. */
	seed: number;
	/** What their names are drawn with. */
	names: string;
}

/**
 * Money goes to each man as the plan says, and with it he gets the parts that the plan and the team's style ask for. How
 * carefully it's spent is set so that every team is about as good for the same money, some with
 * the ball and others without it. With a little more or less of it a team buys a few levels more or fewer, so it stays the same team from year
 * to year.
 */
export function opponentRoster({ team, seed, names, size, tier, limit }: OpponentFor): Mutant[] {
	const start = squadLevels(size, tier);
	const groups = groupsOf(size);
	const groupOf = start.map((_, i) =>
		(Object.keys(CARRIES) as OneGroup[]).find((g) => groups[g].includes(i))!
	);
	const { offense, defense } = tendenciesOf(team);
	const plan = planOf(team, seed);
	const random = randomFromText(`${seed}|${team}|lineup`);

	const wish = start.map((_, i) =>
		PARTS.map((part) => {
			const asks = (list: readonly Wish[], much: number) =>
				list.reduce(
					(sum, [group, p, w]) => sum + (p === part && groups[group].includes(i) ? w * much : 0),
					0
				);
			const style =
				offense.reduce((sum, s, k) => sum + asks(WISHES[s], k ? 0.5 : 1), 0) +
				asks(WISHES[defense], 1) +
				(plan.parts[groupOf[i]]?.includes(part) ? 9 : 0);
			return (1 + style / 2) * Math.exp((random() + random() - 1) * 1.6);
		})
	);
	const shares = start.map((levels, i) => {
		const place = groups[groupOf[i]].indexOf(i);
		const much = plan.money[groupOf[i]] * (place ? 1 : (plan.first ?? 1));
		return costOf(levels) * much ** 1.4 * Math.exp((random() - 0.5) * 0.9);
	});
	const total = shares.reduce((a, b) => a + b, 0);

	/** About how much of the offense goes through each man, before anybody knows how good they are. */
	const touches = start.map((_, i) => {
		const star = groupOf[i] === 'te' ? 5 : i < 4 && groupOf[i] !== 'ol' ? i + 1 : 0;
		return (groupOf[i] === 'wr' ? 0.48 / groups.wr.length : TOUCHES[groupOf[i]]) * plan.calls(star);
	});
	const sharesFor = (carries: readonly number[], throws: number) => {
		const many = touches.map(
			(t, i) => t * Math.exp(8 * (carries[i] + (isReceiver(i) ? throws : 0)))
		);
		const all = many.reduce((a, b) => a + b, 0);
		return many.map((m) => m / all);
	};
	const isReceiver = (i: number) => groupOf[i] === 'wr' || groupOf[i] === 'te';

	const spend = (money: number, care: number, onStars: number): Levels[] => {
		const before = sharesFor(
			start.map(() => 0),
			0
		);
		const thrown = before.reduce((sum, share, i) => sum + (isReceiver(i) ? share : 0), 0);
		const values = start.map((_, i) => {
			const [carries, helps] = [CARRIES, HELPS].map((w) => w[groupOf[i]]);
			return PARTS.map((part, k) => {
				const played =
					SNAPS[size] * ((carries[part] ?? 0) * before[i] + (i ? 0 : (THROWS[part] ?? 0) * thrown));
				const worth = played * onStars + (helps[part] ?? 0) * (1 - onStars);
				return wish[i][k] * (0.04 + 2 * worth) ** care;
			});
		});
		const men = start.map(({ brains, arms }, i) => {
			const man = Object.fromEntries(PARTS.map((part) => [part, 1])) as Levels;
			return { ...man, brains, arms: i ? 1 : arms - 1 };
		});
		const costs = men.map(costOf);
		/** Buys a man levels until he costs that much, or until there's nothing left to buy him. */
		const buy = (i: number, most: number) => {
			for (;;) {
				let best = -1;
				let top = 0;
				PARTS.forEach((part, k) => {
					const v = men[i][part];
					if (part === 'brains' || v >= MAX_LEVEL || v >= start[i][part] + 3) return;
					const price = PRICES[v + 1] - PRICES[v];
					const value = values[i][k] / price;
					if (costs[i] + price <= most && value > top) [top, best] = [value, k];
				});
				if (best < 0) return;
				const v = men[i][PARTS[best]]++;
				costs[i] += PRICES[v + 1] - PRICES[v];
			}
		};
		const left = () => money - costs.reduce((a, b) => a + b, 0);
		men.forEach((_, i) => buy(i, (money * shares[i]) / total));
		// what a star has no use for goes to the others
		const spare = left() - money * USUALLY_LEFT;
		if (spare > 0) men.forEach((_, i) => buy(i, costs[i] + Math.min(spare, left())));
		return men;
	};

	const extra = (talentOf(team, tier) + plan.talent) / 2;
	const lean = (random() * 2 - 1) * LEAN;
	const usual = capOf(tier, size) * USUAL.cost;
	let way = { care: 0, onStars: 0.5, off: Infinity };
	for (const care of CARE)
		for (const onStars of ON_STARS) {
			const { carries, throws, helps } = playersOf(spend(usual, care, onStars), size, tier);
			const plays = sharesFor(carries, throws).reduce(
				(sum, share, i) => sum + share * (carries[i] + (isReceiver(i) ? throws : 0)) * SNAPS[size],
				0
			);
			const more = plays - (USUAL.plays[tier] + extra + lean);
			const fewer = helps - (USUAL_HELPS[tier] + extra - lean);
			// the sum of the two decides who wins
			const off = Math.abs(more + fewer) * 2 + Math.abs(more - fewer);
			if (off < way.off) way = { care, onStars, off };
		}

	const called = freshNames(mutantNames(randomFrom(hash(names)), size * 3));
	return spend(limit, way.care, way.onStars).map((levels, i) => ({ name: called[i], ...levels }));
}

/** No two of a team share a last name, and there is only one Mack. */
function freshNames(names: string[]): string[] {
	const last = new Set<string>();
	return names.filter((name) => {
		const family = name.split(' ').pop()!;
		return !name.startsWith('Mack ') && !last.has(family) && !!last.add(family);
	});
}
