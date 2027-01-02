// A play the way the editor and playbook files hold it. The simulator runs the shorter text form (sim/play.ts), and
// `fromRaw` and `toRaw` go between the two. The field names here are those of exported playbooks, so they stay as they are.

import { FIELD_WIDTH, type TeamSize } from '../parts.js';
import { keepSides, spaceOut, type Over } from '../sim/spots.js';
import type { PlayerId, RawAlign, RawPlay, RawPlayer, RawStep } from '../sim/play.js';

export type Side = 'O' | 'D';
export type Spot = [x: number, y: number];
export interface Area {
	x0: number;
	x1: number;
	y0: number;
	y1: number;
}
/** Sides of an area that go on to the edge of the field. */
export interface Open {
	l?: boolean;
	r?: boolean;
	d?: boolean;
	u?: boolean;
}

export type RouteStep = {
	k: 'route';
	pts: Spot[];
	/** What he does after the last point: keep running, sit down, find open space, or go on to the next step. */
	end: 'go' | 'sit' | 'open' | 'next';
	dir: 'auto' | number;
};
export type MoveStep = { k: 'move'; pts: Spot[] };
export type BlockStep = {
	k: 'block';
	how: 'way' | 'spot' | 'count' | 'lead';
	/** Degrees, counterclockwise from the offense's right. */
	dir: number;
	pt: Spot | null;
	at: string;
	to: PlayerId | '';
	mode: 'push' | 'guard' | 'chip';
};
export type Read = {
	to: PlayerId;
	cond: 'open' | 'pressured' | 'clear' | 'always';
	region: Area | null;
	open: Open;
};
export type PassStep = { k: 'pass'; reads: Read[]; any: boolean };
export type HandoffStep = { k: 'handoff'; to: PlayerId | null; fake: boolean };
export type TakeStep = { k: 'take'; here: boolean };
export type OptionStep = {
	k: 'option';
	who: 'nearest' | 'any';
	region: Area | null;
	open: Open;
	frame: 'field' | 'me';
	then: Step[];
	else: Step[];
	/** Settled before the snap: he takes this branch. */
	pick?: 'then' | 'else';
};
export type WaitStep = { k: 'wait'; t: number };
export type Leverage = '' | 'inside' | 'outside';
export type Depth = 'press' | 'under' | 'off';
export type Target = { by: 'left' | 'right' | 'point' | 'ball' | null; n: number; pt: Spot | null };
export type ManStep = Target & {
	k: 'man';
	lev: Leverage;
	depth: Depth;
	run: boolean;
	/** Stays on whoever is that many from the side, and passes a man off once he has crossed another. */
	sw?: boolean;
};
export type ZoneStep = {
	k: 'zone';
	box: Area | null;
	open: Open;
	mode: 'follow' | 'hold';
	lev: Leverage;
	depth: Depth;
	run: boolean;
};
export type RushStep = { k: 'rush'; dir: '' | 'left' | 'right' };
export type SpyStep = { k: 'spy'; run?: boolean };

export type Step =
	| RouteStep
	| MoveStep
	| BlockStep
	| PassStep
	| HandoffStep
	| TakeStep
	| OptionStep
	| WaitStep
	| ManStep
	| ZoneStep
	| RushStep
	| SpyStep;
export type StepKind = Step['k'];

export interface PlacedMan {
	align: Spot;
	/** A defender who lines up over someone: "ball" or the nth man from the left ("O3"), and how far to his side. */
	over?: string;
	ox?: number;
	steps: Step[];
}
export interface PlayModel {
	/** Offense only: who takes the snap. */
	ball?: PlayerId;
	players: Record<PlayerId, PlacedMan>;
}

export interface NamedPlay {
	name: string;
	m: PlayModel;
	/** How often the team calls it, next to the others in its formation. */
	w?: number;
	/** Made in practice and not run yet. The number tells it from others. */
	fresh?: number;
}
export interface Formation {
	name: string;
	plays: NamedPlay[];
	w?: number;
}
export type Book = Record<Side, Formation[]>;

