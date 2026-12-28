// What the play editor and changes at the line need to know about a play. Like the rest of plays/, nothing here draws.

import { FIELD_WIDTH, type Levels, type Part, type TeamSize } from '../parts.js';
import type { PlayerId } from '../sim/play.js';
import {
	fromLeft,
	idsOf,
	maxX,
	round1,
	sizeOf,
	spotOf,
	type BlockStep,
	type ManStep,
	type PlacedMan,
	type PlayModel,
	type Side,
	type Spot,
	type Step,
	type Target
} from './model.js';

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const numberOf = (id: PlayerId) => +id.slice(1);
export const half = (v: number) => Math.round(v * 2) / 2;

// ---------- finding a step. A path is the step's place in its list, with "then" or "else" on the way into an option

export type Path = (number | 'then' | 'else')[];

export function listAt(steps: Step[], path: Path): Step[] | null {
	let list: Step[] = steps;
	for (let i = 0; i < path.length; i += 2) {
		const step = list[path[i] as number];
		if (step?.k !== 'option') return null;
		list = step[path[i + 1] as 'then' | 'else'];
	}
	return list;
}

export function stepAt(steps: Step[], path: Path): Step | null {
	return listAt(steps, path.slice(0, -1))?.[path.at(-1) as number] ?? null;
}

/** Where a man is when he gets to a step, and where he came from. */
export function whereAt(
	man: PlacedMan,
	path: Path,
	offense: PlayModel | null
): { at: Spot; before: Spot | null } {
	let at = spotOf(man, offense);
	let before: Spot | null = null;
	let list = man.steps;
	for (let depth = 0; depth < path.length; depth += 2) {
		for (const s of list.slice(0, path[depth] as number)) {
			if ((s.k !== 'route' && s.k !== 'move') || !s.pts.length) continue;
			before = s.pts.at(-2) ?? at;
			at = s.pts.at(-1)!;
		}
		const step = list[path[depth] as number];
		if (depth + 1 < path.length && step?.k === 'option')
			list = step[path[depth + 1] as 'then' | 'else'];
	}
	return { at, before };
}

// ---------- changes at the line

/** Each change at the line takes this many of the Brains a man's script leaves over. */
export const CHANGE_COST = 2;

/** How many steps or reads differ. The two have the same steps, since none can be added at the line. */
export function changesBetween(before: readonly Step[], after: readonly Step[]): number {
	let n = 0;
	before.forEach((a, i) => {
		const b = after[i];
		if (!b) return;
		if (a.k === 'pass' && b.k === 'pass') {
			const sorted = (s: typeof a) => s.reads.map((r) => JSON.stringify(r)).sort();
			let reads = 0;
			// putting the same reads in another order is one change
			if (same(sorted(a), sorted(b))) reads = same(a.reads, b.reads) ? 0 : 1;
			else a.reads.forEach((r, j) => (reads += b.reads[j] && !same(r, b.reads[j]) ? 1 : 0));
			n += reads || (a.reads.length !== b.reads.length || a.any !== b.any ? 1 : 0);
		} else if (a.k === 'option' && b.k === 'option') {
			const own = (s: typeof a) => [s.who, s.pick, s.frame, s.region];
			n += same(own(a), own(b)) ? 0 : 1;
			n += changesBetween(a.then, b.then) + changesBetween(a.else, b.else);
		} else n += same(a, b) ? 0 : 1;
	});
	return n;
}

// ---------- who a step is about

/** Who a man lined up like this counts when he passes receivers off: not the passer, nor anyone right by the ball. */
export function counted(offense: PlayModel): [PlayerId, Spot][] {
	const others = fromLeft(offense).filter(([id]) => id !== offense.ball);
	const away = others.filter(([, [x, y]]) => Math.abs(x) > 4 || y < -2);
	return away.length ? away : others;
}

/** The man a defender covers. */
export function targetOf(t: ManStep, offense: PlayModel): PlayerId | null {
	if (t.by === 'ball') return offense.ball!;
	if (t.by === 'point' && t.pt) return nearest(fromLeft(offense), t.pt);
	const list = t.sw ? counted(offense) : fromLeft(offense);
	const n = t.sw ? Math.min(t.n, list.length) : t.n;
	if (t.by === 'left') return list[n - 1]?.[0] ?? null;
	if (t.by === 'right') return list[list.length - n]?.[0] ?? null;
	return null;
}

export function nearest(men: readonly [PlayerId, Spot][], to: Spot): PlayerId {
	return men.reduce((best, m) => (apart(m[1], to) < apart(best[1], to) ? m : best))[0];
}

