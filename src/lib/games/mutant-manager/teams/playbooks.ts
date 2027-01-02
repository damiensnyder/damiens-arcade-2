// The playbook a team brings: made from the library to suit how it plays and the Brains it has. The same team, career,
// year and Brains always give the same one.
//
// Opponents draw from every formation there is, some of them turned around, lean on one or two of them, and trade one or
// two for others each year. The player's own team doesn't: its playbook is only written down once it's changed, so it is
// still made the way it was when opponents were plainer (`plainBook`).

import {
	playsFor,
	type LibraryFormation,
	type LibraryPlay,
	type StoredFormation,
	type StoredPlay
} from '../data/index.js';
import type { Levels, TeamSize } from '../parts.js';
import {
	brainsFor,
	clearSnap,
	fromRaw,
	idsOf,
	mirror,
	type Book,
	type Formation,
	type Side
} from '../plays/model.js';
import { drawWeighted, hash, randomFrom, randomFromText, shuffle, type Random } from '../random.js';
import type { RawPlay } from '../sim/play.js';
import type { Tier } from './leagues.js';
import { planOf } from './plans.js';
import {
	DEFENSE_STYLES,
	OFFENSE_STYLES,
	talentOf,
	tendenciesOf,
	type OffenseStyle,
	type Tendencies
} from './tendencies.js';
import { SNAPS, USUAL_HELPS, playersOf } from './worth.js';

interface TeamPlay {
	name: string;
	raw: RawPlay;
	w: number;
	/** In points a snap, where that's known. */
	value?: number;
}
interface TeamFormation {
	name: string;
	w: number;
	plays: TeamPlay[];
	/** Drawn the other way round. */
	turned?: boolean;
}
interface TeamPlays {
	O: TeamFormation[];
	D: TeamFormation[];
}

export interface BookFor {
	team: string;
	/** The career's number. */
	seed: number;
	size: TeamSize;
	tier: Tier;
	/** Each man's. */
	brains: readonly number[];
}
interface OpponentBook extends BookFor {
	year: number;
	/** Who it's for, in their places. */
	men: readonly Levels[];
}
/** Without a year, a plain one. */
type Ask = BookFor & { year?: number; men?: readonly Levels[] };

/** An opponent's. */
export const teamBook = (ask: OpponentBook): Book => toBook(ask);
/** The player's own, and what opponents had at first. */
export const plainBook = (ask: BookFor): Book => toBook(ask);

function toBook(ask: Ask): Book {
	const made = ask.size === 9 ? fromLibrary(ask) : fromPlaybooks(ask);
	const convert = (side: Side) =>
		made[side].map(({ name, w, plays, turned }): Formation => {
			const models = plays.map((p) => ({
				name: p.name,
				w: p.w,
				m: side === 'O' ? clearSnap(fromRaw(side, p.raw)) : fromRaw(side, p.raw)
			}));
			if (!turned) return { name, w, plays: models };
			return {
				name: otherWay(name),
				w,
				plays: models.map((p) => ({ ...p, name: otherWay(p.name), m: mirror(p.m) }))
			};
		});
	return { O: convert('O'), D: convert('D') };
}

/** "Trips right" for "Trips left". */
const otherWay = (name: string) =>
	name.replace(/\b(left|right)\b/gi, (word) => {
		const other = word.toLowerCase() === 'left' ? 'right' : 'left';
		return word[0] === word[0].toUpperCase() ? other[0].toUpperCase() + other.slice(1) : other;
	});

/** Turns about half of a team's formations around, as long as no two have the same name then. */
function turnSome(formations: TeamFormation[], random: Random): TeamFormation[] {
	const names = new Set(formations.map((f) => f.name));
	return formations.map((f) => {
		const name = otherWay(f.name);
		if (random() < 0.5 || (name !== f.name && names.has(name))) return f;
		names.add(name);
		return { ...f, turned: true };
	});
}

/** How many of its formations a team trades for others each year. */
const tradesOf = (count: number) => (count > 4 ? 2 : count > 3 ? 1 : 0);

// ---------- 9v9

const keyOf = (x: { key?: string; name: string }) => x.key ?? x.name;
const thousandths = (v: number) => Math.round(v * 1000) / 1000;
const average = <T>(list: readonly T[], value: (x: T) => number) =>
	list.reduce((sum, x) => sum + value(x), 0) / list.length;