// ---------- small helpers

export const round1 = (v: number) => Math.round(v * 10) / 10;
const text = (v: number) => String(round1(v));
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

export function sizeOf(m: PlayModel): TeamSize {
	return Object.keys(m.players).length as TeamSize;
}

export function idsOf(m: PlayModel): PlayerId[] {
	return Array.from({ length: sizeOf(m) }, (_, i): PlayerId => `p${i + 1}`);
}

/** How far from the middle a man can line up. */
export function maxX(size: TeamSize): number {
	return size === 9 ? 17 : (FIELD_WIDTH[size] - 1) / 2;
}

/** Where an open area ends when it's drawn. */
export function edgeX(size: TeamSize): number {
	return size === 9 ? 17.5 : FIELD_WIDTH[size] / 2;
}

export function makeStep<K extends StepKind>(k: K): Extract<Step, { k: K }>;
export function makeStep(k: StepKind): Step {
	switch (k) {
		case 'route':
			return { k, pts: [], end: 'go', dir: 'auto' };
		case 'move':
			return { k, pts: [] };
		case 'block':
			return { k, how: 'way', dir: 90, pt: null, at: 'L1', to: '', mode: 'push' };
		case 'pass':
			return { k, reads: [], any: true };
		case 'handoff':
			return { k, to: null, fake: false };
		case 'take':
			return { k, here: false };
		case 'option':
			return { k, who: 'nearest', region: null, open: {}, frame: 'field', then: [], else: [] };
		case 'wait':
			return { k, t: 0.5 };
		case 'man':
			return { k, by: null, n: 1, pt: null, lev: '', depth: 'off', run: true };
		case 'zone':
			return { k, box: null, open: {}, mode: 'follow', lev: '', depth: 'off', run: true };
		case 'rush':
			return { k, dir: '' };
		case 'spy':
			return { k };
	}
}

/** The offense from left to right, the way the simulator counts it. */
export function fromLeft(offense: PlayModel): [PlayerId, Spot][] {
	return (Object.entries(offense.players) as [PlayerId, PlacedMan][])
		.map(([id, p]): [PlayerId, Spot] => [id, p.align])
		.sort((p, q) => p[1][0] - q[1][0] || p[1][1] - q[1][1]);
}

/** Who a defender lines up over, and his place from the left, from 1. */
export function manUnder(man: PlacedMan, offense: PlayModel): { id: PlayerId; nth: number } | null {
	if (!man.over) return null;
	const men = fromLeft(offense);
	const i =
		man.over === 'ball' ? men.findIndex(([id]) => id === offense.ball) : +man.over.slice(1) - 1;
	return men[i] ? { id: men[i][0], nth: i + 1 } : null;
}

/** Where a man lines up. One who lines up over somebody needs the offense for that. */
export function spotOf(man: PlacedMan, offense: PlayModel | null): Spot {
	if (!man.over || !offense) return [man.align[0], man.align[1]];
	const under = manUnder(man, offense);
	const over = under ? offense.players[under.id].align : [0, 0];
	const max = maxX(sizeOf(offense));
	return [clamp(over[0] + (man.ox ?? 0), -max, max), man.align[1]];
}

/** Who each defender lines up over, and where everybody stands, once two of them aren't past each other. */
export function placesOf(
	defense: PlayModel,
	offense: PlayModel,
	/** Who is being dragged, and goes anywhere. */
	dragged: PlayerId | null = null,
	/** Where the offense stands, if it isn't where it was drawn. */
	standing: (id: PlayerId) => number = (id) => offense.players[id].align[0]
): { at: Spot; over: Over | null }[] {
	const max = (FIELD_WIDTH[sizeOf(offense)] - 1) / 2;
	const places = idsOf(defense).map((id) => {
		const man = defense.players[id];
		const under = manUnder(man, offense);
		if (!under) return { x: man.align[0], y: man.align[1], over: null };
		const x = standing(under.id);
		return {
			x: clamp(x + (man.ox ?? 0), -max, max),
			y: man.align[1],
			over: id === dragged || man.over === 'ball' ? null : { nth: under.nth, x }
		};
	});
	return keepSides(places).map((x, i) => ({ at: [x, places[i].y], over: places[i].over }));
}