/** Receivers are counted from the nearer sideline. */
export function aimAt(id: PlayerId, offense: PlayModel): Target {
	const men = fromLeft(offense);
	const i = men.findIndex((m) => m[0] === id);
	return i < (men.length + 1) / 2
		? { by: 'left', n: i + 1, pt: null }
		: { by: 'right', n: men.length - i, pt: null };
}

/**
 * The same for a man who passes receivers off. One who isn't counted gets a plain assignment, or with `close` the
 * counted man closest to him.
 */
export function aimCounting(
	id: PlayerId,
	offense: PlayModel,
	close = false
): Target & { sw?: boolean } {
	const men = counted(offense);
	const of = men.findIndex((m) => m[0] === id);
	if (of < 0 && !close) return { sw: false, ...aimAt(id, offense) };
	const by = of < 0 ? nearest(men, offense.players[id].align) : id;
	const i = men.findIndex((m) => m[0] === by);
	const right = men.length - 1 - i;
	const MOST = 5;
	return i <= right
		? { by: 'left', n: Math.min(MOST, i + 1), pt: null }
		: { by: 'right', n: Math.min(MOST, right + 1), pt: null };
}

/** Where the defender stands who a blocker is given by count, left or right of the center. */
export function countedDefender(
	step: BlockStep,
	offense: PlayModel,
	defense: PlayModel,
	from: Spot
): Spot | null {
	const center = idsOf(offense)
		.map((id) => offense.players[id].align)
		.find(([x, y]) => Math.abs(x) < 0.5 && y <= -0.4 && y >= -1.05);
	const middle = center?.[0] ?? 0;
	const men = idsOf(defense).map((id) => spotOf(defense.players[id], offense));
	const front = men
		.filter((q) => q[1] <= 3)
		.map((q): [number, Spot] => [q[0] - middle, q])
		.sort((a, b) => a[0] - b[0]);
	// the man over the center is the first to the right
	const n = +step.at.slice(1) - 1;
	const found =
		step.at === 'C'
			? front.filter(([x]) => Math.abs(x) <= 0.5).sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]))[0]
			: step.at[0] === 'L'
				? front.filter(([x]) => x < -0.5).reverse()[n]
				: front.filter(([x]) => x >= -0.5)[n];
	if (found && apart(found[1], from) <= 5) return found[1];
	const near = men.filter((q) => q[1] <= 6 && Math.abs(q[0] - from[0]) <= 5);
	return near.sort((a, b) => apart(a, from) - apart(b, from))[0] ?? null;
}

// ---------- changing a play

/** Only the last route of a script goes on, and nothing comes after an option. */
export function tidy(steps: Step[]): void {
	const option = steps.findIndex((s) => s.k === 'option');
	if (option >= 0) steps.length = option + 1;
	steps.forEach((s, i) => {
		if (s.k === 'route' && i < steps.length - 1) s.end = 'next';
		if (s.k === 'option') {
			tidy(s.then);
			tidy(s.else);
		}
	});
}

/** Moves everything a man does along with him. */
export function shiftSteps(steps: Step[], dx: number, dy: number, size: TeamSize): void {
	const max = Math.max(21, maxX(size));
	for (const s of steps) {
		if (s.k === 'block' && s.pt) s.pt = [round1(s.pt[0] + dx), round1(s.pt[1] + dy)];
		if (s.k === 'route' || s.k === 'move')
			s.pts = s.pts.map(([x, y]) => [round1(clamp(x + dx, -max, max)), round1(y + dy)]);
		if (s.k === 'option') {
			if (s.region && s.frame === 'field') s.region = shiftArea(s.region, dx, dy);
			shiftSteps(s.then, dx, dy, size);
			shiftSteps(s.else, dx, dy, size);
		}
	}
}

export const shiftArea = <T extends { x0: number; x1: number; y0: number; y1: number }>(
	{ x0, x1, y0, y1 }: T,
	dx: number,
	dy: number
) => ({ x0: x0 + dx, x1: x1 + dx, y0: y0 + dy, y1: y1 + dy });

/** The closest place a man may line up. */
export function legalSpot(side: Side, [x, y]: Spot, size: TeamSize): Spot {
	const at = clamp(half(x), -maxX(size), maxX(size));
	return [at, side === 'O' ? clamp(half(y), -10, -0.5) : clamp(half(y), 1, 26)];
}

// ---------- a new play

type Role = 'qb' | 'c' | 'ol' | 'rb' | 'wr' | 'te' | 'dl' | 'lb' | 'cb' | 's';
type Lineup = [Role, Spot[]][];

