// The plays the simulator runs. A play is stored and sent as short lines of text (RawPlay) and read into steps here.
//
// Yards from the ball: x to the offense's right, y toward the end zone. A box is "X1:X2:Y1:Y2" with * for an open side.
// Directions are degrees, 0 upfield and 90 to the right. An offensive player can be named by count from the left (L1..)
// or right (R1..), as "ball" (whoever takes the snap), or by place (near:X:Y).
//
//   offense   to X Y [stop] | go DIR | sit | open | take [here] | handoff ID | pitch ID | fake ID | scramble | wait T
//             pass READ READ ... [any]      READ is ID (if he's open), ID? (if he's open and the passer is under pressure),
//                                       ID@BOX (if nobody is in the box) or ID! (no matter what)
//             block DIR|L1..L5|R1..R5|C|near:X:Y push|guard|chip | block lead [ID]
//   defense   to X Y | rush [left|right] | tackle | spy [WHO] [run] | wait T
//             man WHO [switch] [inside|outside] [press|under|off] [run]
//             zone BOX follow|hold [inside|outside] [press|under|off] [run]
//   both      { if: "nearest|any|WHO in me|field BOX", then: [...], else: [...] }     a defense can also ask "run" or "pass"

import type { TeamSize } from '../parts.js';
import { cos, hypot, radians, sin } from './math.js';

export type PlayerId = `p${number}`;
export type RawStep = string | { if: string; then?: RawStep[]; else?: RawStep[] };
export type RawAlign = [x: number, y: number] | [from: string, dx: number, y: number];
export interface RawPlayer {
	align: RawAlign;
	steps: RawStep[];
}
export interface RawPlay {
	v: 2;
	/** Offense only: who takes the snap. */
	ball?: PlayerId;
	players: Record<PlayerId, RawPlayer>;
}

export type Box = readonly [x1: number, x2: number, y1: number, y2: number];
export type Who =
	{ by: 'ball' } | { by: 'L' | 'R'; n: number } | { by: 'near'; x: number; y: number };
export type Leverage = 'inside' | 'outside' | null;
export type Depth = 'press' | 'under' | 'off';
export interface Read {
	to: PlayerId;
	/** Throw if nobody is in this box, rather than if he is open. */
	clear: Box | null;
	always: boolean;
	/** A hot route: only for when a free rusher is on his way. */
	pressured: boolean;
}
export type Condition =
	| { kind: 'run' }
	| { kind: 'pass' }
	| { kind: 'box'; who: 'nearest' | 'any' | Who; frame: 'me' | 'field'; box: Box };

export type BlockStep = {
	op: 'block';
	dir: number;
	/** A chip stops a man for a moment, and then the blocker goes on to his next step. */
	mode: 'push' | 'guard' | 'chip';
	/** The nth defender left or right of the center, or the one over him. */
	count?: { side: 'L' | 'R' | 'C'; n: number };
	near?: readonly [x: number, y: number];
};
export type ManStep = {
	op: 'man';
	who: Who;
	switching: boolean;
	leverage: Leverage;
	depth: Depth;
	run: boolean;
};
export type ZoneStep = {
	op: 'zone';
	box: Box;
	mode: 'follow' | 'hold';
	leverage: Leverage;
	depth: Depth;
	run: boolean;
};
export type SpyStep = { op: 'spy'; who: Who; switching: boolean; run: boolean };
export type PassStep = { op: 'pass'; reads: Read[]; any: boolean };
export type IfStep = { op: 'if'; cond: Condition; then: Step[]; else: Step[] };
export type Step =
	| { op: 'to'; x: number; y: number; stop: boolean }
	| { op: 'go'; dir: number }
	| { op: 'sit' | 'open' | 'scramble' }
	| { op: 'tackle' }
	/** Waiting for the ball that a teammate is about to give him. Only the simulator makes this one. */
	| { op: 'hold' }
	| { op: 'take'; here: boolean }
	| { op: 'handoff' | 'pitch' | 'fake'; to: PlayerId }
	| { op: 'lead'; to: PlayerId | null }
	| { op: 'wait'; until: number }
	| { op: 'rush'; side: 'left' | 'right' | null }
	| PassStep
	| BlockStep
	| ManStep
	| ZoneStep
	| SpyStep
	| IfStep;