/** Where a defense is shown standing while it's drawn: as the snap will have it, with nobody on top of a teammate. */
export function standingOf(
	defense: PlayModel,
	offense: PlayModel,
	dragged: PlayerId | null = null
): Spot[] {
	const width = FIELD_WIDTH[sizeOf(offense)];
	const places = placesOf(defense, offense, dragged);
	const men = places.map(({ at: [x, y], over }) => ({
		side: 'D' as const,
		x: x + width / 2,
		y,
		over
	}));
	const held = dragged ? idsOf(defense).indexOf(dragged) : -1;
	spaceOut(
		men.filter((_, i) => i !== held),
		width,
		0
	);
	return men.map(({ x, y }): Spot => [x - width / 2, y]);
}

/** Everybody is counted from the nearer sideline, so with 9 men there are 1 to 5 from the left and 1 to 4 from the right. */
function nearSide<T extends Target>(t: T, size: TeamSize): T {
	const middle = (size + 1) / 2;
	if (t.by === 'left' && t.n > middle) {
		t.by = 'right';
		t.n = size + 1 - t.n;
	} else if (t.by === 'right' && t.n >= middle) {
		t.by = 'left';
		t.n = size + 1 - t.n;
	}
	return t;
}

// ---------- Brains

/** Brains a script takes: one a step, one for each read of a pass, and one for an option plus its longer branch. */
export function brainsFor(steps: readonly Step[]): number {
	let n = 0;
	for (const s of steps) {
		switch (s.k) {
			case 'route':
				n += s.pts.length + (s.end === 'next' ? 0 : 1);
				break;
			case 'move':
				n += s.pts.length;
				break;
			case 'pass': {
				const last = s.reads.findIndex((r) => r.cond === 'always');
				n += last >= 0 ? last + 1 : Math.max(1, s.reads.length + (s.any ? 1 : 0));
				break;
			}
			case 'handoff':
				n += s.to ? 1 : 0;
				break;
			case 'option':
				if (s.pick) return n + brainsFor(s[s.pick]);
				return n + 1 + Math.max(brainsFor(s.then), brainsFor(s.else));
			default:
				n += 1;
		}
	}
	return n;
}

/** Whether every man has the Brains for his part. */
export function knows(m: PlayModel, brains: readonly number[]): boolean {
	return idsOf(m).every((id, i) => brainsFor(m.players[id].steps) <= brains[i]);
}

/** Whether someone is over the ball with the man who takes the snap right behind him. */
export function canSnap(m: PlayModel): boolean {
	const taker = m.ball && m.players[m.ball]?.align;
	return (
		!!taker &&
		idsOf(m).some((id) => {
			const [x, y] = m.players[id].align;
			const back = y - taker[1];
			return (
				id !== m.ball &&
				Math.abs(x) <= 0.25 &&
				y >= -1.001 &&
				y <= -0.499 &&
				Math.abs(taker[0] - x) <= 1.001 &&
				back >= 0.999 &&
				back <= 5.001
			);
		})
	);
}

/** Who the snap goes to: the closest man straight behind the one over the ball. */
export function takerOf(m: PlayModel): PlayerId | null {
	const men = idsOf(m).map((id): [PlayerId, Spot] => [id, m.players[id].align]);
	const center = men.find(([, a]) => Math.abs(a[0]) < 0.5 && a[1] <= -0.4 && a[1] >= -1.05);
	if (!center) return null;
	const behind = men.filter(
		([id, a]) => id !== center[0] && Math.abs(a[0]) < 0.5 && a[1] < center[1][1]
	);
	return behind.sort((p, q) => q[1][1] - p[1][1])[0]?.[0] ?? null;
}