const LINEUPS: Record<Side, Record<TeamSize, Lineup>> = {
	O: {
		7: [
			['qb', [[0, -4.5]]],
			['c', [[0, -1]]],
			['ol', [[-1.5, -1], [1.5, -1]]], // prettier-ignore
			['rb', [[-2, -5.5]]],
			['wr', [[-11.5, -1], [11.5, -1.5]]] // prettier-ignore
		],
		9: [
			['qb', [[0, -4.5]]],
			['c', [[0, -1]]],
			['ol', [[-1.5, -1], [1.5, -1], [3, -1]]], // prettier-ignore
			['rb', [[-2, -6]]],
			['wr', [[-13.5, -1], [13.5, -1.5]]], // prettier-ignore
			['te', [[-3, -1]]]
		],
		11: [
			['qb', [[0, -4.5]]],
			['c', [[0, -1]]],
			['ol', [[-1.5, -1], [1.5, -1], [-3, -1], [3, -1]]], // prettier-ignore
			['rb', [[-2, -6]]],
			['wr', [[-16.5, -1], [16.5, -1.5], [-9.5, -1.5]]], // prettier-ignore
			['te', [[4.5, -1]]]
		]
	},
	D: {
		7: [
			['dl', [[-1, 1], [1, 1]]], // prettier-ignore
			['lb', [[-3.5, 4], [3.5, 4]]], // prettier-ignore
			['cb', [[-11.5, 5], [11.5, 5]]], // prettier-ignore
			['s', [[0, 11]]]
		],
		9: [
			['dl', [[-2, 1], [0, 1], [2, 1]]], // prettier-ignore
			['lb', [[-3, 4.5], [3, 4.5]]], // prettier-ignore
			['cb', [[-13.5, 5], [13.5, 5]]], // prettier-ignore
			['s', [[-6, 11], [6, 11]]] // prettier-ignore
		],
		11: [
			['dl', [[-4, 1], [-1.5, 1], [1.5, 1], [4, 1]]], // prettier-ignore
			['lb', [[-5, 4.5], [0, 4.5], [5, 4.5]]], // prettier-ignore
			['cb', [[-16.5, 5], [16.5, 5]]], // prettier-ignore
			['s', [[-7, 12], [7, 12]]] // prettier-ignore
		]
	}
};

/** What each spot needs, for deciding who goes where. */
const NEEDS: Record<Role, Partial<Levels>> = {
	qb: { arms: 2, brains: 0.8, eyes: 0.5 },
	c: { abs: 1.5, pecs: 0.3 },
	ol: { abs: 1.5, pecs: 0.3 },
	rb: { hips: 1.1, legs: 0.7, feet: 0.5, abs: 0.2 },
	wr: { legs: 1, hands: 1.1, feet: 0.4 },
	te: { hands: 0.9, abs: 0.9 },
	dl: { abs: 1.2, pecs: 0.7 },
	lb: { pecs: 1.2, abs: 0.3, legs: 0.3 },
	cb: { legs: 0.9, feet: 0.7, eyes: 0.5, hands: 0.2 },
	s: { legs: 0.6, eyes: 0.7, pecs: 0.5, hands: 0.3 }
};

/** Everyone where his body says he should play, and nobody told what to do yet. */
export function ordinaryLineup(side: Side, team: readonly Levels[]): PlayModel {
	const size = team.length as TeamSize;
	const spots = LINEUPS[side][size].flatMap(([role, list]) => list.map((at) => ({ role, at })));
	const fit = (man: number, role: Role) =>
		(Object.entries(NEEDS[role]) as [Part, number][]).reduce(
			(sum, [part, weight]) => sum + weight * team[man][part],
			0
		);
	// start in order, then trade places as long as a trade makes the lineup better
	const who = spots.map((_, i) => i);
	const total = (a: number, b: number) => fit(who[a], spots[a].role) + fit(who[b], spots[b].role);
	for (let better = true, round = 0; better && round < 60; round++) {
		better = false;
		for (let a = 0; a < who.length; a++)
			for (let b = a + 1; b < who.length; b++) {
				const before = total(a, b);
				[who[a], who[b]] = [who[b], who[a]];
				if (total(a, b) > before + 1e-6) better = true;
				else [who[a], who[b]] = [who[b], who[a]];
			}
	}
	const players: PlayModel['players'] = {};
	team.forEach((_, man) => {
		const [x, y] = spots[who.indexOf(man)].at;
		players[`p${man + 1}`] = { align: [x, y], steps: [] };
	});
	return side === 'O' ? { ball: `p${who[0] + 1}`, players } : { players };
}

/** The same lineup with every script empty. */
export function emptied(m: PlayModel): PlayModel {
	const players: PlayModel['players'] = {};
	for (const id of idsOf(m)) players[id] = { ...structuredClone(m.players[id]), steps: [] };
	return { ...m, players };
}

export const halfWidth = (m: PlayModel) => FIELD_WIDTH[sizeOf(m)] / 2;