export interface PlacedPlayer {
	id: PlayerId;
	/** Who x is measured from: the offense's nth man from the left, the man taking the snap, or the ball. */
	from: number | 'snap' | null;
	x: number;
	y: number;
	steps: Step[];
}
export interface Play {
	side: 'O' | 'D';
	/** In order: p1, p2, ... */
	players: PlacedPlayer[];
	ball: PlayerId | null;
}

export class PlayError extends Error {}

function number(text: string | number, what: string): number {
	const v =
		typeof text === 'number'
			? text
			: /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text)
				? Number(text)
				: NaN;
	if (!Number.isFinite(v)) throw new PlayError(`Expected a number for ${what}, got "${text}"`);
	return v;
}

const DIRECTIONS: Record<string, number> = {
	up: 0,
	right: 90,
	left: -90,
	down: 180,
	upright: 45,
	upleft: -45,
	downright: 135,
	downleft: -135
};

function direction(text: string): number {
	return Object.hasOwn(DIRECTIONS, text) ? DIRECTIONS[text] : number(text, 'a direction');
}

function parseBox(text: string): Box {
	const parts = text.split(':');
	if (parts.length !== 4) throw new PlayError(`"${text}" is not a box`);
	const [x1, x2, y1, y2] = parts.map((p, i) =>
		p === '*' ? (i % 2 ? Infinity : -Infinity) : number(p, 'the edge of a box')
	);
	return [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
}

function parseWho(text: string, size: TeamSize): Who {
	if (text === 'ball') return { by: 'ball' };
	const count = /^([LR])(\d+)$/.exec(text);
	if (count && +count[2] >= 1 && +count[2] <= size)
		return { by: count[1] as 'L' | 'R', n: +count[2] };
	const near = text.split(':');
	if (near[0] === 'near' && near.length === 3)
		return { by: 'near', x: number(near[1], 'a spot'), y: number(near[2], 'a spot') };
	throw new PlayError(`"${text}" doesn't name a player`);
}

function parseCondition(text: string, side: 'O' | 'D', size: TeamSize): Condition {
	const t = text.trim().split(/\s+/);
	if (side === 'D' && t.length === 1 && (t[0] === 'run' || t[0] === 'pass')) return { kind: t[0] };
	if (t.length !== 4 || t[1] !== 'in' || (t[2] !== 'me' && t[2] !== 'field'))
		throw new PlayError(`"${text}" is not a condition`);
	if (t[0] !== 'nearest' && t[0] !== 'any' && side === 'O')
		throw new PlayError(`An offense can only ask about "nearest" or "any"`);
	return {
		kind: 'box',
		who: t[0] === 'nearest' || t[0] === 'any' ? t[0] : parseWho(t[0], size),
		frame: t[2],
		box: parseBox(t[3])
	};
}

const MAX_DEPTH = 6;

function parseStep(raw: RawStep, side: 'O' | 'D', size: TeamSize, depth: number): Step {
	if (typeof raw === 'object' && raw !== null) {
		if (depth >= MAX_DEPTH) throw new PlayError('Too many options inside options');
		return {
			op: 'if',
			cond: parseCondition(String(raw.if), side, size),
			then: parseSteps(raw.then ?? [], side, size, depth + 1),
			else: parseSteps(raw.else ?? [], side, size, depth + 1)
		};
	}
	const [op, ...args] = String(raw).trim().split(/\s+/);
	const bad = () => new PlayError(`Can't read the step "${raw}"`);
	const player = (id: string | undefined): PlayerId => {
		const m = /^p(\d+)$/.exec(id ?? '');
		if (!m || +m[1] < 1 || +m[1] > size)
			throw new PlayError(`There is no player "${id}" (in "${raw}")`);
		return `p${+m[1]}`;
	};
	if (op === 'to') {
		if (
			args.length < 2 ||
			args.length > 3 ||
			(args.length === 3 && (args[2] !== 'stop' || side === 'D'))
		)
			throw bad();
		return {
			op,
			x: number(args[0], 'a spot'),
			y: number(args[1], 'a spot'),
			stop: args.length === 3
		};
	}
	if (op === 'wait' && args.length === 1) return { op, until: number(args[0], 'a time') };
	if (side === 'O') {
		switch (op) {
			case 'go':
				if (args.length === 1) return { op, dir: direction(args[0]) };
				break;
			case 'sit':
			case 'open':
			case 'scramble':
				if (!args.length) return { op };
				break;
			case 'take':
				if (!args.length || (args.length === 1 && args[0] === 'here'))
					return { op, here: args.length === 1 };
				break;
			case 'handoff':
			case 'pitch':
			case 'fake':
				if (args.length === 1) return { op, to: player(args[0]) };
				break;
			case 'lead':
				if (!args.length) return { op, to: null };
				break;
			case 'pass': {
				const any = args.at(-1) === 'any';
				const reads = (any ? args.slice(0, -1) : args).map((r): Read => {
					const always = r.endsWith('!');
					const pressured = r.endsWith('?');
					const [id, box] = (always || pressured ? r.slice(0, -1) : r).split('@');
					return {
						to: player(id),
						clear: box === undefined ? null : parseBox(box),
						always,
						pressured
					};
				});
				if (reads.length || any) return { op, reads, any };
				break;
			}
			case 'block': {
				if (args[0] === 'lead' && args.length <= 2)
					return { op: 'lead', to: args.length === 2 ? player(args[1]) : null };
				const mode = args[1];
				if (args.length < 2 || args.length > 3) break;
				if (mode !== 'push' && mode !== 'guard' && mode !== 'chip') break;
				// a push or guard block could have a time to let go, before there were chip blocks
				const timed = args.length === 3 && number(args[2], 'a time') > 0;
				const step: BlockStep = { op, dir: 0, mode: timed ? 'chip' : mode };
				const near = args[0].split(':');
				if (args[0] === 'C') step.count = { side: 'C', n: 0 };
				else if (/^[LR][1-5]$/.test(args[0]))
					step.count = { side: args[0][0] as 'L' | 'R', n: +args[0][1] };
				else if (near[0] === 'near' && near.length === 3)
					step.near = [number(near[1], 'a spot'), number(near[2], 'a spot')];
				else step.dir = direction(args[0]);
				return step;
			}
		}
		throw bad();
	}
	switch (op) {
		case 'tackle':
			if (!args.length) return { op };
			break;
		case 'rush':
			if (!args.length) return { op, side: null };
			if (args.length === 1 && (args[0] === 'left' || args[0] === 'right'))
				return { op, side: args[0] };
			break;
		case 'spy': {
			const who = args.filter((a) => a !== 'run');
			if (who.length <= 1)
				return {
					op,
					who: who.length ? parseWho(who[0], size) : { by: 'ball' },
					switching: false,
					run: args.includes('run')
				};
			break;
		}
		case 'man': {
			if (!args.length) break;
			const step: ManStep = {
				op,
				who: parseWho(args[0], size),
				switching: false,
				leverage: null,
				depth: 'off',
				run: false
			};
			for (const a of args.slice(1)) {
				if (a === 'switch' && (step.who.by === 'L' || step.who.by === 'R')) step.switching = true;
				else coverage(step, a, bad);
			}
			return step;
		}
		case 'zone': {
			if (args.length < 2 || (args[1] !== 'follow' && args[1] !== 'hold')) break;
			const step: ZoneStep = {
				op,
				box: parseBox(args[0]),
				mode: args[1],
				leverage: null,
				depth: 'off',
				run: false
			};
			for (const a of args.slice(2)) coverage(step, a, bad);
			return step;
		}
	}
	throw bad();
}

function coverage(step: ManStep | ZoneStep, word: string, bad: () => Error): void {
	if (word === 'run') step.run = true;
	else if (word === 'inside' || word === 'outside') step.leverage = word;
	else if (word === 'press' || word === 'under' || word === 'off') step.depth = word;
	else throw bad();
}

function parseSteps(raw: RawStep[], side: 'O' | 'D', size: TeamSize, depth = 0): Step[] {
	if (!Array.isArray(raw)) throw new PlayError('Steps must be a list');
	return raw.map((r) => parseStep(r, side, size, depth));
}

export function playerIds(size: TeamSize): PlayerId[] {
	return Array.from({ length: size }, (_, i): PlayerId => `p${i + 1}`);
}

/** Reads a play, or throws a PlayError that says what is wrong with it. */
export function parsePlay(raw: RawPlay, side: 'O' | 'D', size: TeamSize): Play {
	if (!raw || raw.v !== 2 || typeof raw.players !== 'object' || raw.players === null)
		throw new PlayError('This is not a play');
	const ids = playerIds(size);
	if (Object.keys(raw.players).length !== size)
		throw new PlayError(`A play needs exactly ${size} players`);
	const players = ids.map((id): PlacedPlayer => {
		const p = raw.players[id];
		if (!p || !Array.isArray(p.align)) throw new PlayError(`The play has no place for ${id}`);
		const steps = parseSteps(p.steps ?? [], side, size);
		if (p.align.length === 2)
			return {
				id,
				from: null,
				x: number(p.align[0], 'a spot'),
				y: number(p.align[1], 'a spot'),
				steps
			};
		const [who, x, y] = p.align;
		const nth = /^O(\d+)$/.exec(String(who));
		if (
			side !== 'D' ||
			p.align.length !== 3 ||
			!(who === 'ball' || (nth && +nth[1] >= 1 && +nth[1] <= size))
		)
			throw new PlayError(`Can't read where ${id} lines up`);
		return {
			id,
			from: nth ? +nth[1] : 'snap',
			x: number(x, 'a spot'),
			y: number(y, 'a spot'),
			steps
		};
	});
	if (side === 'D') return { side, players, ball: null };
	const ball = ids.find((id) => id === raw.ball);
	if (!ball) throw new PlayError('Someone has to take the snap');
	return { side, players, ball };
}

/** The man over the ball and how far the snap travels, or null if nobody can snap it to the man behind. */
export function centerOf(play: Play): { id: PlayerId; distance: number } | null {
	const taker = play.players.find((p) => p.id === play.ball);
	if (!taker) return null;
	for (const p of play.players) {
		if (p === taker) continue;
		const back = p.y - taker.y;
		if (
			Math.abs(p.x) <= 0.25 &&
			-1 - 1e-6 <= p.y &&
			p.y <= -0.5 + 1e-6 &&
			Math.abs(taker.x - p.x) <= 1 + 1e-6 &&
			1 - 1e-6 <= back &&
			back <= 5 + 1e-6
		) {
			return { id: p.id, distance: hypot(taker.x - p.x, taker.y - p.y) };
		}
	}
	return null;
}

/** Brains a script takes: one for each step, one for each read of a pass, and one for an option plus its longer branch. */
export function stepsCost(steps: readonly Step[]): number {
	let n = 0;
	for (const s of steps) {
		if (s.op === 'if') n += 1 + Math.max(stepsCost(s.then), stepsCost(s.else));
		else if (s.op === 'pass') n += Math.max(1, s.reads.length + (s.any ? 1 : 0));
		else n += 1;
	}
	return n;
}

const flipBox = (b: Box): Box => [-b[1], -b[0], b[2], b[3]];
const flipWho = (w: Who): Who =>
	w.by === 'L'
		? { by: 'R', n: w.n }
		: w.by === 'R'
			? { by: 'L', n: w.n }
			: w.by === 'near'
				? { by: 'near', x: -w.x, y: w.y }
				: w;

function flipDefenseStep(s: Step): Step {
	switch (s.op) {
		case 'to':
			return { ...s, x: -s.x };
		case 'rush':
			return { ...s, side: s.side === null ? null : s.side === 'left' ? 'right' : 'left' };
		case 'man':
		case 'spy':
			return { ...s, who: flipWho(s.who) };
		case 'zone':
			return { ...s, box: flipBox(s.box) };
		case 'if': {
			const cond =
				s.cond.kind !== 'box'
					? s.cond
					: {
							...s.cond,
							box: flipBox(s.cond.box),
							who: typeof s.cond.who === 'string' ? s.cond.who : flipWho(s.cond.who)
						};
			return { ...s, cond, then: s.then.map(flipDefenseStep), else: s.else.map(flipDefenseStep) };
		}
		default:
			return s;
	}
}

/** The same defense drawn the other way round. */
export function flipDefense(play: Play): Play {
	const n = play.players.length;
	return {
		...play,
		players: play.players.map((p) => ({
			...p,
			from: typeof p.from === 'number' ? n + 1 - p.from : p.from,
			x: -p.x,
			steps: p.steps.map(flipDefenseStep)
		}))
	};
}

export function inBox(x: number, y: number, b: Box): boolean {
	return b[0] <= x && x <= b[1] && b[2] <= y && y <= b[3];
}

export function heading(deg: number): [x: number, y: number] {
	const r = radians(deg);
	return [sin(r), cos(r)];
}