/** Moves anyone standing between the center and the man who takes the snap over by half a yard. */
export function clearSnap(m: PlayModel): PlayModel {
	for (let id; (id = takerOf(m)) && id !== m.ball;) m.players[id].align[0] += 0.5;
	return m;
}

// ---------- to the simulator's form

const COMPASS: Record<string, number> = {
	up: 0,
	upright: 45,
	right: 90,
	downright: 135,
	down: 180,
	downleft: -135,
	left: -90,
	upleft: -45
};

/** Which way a route goes on after its last point: the way he was already going, unless one was set. */
export function goDirection(route: RouteStep, from: Spot | null, to: Spot | null): number {
	if (route.dir !== 'auto') return route.dir;
	if (!from || !to || (from[0] === to[0] && from[1] === to[1])) return 0;
	return (Math.atan2(to[0] - from[0], to[1] - from[1]) * 180) / Math.PI;
}

/** From degrees counterclockwise from the right to degrees clockwise from upfield. */
export function clockwise(dir: number): number {
	const c = 90 - dir;
	return ((((c + 180) % 360) + 360) % 360) - 180;
}

function boxText(a: Area, open: Open = {}): string {
	return [
		open.l ? '*' : text(a.x0),
		open.r ? '*' : text(a.x1),
		open.d ? '*' : text(a.y0),
		open.u ? '*' : text(a.y1)
	].join(':');
}

function targetText(t: Target): string {
	if (t.by === 'left') return 'L' + t.n;
	if (t.by === 'right') return 'R' + t.n;
	if (t.by === 'point' && t.pt) return `near:${text(t.pt[0])}:${text(t.pt[1])}`;
	return 'ball';
}

function coverageText(s: ManStep | ZoneStep): string {
	return (
		(s.lev ? ' ' + s.lev : '') + (s.depth !== 'off' ? ' ' + s.depth : '') + (s.run ? ' run' : '')
	);
}

/** A script in the simulator's form, for a man who is at `at` and got there from `before`. */
export function stepsToRaw(
	steps: readonly Step[],
	at: Spot,
	before: Spot | null = null
): RawStep[] {
	const raw: RawStep[] = [];
	for (const s of steps) {
		switch (s.k) {
			case 'route':
			case 'move': {
				for (const q of s.pts) raw.push(`to ${text(q[0])} ${text(q[1])}`);
				const n = s.pts.length;
				const from = n > 1 ? s.pts[n - 2] : n ? at : before;
				const to = n ? s.pts[n - 1] : at;
				if (s.k === 'route') {
					if (s.end === 'go') raw.push(`go ${text(goDirection(s, from, to))}`);
					else if (s.end !== 'next') raw.push(s.end);
				}
				if (n) {
					before = from;
					at = to;
				}
				break;
			}
			case 'block': {
				if (s.how === 'lead') {
					raw.push('block lead' + (s.to ? ' ' + s.to : ''));
					break;
				}
				const where =
					s.how === 'spot' && s.pt
						? `near:${text(s.pt[0])}:${text(s.pt[1])}`
						: s.how === 'count'
							? s.at
							: text(clockwise(s.dir));
				raw.push(`block ${where} ${s.mode}`);
				break;
			}
			case 'pass': {
				const last = s.reads.findIndex((r) => r.cond === 'always');
				const reads = (last < 0 ? s.reads : s.reads.slice(0, last + 1)).map((r) =>
					r.cond === 'always'
						? r.to + '!'
						: r.cond === 'clear' && r.region
							? `${r.to}@${boxText(r.region, r.open)}`
							: r.to + (r.cond === 'pressured' ? '?' : '')
				);
				if (last < 0 && (s.any || !reads.length)) reads.push('any' as PlayerId);
				raw.push('pass ' + reads.join(' '));
				break;
			}
			case 'handoff':
				if (s.to) raw.push(`${s.fake ? 'fake' : 'handoff'} ${s.to}`);
				break;
			case 'take':
				raw.push(s.here ? 'take here' : 'take');
				break;
			case 'wait':
				raw.push(`wait ${text(s.t)}`);
				break;
			case 'option':
				if (s.pick) return [...raw, ...stepsToRaw(s[s.pick], at, before)];
				raw.push({
					if: `${s.who} in ${s.frame} ${s.region ? boxText(s.region, s.open) : '*:*:*:*'}`,
					then: stepsToRaw(s.then, at, before),
					else: stepsToRaw(s.else, at, before)
				});
				return raw;
			case 'man': {
				const switching = s.sw && (s.by === 'left' || s.by === 'right') ? ' switch' : '';
				raw.push(`man ${targetText(s)}${switching}${coverageText(s)}`);
				break;
			}
			case 'zone': {
				const box = s.box ?? { x0: at[0] - 4, x1: at[0] + 4, y0: at[1] - 3, y1: at[1] + 3 };
				raw.push(`zone ${boxText(box, s.open)} ${s.mode}${coverageText(s)}`);
				break;
			}
			case 'rush':
				raw.push('rush' + (s.dir ? ' ' + s.dir : ''));
				break;
			case 'spy':
				raw.push(s.run ? 'spy ball run' : 'spy');
				break;
		}
	}
	return raw;
}

