// The playbook a team brings: made from the library to suit how it plays and the Brains it has. The same team, career
// and Brains always give the same one.

import {
	playsFor,
	type LibraryFormation,
	type LibraryPlay,
	type StoredFormation
} from '../data/index.js';
import type { TeamSize } from '../parts.js';
import { brainsFor, clearSnap, fromRaw, idsOf, type Book, type Side } from '../plays/model.js';
import { drawWeighted, hash, randomFrom, randomFromText, shuffle, type Random } from '../random.js';
import type { RawPlay } from '../sim/play.js';
import type { Tier } from './leagues.js';
import { DEFENSE_STYLES, OFFENSE_STYLES, tendenciesOf } from './tendencies.js';

interface TeamPlay {
	name: string;
	raw: RawPlay;
	w: number;
}
interface TeamFormation {
	name: string;
	w: number;
	plays: TeamPlay[];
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

export function teamBook(ask: BookFor): Book {
	const made = ask.size === 9 ? fromLibrary(ask) : fromPlaybooks(ask);
	const convert = (side: Side) =>
		made[side].map((f) => ({
			name: f.name,
			w: f.w,
			plays: f.plays.map((p) => ({
				name: p.name,
				w: p.w,
				m: side === 'O' ? clearSnap(fromRaw(side, p.raw)) : fromRaw(side, p.raw)
			}))
		}));
	return { O: convert('O'), D: convert('D') };
}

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

function fromLibrary({ team, seed, tier, brains }: BookFor): TeamPlays {
	const t = tendenciesOf(team);
	const library = playsFor(9).library!;
	const random = randomFromText(`${seed}|${team}`);
	/** The version of a play the team has the Brains for. */
	const version = (p: LibraryPlay): RawPlay | null => {
		if (p.brains.every((n, i) => n <= brains[i])) return p.raw;
		return p.simple?.brains.every((n, i) => n <= brains[i]) ? p.simple.raw : null;
	};
	const quality = (p: LibraryPlay, much = 1) =>
		Math.exp(Math.max(-0.16, Math.min(0.12, p.value[tier] ?? -0.16)) * 11 * much);

	const offense = blend(OFFENSE_STYLES, t.offense);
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
			w: thousandths(weight(p) / total)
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
			const liked = only ? 1 : likes[keyOf(f)] || (STRANGE.includes(keyOf(f)) ? 0.03 : 0.25);
			return liked * enough * average(known, (p) => quality(p, 0.6));
		};
		const first = from.filter((f) => allowed(f) && f.plays.some((p) => isMust(f, p)));
		const others = from.filter((f) => !first.includes(f));
		const made = [...first, ...drawWeighted(others, count - first.length, appeal, random)]
			.map((f) => ({
				name: f.name,
				plays: pickPlays(f, size, taste, halves, share),
				w: (likes[keyOf(f)] || 1) * (0.7 + random() * 0.6)
			}))
			.filter((f) => f.plays.length);
		const total = made.reduce((sum, f) => sum + f.w, 0);
		return made.sort((a, b) => b.w - a.w).map((f) => ({ ...f, w: thousandths(f.w / total) }));
	};

	/** One idea from many formations. */
	const makeConcept = (fits: (p: LibraryPlay) => boolean): TeamFormation[] => {
		const good = (p: LibraryPlay) => fits(p) && !!version(p);
		const from = library.offense.filter((f) => !OWNED.includes(keyOf(f)) && f.plays.some(good));
		const count = 6 + Math.floor(random() * 3);
		const appeal = (f: LibraryFormation) => average(f.plays.filter(good), (p) => quality(p));
		return drawWeighted(from, count, appeal, random).map((f, _, all) => {
			const plays = f.plays.filter(good).slice(0, 2);
			return {
				name: f.name,
				w: thousandths(1 / all.length),
				plays: plays.map((p) => ({ name: p.name, raw: version(p)!, w: 1 / plays.length }))
			};
		});
	};

	const O = concept
		? makeConcept(concept)
		: makeSide(
				library.offense,
				offense.formations,
				t.formations || 4 + Math.floor(random() * 2),
				t.plays || 9,
				offenseTaste,
				[isRun, (p) => !isRun(p)],
				t.only,
				t.spreadsBall
			);
	const D = makeSide(
		library.defense,
		defense.formations,
		t.defenses || 3 + Math.floor(random() * 2),
		t.defensePlays || 9,
		defenseTaste,
		// enough against the run and enough against the pass, whatever the taste
		t.onlyKind ? [] : [(p) => /run|blitz/.test(p.kind), (p) => /cover|zone|man/.test(p.kind)],
		t.onlyDefense
	);
	return { O, D };
}

// ---------- 7v7 and 11v11 have no styles yet, so a team gets a set of formations picked for this career

const needs = new WeakMap<RawPlay, number[]>();

function brainsOfRaw(side: Side, raw: RawPlay): number[] {
	let need = needs.get(raw);
	if (!need) {
		const m = fromRaw(side, raw);
		needs.set(raw, (need = idsOf(m).map((id) => brainsFor(m.players[id].steps))));
	}
	return need;
}

function fromPlaybooks({ team, seed, size, brains }: BookFor): TeamPlays {
	const [main, more] = playsFor(size).books.map((b) => b.book);
	const random: Random = randomFromText(`${seed}|${team}`);
	const pick = (side: Side, count: number): TeamFormation[] => {
		const [a, b]: StoredFormation[][] =
			side === 'O' ? [main.offense, more.offense] : [main.defense, more.defense];
		const all = a.map((f, i) => ({ ...f, plays: [...f.plays, ...(b[i]?.plays ?? [])] }));
		return shuffle(all, randomFrom(hash(team + seed + side)))
			.slice(0, count)
			.map((f) => {
				const w = 0.6 + random() * 0.8;
				const known = f.plays.filter((p) =>
					brainsOfRaw(side, p.raw).every((v, i) => v <= brains[i])
				);
				const plays = shuffle(known, randomFrom(hash(team + keyOf(f) + seed))).slice(0, 9);
				return { name: f.name, w, plays: plays.map((p) => ({ ...p, w: 0.5 + random() })) };
			})
			.filter((f) => f.plays.length);
	};
	return { O: pick('O', 5), D: pick('D', 4) };
}