/** Formations that belong to one team, and ones too strange for a team that doesn't ask for them. */
const OWNED = ['The wall', 'Islands', 'The ring', 'Long tail'];
const STRANGE = ['Gate', 'QB wide', 'Tricks', 'Screen', 'Deep line'];
const RUNS = ['in', 'out', 'draw', 'qbrun', 'option'];
const isRun = (p: LibraryPlay) => RUNS.includes(p.kind);

const CONCEPTS: ((p: LibraryPlay) => boolean)[] = [
	(p) => /slant|snag/i.test(keyOf(p)),
	(p) => p.kind === 'cross' || (/cross/i.test(keyOf(p)) && !!p.pass),
	(p) => p.kind === 'deep'
];

type Weights = Record<string, number>;

/** A team's styles added up. The first counts most. */
function blend<K extends string>(
	table: Record<K, { formations: Weights; kinds: Weights }>,
	styles: readonly K[]
): { formations: Weights; kinds: Weights } {
	const formations: Weights = {};
	const kinds: Weights = {};
	styles.forEach((style, i) => {
		const { formations: f, kinds: k } = table[style];
		for (const name in f)
			formations[name] = Math.max(formations[name] ?? 0, f[name] * (i ? 0.6 : 1));
		for (const name in k) kinds[name] = (kinds[name] ?? 0) + k[name] * (i ? 0.5 : 1);
	});
	return { formations, kinds };
}

/** How a team plays, and then what suits its lineup. */
const stylesOf = ({ offense }: Tendencies, plan: { style: OffenseStyle } | null): OffenseStyle[] =>
	!plan || offense.includes(plan.style) ? offense : [...offense, plan.style];