/** The play in the simulator's form. `offense` is what a defense is drawn up against. */
export function toRaw(side: Side, m: PlayModel, offense: PlayModel | null = null): RawPlay {
	const players: Record<PlayerId, RawPlayer> = {};
	for (const id of idsOf(m)) {
		const man = m.players[id];
		const at = spotOf(man, offense);
		const align: RawAlign = man.over
			? [man.over, round1(man.ox ?? 0), round1(man.align[1])]
			: [round1(at[0]), round1(at[1])];
		players[id] = { align, steps: stepsToRaw(man.steps, at) };
	}
	return side === 'O' ? { v: 2, players, ball: m.ball } : { v: 2, players };
}

// ---------- and back

function readBox(box: string, size: TeamSize): { area: Area; open: Open } {
	const [a, b, c, d] = box.split(':');
	const open = { l: a === '*', r: b === '*', d: c === '*', u: d === '*' };
	const edge = edgeX(size);
	const area = {
		x0: open.l ? -edge : +a,
		x1: open.r ? edge : +b,
		y0: open.d ? -14 : +c,
		y1: open.u ? 40 : +d
	};
	return { area, open };
}

function readTarget(t: string, size: TeamSize): Target {
	if (/^[LR]\d+$/.test(t))
		return nearSide({ by: t[0] === 'L' ? 'left' : 'right', n: +t.slice(1), pt: null }, size);
	if (t.startsWith('near:')) {
		const [, x, y] = t.split(':');
		return { by: 'point', n: 1, pt: [+x, +y] };
	}
	return { by: 'ball', n: 1, pt: null };
}

function readCoverage(s: ManStep | ZoneStep, words: string[]): void {
	s.run = false;
	for (const w of words) {
		if (w === 'run') s.run = true;
		else if (w === 'inside' || w === 'outside') s.lev = w;
		else if (w === 'press' || w === 'under' || w === 'off') s.depth = w;
	}
}

/**
 * A push or guard block could have a time to let go, before there were chip blocks. Now it is one, or only a wait for a
 * man who was to get the ball next.
 */
function sinceChips(line: string, next: RawStep | undefined): string {
	const [, whom, time] = /^block (\S+) (?:push|guard) ([\d.]+)$/.exec(line.trim()) ?? [];
	if (!(+time > 0)) return line;
	return typeof next === 'string' && /^take\b/.test(next) ? `wait ${+time}` : `block ${whom} chip`;
}

function readStep(line: string, size: TeamSize): Step | null {
	const [op, ...t] = line.trim().split(/\s+/);
	const id = (s: string | undefined) => s as PlayerId;
	switch (op) {
		case 'block':
		case 'lead': {
			const s = makeStep('block');
			if (op === 'lead' || t[0] === 'lead') {
				s.how = 'lead';
				s.to = op === 'block' && t[1] ? id(t[1]) : '';
				return s;
			}
			if (/^([LR][1-5]|C)$/.test(t[0])) {
				s.how = 'count';
				s.at = t[0];
			} else if (t[0].startsWith('near:')) {
				s.how = 'spot';
				s.pt = t[0].split(':').slice(1).map(Number) as Spot;
			} else s.dir = 90 - (COMPASS[t[0]] ?? +t[0]);
			s.mode = t[1] as BlockStep['mode'];
			return s;
		}
		case 'pass': {
			const s = makeStep('pass');
			s.any = false;
			for (const word of t) {
				if (word === 'any') {
					s.any = true;
					continue;
				}
				const [to, box] = word.split('@');
				if (to.endsWith('!'))
					s.reads.push({ to: id(to.slice(0, -1)), cond: 'always', region: null, open: {} });
				else if (box) {
					const { area, open } = readBox(box, size);
					s.reads.push({ to: id(to), cond: 'clear', region: area, open });
				} else {
					const hot = to.endsWith('?');
					s.reads.push({
						to: id(hot ? to.slice(0, -1) : to),
						cond: hot ? 'pressured' : 'open',
						region: null,
						open: {}
					});
				}
			}
			return s;
		}
		case 'pitch':
			return {
				k: 'pass',
				reads: [{ to: id(t[0]), cond: 'always', region: null, open: {} }],
				any: false
			};
		case 'handoff':
		case 'fake':
			return { k: 'handoff', to: id(t[0]), fake: op === 'fake' };
		case 'take':
			return { k: 'take', here: t[0] === 'here' };
		case 'wait':
			return { k: 'wait', t: +t[0] };
		case 'rush':
		case 'tackle':
			return { k: 'rush', dir: (t[0] ?? '') as RushStep['dir'] };
		case 'spy':
			if (t.some((w) => w !== 'run' && w !== 'ball'))
				return { ...makeStep('man'), ...readTarget(t[0], size) };
			return t.includes('run') ? { k: 'spy', run: true } : { k: 'spy' };
		case 'man': {
			const s = makeStep('man');
			Object.assign(s, readTarget(t[0], size));
			if (t.includes('switch')) s.sw = true;
			readCoverage(s, t.slice(1));
			return s;
		}
		case 'zone': {
			const s = makeStep('zone');
			const { area, open } = readBox(t[0], size);
			s.box = area;
			s.open = open;
			s.mode = t[1] as ZoneStep['mode'];
			readCoverage(s, t.slice(2));
			return s;
		}
	}
	return null;
}

function readSteps(side: Side, raw: readonly RawStep[], size: TeamSize): Step[] {
	const steps: Step[] = [];
	// the route or run that points still belong to
	let path: RouteStep | MoveStep | null = null;
	for (const [i, now] of raw.entries()) {
		const line = typeof now === 'string' ? sinceChips(now, raw[i + 1]) : now;
		if (typeof line === 'object') {
			path = null;
			const branches = {
				then: readSteps(side, line.then ?? [], size),
				else: readSteps(side, line.else ?? [], size)
			};
			const c = line.if.split(/\s+/);
			// "run" is asked at the snap, before any run could have been seen, and "pass" is whether the passer is already deep
			if (c[0] === 'run') {
				steps.push(...branches.else);
				continue;
			}
			if (c[0] === 'pass') {
				const region = { x0: -1, x1: 1, y0: -8, y1: -2.6 };
				steps.push({ ...makeStep('option'), who: 'any', region, ...branches });
				continue;
			}
			const { area, open } = readBox(c[3], size);
			const who = c[0] === 'any' ? 'any' : 'nearest';
			const frame = c[2] as OptionStep['frame'];
			steps.push({ k: 'option', who, region: area, open, frame, ...branches });
			continue;
		}
		const [op, a, b] = line.trim().split(/\s+/);
		if (op === 'to') {
			if (!path) {
				path =
					side === 'O' ? { k: 'route', pts: [], end: 'next', dir: 'auto' } : { k: 'move', pts: [] };
				steps.push(path);
			}
			path.pts.push([+a, +b]);
			continue;
		}
		if (op === 'go' || op === 'sit' || op === 'open') {
			let route = path?.k === 'route' ? path : null;
			if (!route) steps.push((route = { k: 'route', pts: [], end: 'next', dir: 'auto' }));
			route.end = op;
			if (op === 'go') route.dir = COMPASS[a] ?? +a;
			path = null;
			continue;
		}
		path = null;
		const step = readStep(line, size);
		if (step) steps.push(step);
	}
	return steps;
}