function fromLibrary(ask: Ask): TeamPlays {
	const { team, seed, tier, brains, year, men } = ask;
	const t = tendenciesOf(team);
	const library = playsFor(9).library!;
	const plain = year === undefined;
	const [offenses, defenses] = [library.offense, library.defense].map((side) =>
		side.filter((f) => !plain || !f.later)
	);
	const random = randomFromText(`${seed}|${team}`);
	/** So that a formation has the same plays every year. */
	const diceFor = (name: string) => (plain ? random : randomFromText(`${seed}|${team}|${name}`));
	/** The version of a play the team has the Brains for. */
	const version = (p: LibraryPlay): RawPlay | null => {
		if (p.brains.every((n, i) => n <= brains[i])) return p.raw;
		return p.simple?.brains.every((n, i) => n <= brains[i]) ? p.simple.raw : null;
	};
	const players = men ? playersOf(men, 9, tier) : null;
	/** How much better or worse than usual a play goes with the men a team has, by who it's for. */
	const suits = (p: LibraryPlay) =>
		p.star && players ? players.carries[p.star - 1] + (p.throws ? players.throws : 0) : 0;
	const worthOf = (p: LibraryPlay) =>
		Math.max(-0.16, Math.min(0.12, (plain ? p.value : (p.now ?? p.value))[tier] ?? -0.16)) +
		suits(p);
	const inGames = (p: LibraryPlay) => worthOf(p) + (BETTER[p.kind] ?? 0);
	const quality = (p: LibraryPlay, much = 1) =>
		Math.exp((plain ? worthOf(p) * 11 : Math.max(-0.25, Math.min(0.25, worthOf(p))) * 6) * much);

	const plan = plain ? null : planOf(team, seed);
	const offense = blend(OFFENSE_STYLES, stylesOf(t, plan));
	const defense = blend(DEFENSE_STYLES, [t.defense]);
	const stars = t.oneStar
		? drawWeighted([1, 2, 3, 4], 1, (n) => [0, 1, 2, 2, 3][n], random)
		: t.stars;
	const concept = t.oneConcept ? CONCEPTS[Math.floor(random() * CONCEPTS.length)] : null;
	Object.assign(offense.kinds, t.kinds);
	Object.assign(defense.kinds, t.defenseKinds);
	for (const name of t.likes ?? [])
		offense.formations[name] = Math.max(6, (offense.formations[name] ?? 0) * 1.6);
	const must = new Set([...(t.must ?? []), ...(t.mustDefense ?? [])]);
	const isMust = (f: LibraryFormation, p: LibraryPlay) => must.has(`${keyOf(f)}/${keyOf(p)}`);

	const offenseTaste = (p: LibraryPlay) =>
		(offense.kinds[p.kind] ?? 0) *
		quality(p) *
		(!stars || stars.includes(p.star!) ? 1 : t.oneStar ? 0.06 : 0.2) *
		(plan?.calls(p.star) ?? 1) *
		(t.throwers && p.throws! > 1 ? 5 : 1) *
		(t.simple ? Math.pow(0.6, p.brains.reduce((a, b) => a + b, 0) - 14) : 1);
	const defenseTaste = (p: LibraryPlay) => {
		const kinds = p.kind.split(',');
		if (t.onlyKind && !kinds.includes(t.onlyKind)) return 0;
		const weights = kinds.map((k) => defense.kinds[k] ?? 0);
		const own = t.defenseKinds?.[p.kind];
		return (own || Math.max(...weights) * 0.7 + average(weights, (w) => w) * 0.3) * quality(p);
	};

	/**
	 * Some of a formation's plays. Something from each half of the call sheet comes first, so that the formation doesn't
	 * give the play away, and then the rest by taste.
	 */
	const pickPlays = (
		f: LibraryFormation,
		count: number,
		taste: (p: LibraryPlay) => number,
		halves: ((p: LibraryPlay) => boolean)[],
		share: boolean
	): TeamPlay[] => {
		const random = diceFor(keyOf(f));
		const known = f.plays.filter(version);
		const tastes = new Map(known.map((p) => [p, taste(p)]));
		const top = Math.max(...tastes.values(), 0);
		if (!top) return [];
		const weight = (p: LibraryPlay) => tastes.get(p) || top;
		const fine = known.filter((p) => isMust(f, p) || tastes.get(p)! > top * 0.035);
		const picked = fine.filter((p) => isMust(f, p));
		const rest = () => fine.filter((p) => !picked.includes(p));
		for (const half of halves) {
			const wanted = Math.min(2, Math.floor(count / 3)) - picked.filter(half).length;
			picked.push(...drawWeighted(rest().filter(half), Math.max(0, wanted), weight, random));
		}
		if (share) {
			const seen: Record<number, number> = {};
			while (picked.length < count) {
				const less = (p: LibraryPlay) => weight(p) * Math.pow(0.35, seen[p.star!] ?? 0);
				const [p] = drawWeighted(rest(), 1, less, random);
				if (!p) break;
				seen[p.star!] = (seen[p.star!] ?? 0) + 1;
				picked.push(p);
			}
		}
		picked.push(...drawWeighted(rest(), count - picked.length, weight, random));
		const plays = fine.filter((p) => picked.includes(p)).slice(0, Math.max(count, 1));
		const total = plays.reduce((sum, p) => sum + weight(p), 0);
		return plays.map((p) => ({
			name: p.name,
			raw: version(p)!,
			w: thousandths(weight(p) / total),
			value: inGames(p)
		}));
	};

	const makeSide = (
		from: LibraryFormation[],
		likes: Weights,
		count: number,
		size: number,
		taste: (p: LibraryPlay) => number,
		halves: ((p: LibraryPlay) => boolean)[],
		only: string[] | undefined,
		share = false
	): TeamFormation[] => {
		const allowed = (f: LibraryFormation) =>
			only ? only.includes(keyOf(f)) : !OWNED.includes(keyOf(f));
		const appeal = (f: LibraryFormation) => {
			const known = f.plays.filter(version);
			if (!allowed(f) || !known.length) return 0;
			const enough = Math.min(1, known.filter((p) => taste(p) > 0).length / Math.min(size, 6));
			const strange = STRANGE.includes(keyOf(f));
			const liked = only
				? 1
				: likes[keyOf(f)] || (plain ? (strange ? 0.03 : 0.25) : strange ? 0.15 : 0.5);
			return liked * enough * average(known, (p) => quality(p, 0.6));
		};
		const first = from.filter((f) => allowed(f) && f.plays.some((p) => isMust(f, p)));
		const others = from.filter((f) => !first.includes(f));
		const trades = plain ? 0 : Math.min(tradesOf(count), count - first.length);
		const kept = [...first, ...drawWeighted(others, count - first.length - trades, appeal, random)];
		const traded = drawWeighted(
			others.filter((f) => !kept.includes(f)),
			trades,
			appeal,
			randomFromText(`${seed}|${team}|${year}`)
		);
		const made = [...kept, ...traded]
			.map((f) => ({
				name: f.name,
				plays: pickPlays(f, size, taste, halves, share),
				w: plain
					? (likes[keyOf(f)] || 1) * (0.7 + random() * 0.6)
					: Math.sqrt(likes[keyOf(f)] || 1) * (0.4 + diceFor(`${keyOf(f)}|${year}`)() * 1.8)
			}))
			.filter((f) => f.plays.length);
		const total = made.reduce((sum, f) => sum + f.w, 0);
		return made.sort((a, b) => b.w - a.w).map((f) => ({ ...f, w: thousandths(f.w / total) }));
	};

	/** One idea from many formations. */
	const makeConcept = (fits: (p: LibraryPlay) => boolean): TeamFormation[] => {
		const good = (p: LibraryPlay) => fits(p) && !!version(p);
		const having = (fewest: number) =>
			offenses.filter((f) => !OWNED.includes(keyOf(f)) && f.plays.filter(good).length >= fewest);
		const several = plain ? [] : having(2);
		const from = several.length > 7 ? several : having(1);
		const count = 6 + Math.floor(random() * 3);
		const appeal = (f: LibraryFormation) => average(f.plays.filter(good), (p) => quality(p));
		return drawWeighted(from, count, appeal, random).map((f, _, all) => {
			const plays = f.plays.filter(good).slice(0, plain ? 2 : 3);
			return {
				name: f.name,
				w: thousandths(1 / all.length),
				plays: plays.map((p) => ({
					name: p.name,
					raw: version(p)!,
					w: 1 / plays.length,
					value: inGames(p)
				}))
			};
		});
	};

	const O = concept
		? makeConcept(concept)
		: makeSide(
				offenses,
				offense.formations,
				t.formations || 4 + Math.floor(random() * 2),
				t.plays || 9,
				offenseTaste,
				[isRun, (p) => !isRun(p)],
				t.only,
				t.spreadsBall
			);
	const D = makeSide(
		defenses,
		defense.formations,
		t.defenses || 3 + Math.floor(random() * 2),
		t.defensePlays || 9,
		defenseTaste,
		// enough against the run and enough against the pass, whatever the taste
		t.onlyKind ? [] : [(p) => /run|blitz/.test(p.kind), (p) => /cover|zone|man/.test(p.kind)],
		t.onlyDefense
	);
	if (!players) return { O, D };
	return { O: turnSome(evenOut(O, players, ask), random), D };
}