export function fromRaw(side: Side, raw: RawPlay): PlayModel {
	const players: Record<PlayerId, PlacedMan> = {};
	const entries = Object.entries(raw.players) as [PlayerId, RawPlayer][];
	const size = entries.length as TeamSize;
	for (const [id, { align, steps }] of entries) {
		const man: PlacedMan = { align: [0, 0], steps: readSteps(side, steps ?? [], size) };
		if (align.length === 3) {
			man.align[1] = Math.max(1, align[2]);
			man.over = align[0];
			man.ox = +align[1];
		} else man.align = [align[0], side === 'O' ? align[1] : Math.max(1, align[1])];
		players[id] = man;
	}
	return side === 'O' ? { players, ball: raw.ball } : { players };
}

// ---------- the other way round

const flipArea = (a: Area | null) => a && { ...a, x0: -a.x1, x1: -a.x0 };
const flipOpen = (o: Open): Open => ({ ...o, l: o.r, r: o.l });
const flipSpot = (p: Spot): Spot => [-p[0] || 0, p[1]];

/** The other side of the same count: "L2" and "R2". */
const flipCount = (at: string) =>
	at.startsWith('L') ? 'R' + at.slice(1) : at.startsWith('R') ? 'L' + at.slice(1) : at;

function mirrorStep(s: Step, size: TeamSize): Step {
	switch (s.k) {
		case 'move':
			return { ...s, pts: s.pts.map(flipSpot) };
		case 'route':
			return {
				...s,
				pts: s.pts.map(flipSpot),
				dir: s.dir === 'auto' ? s.dir : -s.dir || 0
			};
		case 'block':
			return { ...s, dir: 180 - s.dir, pt: s.pt && flipSpot(s.pt), at: flipCount(s.at) };
		case 'pass':
			return {
				...s,
				reads: s.reads.map((r) => ({ ...r, region: flipArea(r.region), open: flipOpen(r.open) }))
			};
		case 'man': {
			const m: ManStep = { ...s, pt: s.pt && flipSpot(s.pt) };
			if (s.by === 'left') m.by = 'right';
			else if (s.by === 'right') m.by = 'left';
			return nearSide(m, size);
		}
		case 'zone':
			return s.box ? { ...s, box: flipArea(s.box), open: flipOpen(s.open) } : { ...s };
		case 'rush':
			return s.dir ? { ...s, dir: s.dir === 'left' ? 'right' : 'left' } : { ...s };
		case 'option':
			return {
				...s,
				region: flipArea(s.region),
				open: flipOpen(s.open),
				then: s.then.map((q) => mirrorStep(q, size)),
				else: s.else.map((q) => mirrorStep(q, size))
			};
		default:
			return { ...s };
	}
}

/** The same play drawn the other way round. */
export function mirror(m: PlayModel): PlayModel {
	const size = sizeOf(m);
	const players: Record<PlayerId, PlacedMan> = {};
	for (const id of idsOf(m)) {
		const man = m.players[id];
		const out: PlacedMan = {
			...man,
			align: flipSpot(man.align),
			steps: man.steps.map((s) => mirrorStep(s, size))
		};
		if (man.over) {
			out.ox = -(man.ox ?? 0) || 0;
			if (man.over !== 'ball') out.over = 'O' + (size + 1 - +man.over.slice(1));
		}
		players[id] = out;
	}
	return { ...m, players };
}