/** How much better or worse the kinds of play do in whole games than one at a time, in points a snap. */
const BETTER: Record<string, number> = {
	in: 0.08,
	out: 0.05,
	draw: -0.1,
	qbrun: -0.1,
	option: -0.06,
	quick: -0.04,
	pa: -0.03
};
/** What an opponent's offense is worth by tier in points a snap, when its lineup is as good as usual without the ball. */
const USUAL = [0.038, 0.036, 0.04];
/** And how much of a formation any one play may be, so that seeing it doesn't give the play away. */
const MOST = 0.3;
/** How much the value of a play may count in how often it's called. */
const COUNTS = Array.from({ length: 15 }, (_, i) => i - 2);

/** Makes up for what a lineup brings without the ball by how well the plays are called. */
function evenOut(
	formations: TeamFormation[],
	{ helps }: { helps: number },
	{ team, seed, size, tier }: Ask
): TeamFormation[] {
	const better = talentOf(team, tier) + planOf(team, seed).talent;
	const missing = USUAL_HELPS[tier] + better - helps;
	return callBetter(formations, USUAL[tier] + missing / SNAPS[size]);
}

/** Calls a playbook's better plays as often as it takes for the offense to be worth this much, in points a snap. */
function callBetter(formations: TeamFormation[], wanted: number): TeamFormation[] {
	let best: TeamFormation[] = [];
	let off = Infinity;
	for (const much of COUNTS) {
		const better = formations.map((f) => {
			const plays = sharesOf(f.plays, (p) => p.w * Math.exp(much * p.value!));
			const worth = plays.reduce((sum, p) => sum + p.w * p.value!, 0);
			return { ...f, plays, worth, w: f.w * Math.exp(much * worth) };
		});
		const total = better.reduce((sum, f) => sum + f.w, 0);
		const worth = better.reduce((sum, f) => sum + f.w * f.worth, 0) / total;
		if (Math.abs(worth - wanted) >= off) continue;
		off = Math.abs(worth - wanted);
		best = better.map(({ name, plays, w }) => ({
			name,
			plays,
			w: Math.max(0.002, thousandths(w / total))
		}));
	}
	return best.sort((a, b) => b.w - a.w);
}

/** The plays weighed another way, and none of them too much. */
function sharesOf(plays: TeamPlay[], weight: (p: TeamPlay) => number): TeamPlay[] {
	let shares = plays.map(weight);
	for (let i = 0; i < 4; i++) {
		const total = shares.reduce((sum, w) => sum + w, 0);
		shares = shares.map((w) => Math.min(w / total, Math.max(MOST, 1 / plays.length)));
	}
	const total = shares.reduce((sum, w) => sum + w, 0);
	return plays.map((p, i) => ({ ...p, w: Math.max(0.002, thousandths(shares[i] / total)) }));
}

// ---------- 7v7 and 11v11 have no library, so a team gets a set of formations picked for this career

const needs = new WeakMap<RawPlay, number[]>();

function brainsOfRaw(side: Side, raw: RawPlay): number[] {
	let need = needs.get(raw);
	if (!need) {
		const m = fromRaw(side, raw);
		needs.set(raw, (need = idsOf(m).map((id) => brainsFor(m.players[id].steps))));
	}
	return need;
}

/** The runner, or the first man the passer looks at, counted from 0, and whether it's a pass. */
function whoGets({ ball = 'p1', players }: RawPlay): { man: number; passes: boolean } {
	const steps = JSON.stringify(players[ball].steps);
	const [, how, to] = /"(handoff|pitch|pass) (p\d+)/.exec(steps) ?? [];
	return { man: Number((to ?? ball).slice(1)) - 1, passes: how === 'pass' };
}

/** The formations of 9v9 that these are like, for what a team's style makes of them. */
const LIKE: Record<string, string> = {
	Gun: 'Spread',
	'Spread gun': 'Spread',
	Trips: 'Trips right',
	Twins: 'Twins right',
	'I formation': 'I form',
	'Single back': 'Ace',
	Power: 'Heavy',
	Pistol: 'Pistol wing',
	Convoy: 'Wide bunch',
	'Direct snap': 'QB wide',
	'QB out wide': 'QB wide'
};

function fromPlaybooks(ask: Ask): TeamPlays {
	const { team, seed, size, tier, brains, year, men } = ask;
	const plain = year === undefined;
	const { books, later } = playsFor(size);
	const [main, more] = books.map((b) => b.book);
	const random: Random = randomFromText(`${seed}|${team}`);
	const players = men ? playersOf(men, size, tier) : null;
	const valueOf = ({ raw, now }: StoredPlay) => {
		const { man, passes } = whoGets(raw);
		const better = players!.carries[man] + (passes ? players!.throws : 0);
		return (now?.[tier] ?? 0) + better;
	};
	const choose = (side: Side, all: StoredFormation[], count: number): StoredFormation[] => {
		const dice = randomFrom(hash(team + seed + side));
		if (plain || side === 'D') return shuffle(all, dice).slice(0, count);
		const { formations: likes } = blend(
			OFFENSE_STYLES,
			stylesOf(tendenciesOf(team), planOf(team, seed))
		);
		const appeal = (f: StoredFormation) => likes[LIKE[keyOf(f)] ?? keyOf(f)] ?? 0.5;
		const kept = drawWeighted(all, count - tradesOf(count), appeal, dice);
		const others = all.filter((f) => !kept.includes(f));
		const thisYear = randomFromText(`${seed}|${team}|${year}`);
		return [...kept, ...drawWeighted(others, tradesOf(count), appeal, thisYear)];
	};
	const weighed = (side: Side, plays: StoredPlay[]): TeamPlay[] => {
		const usual = plays.map((p) => ({ name: p.name, raw: p.raw, w: 0.5 + random() }));
		if (side === 'D' || !players) return usual;
		const known = usual.map((p, i) => ({ ...p, value: valueOf(plays[i]) }));
		return sharesOf(known, (p) => p.w * Math.exp(Math.max(-0.25, Math.min(0.25, p.value!)) * 6));
	};
	const pick = (side: Side, count: number): TeamFormation[] => {
		const [a, b]: StoredFormation[][] =
			side === 'O' ? [main.offense, more.offense] : [main.defense, more.defense];
		const all = a.map((f, i) => ({ ...f, plays: [...f.plays, ...(b[i]?.plays ?? [])] }));
		if (!plain && later) all.push(...(side === 'O' ? later.offense : later.defense));
		return choose(side, all, count)
			.map((f) => {
				const w = plain || side === 'D' ? 0.6 + random() * 0.8 : 0.4 + random() * 1.8;
				const known = f.plays.filter((p) =>
					brainsOfRaw(side, p.raw).every((v, i) => v <= brains[i])
				);
				const plays = shuffle(known, randomFrom(hash(team + keyOf(f) + seed))).slice(0, 9);
				return { name: f.name, w, plays: weighed(side, plays) };
			})
			.filter((f) => f.plays.length);
	};
	const O = pick('O', plain ? 5 : 4);
	const D = pick('D', 4);
	return { O: players ? turnSome(evenOut(O, players, ask), random) : O, D };
}
