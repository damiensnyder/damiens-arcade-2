// Running a route: how a man follows the lines drawn for him, slows down for a cut and comes out of it. The passer
// works out where his receivers will be with the same rules.

import * as C from './constants.js';
import { clamp, hypot } from './math.js';
import { insideField, unit } from './movement.js';
import { heading, type Step } from './play.js';
import type { Player, Snap, Vec } from './state.js';
import { outlook } from './steps.js';

/** What it takes to run a route: a player, or a passer's idea of one. */
export interface Runner {
	x: number;
	y: number;
	vx: number;
	vy: number;
	readonly top: number;
	readonly accel: number;
	/** Where the line he is on starts, and the last point he ran through. */
	legFrom: Vec | null;
	cutAt: Vec | null;
}

/** The way he goes on after a point, or whether he comes to a stop there. Null: he runs through it. */
type After = Vec | 'stop' | 'settle' | null;

function afterPoint(s: Snap, point: Vec, next: Step | undefined, side: 'O' | 'D'): After {
	if (next?.op === 'to') {
		const [x, y] = insideField(s, s.ballX + next.x, s.los + next.y);
		const [ux, uy, d] = unit(x - point[0], y - point[1]);
		return d < 0.3 ? null : [ux, uy];
	}
	if (side === 'D') return null;
	switch (next?.op) {
		case undefined:
		case 'sit':
		case 'wait':
		case 'pass':
			return 'stop';
		case 'open':
			return 'settle';
		case 'go':
			return heading(next.dir);
		default:
			return null;
	}
}

/** How fast a man can go into a cut and still come out of it near the point. `cos` is of the angle he turns by. */
export function cutSpeed(p: Runner, cos: number, room = C.CUT_ROOM): number {
	return Math.min(p.top, Math.sqrt((4 * p.accel * room) / Math.max(1e-6, 1 - cos)));
}

/** How far before the point he has to start turning. */
export function cutLead(p: Runner, speed: number, cos: number): number {
	const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
	return (speed * speed * sin) / (2 * C.CUT_LEAN * p.accel);
}

/** As fast as he can go now and still be down to `then` after so many yards. */
export function brakingSpeed(p: Runner, then: number, yards: number): number {
	return Math.sqrt(then * then + 2 * C.CUT_BRAKE * p.accel * Math.max(0, yards));
}

/** Along a line, back onto it if he has strayed, no faster than `most`. */
function alongLine(p: Runner, ux: number, uy: number, off: number, most: number): Vec {
	const step = p.accel * C.DT;
	const along = p.vx * ux + p.vy * uy;
	const across = p.vx * uy - p.vy * ux;
	const back =
		-Math.sign(off) *
		Math.min(
			0.7 * p.top,
			Math.abs(off) / C.LINE_TIME,
			Math.sqrt(2 * C.CUT_LEAN * p.accel * Math.abs(off))
		);
	// stopping on the line comes first, and what is left goes into speed. Getting back to it can take a while
	const strayed = across * back >= 0 && Math.abs(across) < Math.abs(back);
	const turn = clamp(back - across, -step, step) * (strayed ? C.LINE_EASE : 1);
	const want = Math.sqrt(Math.max(0, most * most - back * back));
	const rest = Math.sqrt(Math.max(0, step * step - turn * turn));
	const push = clamp(want - along, -rest, rest);
	const a = along + push;
	const c = across + turn;
	return [ux * a + uy * c, uy * a - ux * c];
}

/** To a point and on from there. Null once he starts on what comes after it. */
export function runTo(
	s: Snap,
	p: Runner,
	step: Extract<Step, { op: 'to' }>,
	next: Step | undefined,
	side: 'O' | 'D' = 'O'
): Vec | null {
	const point = insideField(s, s.ballX + step.x, s.los + step.y);
	const after = step.stop ? 'stop' : afterPoint(s, point, next, side);
	p.legFrom ??= p.cutAt ?? [p.x, p.y];
	let [ux, uy, length] = unit(point[0] - p.legFrom[0], point[1] - p.legFrom[1]);
	let off = (p.x - p.legFrom[0]) * uy - (p.y - p.legFrom[1]) * ux;
	if (length < 0.3 || Math.abs(off) > C.LINE_LOST) {
		// too far from it to go back: straight to the point
		p.legFrom = [p.x, p.y];
		[ux, uy, length] = unit(point[0] - p.x, point[1] - p.y);
		off = 0;
	}
	const left = (point[0] - p.x) * ux + (point[1] - p.y) * uy;
	const done = (): null => {
		p.cutAt = point;
		p.legFrom = null;
		return null;
	};
	if (length < 0.3) return done();
	if (after === 'stop' || after === 'settle') {
		// a passer looks up as he starts to slow down
		const speed = p.vx * ux + p.vy * uy;
		if (left < 0.3 || (next?.op === 'pass' && left <= (speed * speed) / (2 * p.accel)))
			return done();
		const then = after === 'stop' ? 0 : cutSpeed(p, 0);
		return alongLine(p, ux, uy, off, Math.min(p.top, brakingSpeed(p, then, left - 0.1)));
	}
	if (after === null) return left < 0.75 ? done() : alongLine(p, ux, uy, off, p.top);
	const cos = ux * after[0] + uy * after[1];
	const speed = cutSpeed(p, cos);
	const early = cutLead(p, Math.min(speed, hypot(p.vx, p.vy)), cos);
	if (left <= Math.max(0.15, early)) return done();
	const slowIn = left - cutLead(p, speed, cos);
	return alongLine(p, ux, uy, off, Math.min(p.top, brakingSpeed(p, speed, slowIn)));
}

/** On in one direction, along the line from his last point. */
export function runOn(p: Runner, dir: number): Vec {
	const [ux, uy] = heading(dir);
	if (!p.cutAt) return [ux * p.top, uy * p.top];
	p.legFrom ??= p.cutAt;
	let off = (p.x - p.legFrom[0]) * uy - (p.y - p.legFrom[1]) * ux;
	if (Math.abs(off) > C.LINE_LOST) {
		p.legFrom = [p.x, p.y];
		off = 0;
	}
	return alongLine(p, ux, uy, off, p.top);
}

// ---------- looking ahead

/** Where a man will be, tick by tick, if nobody gets in his way. */
export class Forecast {
	private readonly xs: number[];
	private readonly ys: number[];
	private readonly body: Runner;
	private steps: readonly Step[];
	/** Ticks at which he makes a cut. */
	readonly cuts: number[] = [];

	constructor(
		private readonly s: Snap,
		private readonly player: Player
	) {
		const p = player;
		this.body = {
			x: p.x,
			y: p.y,
			vx: p.vx,
			vy: p.vy,
			top: p.top,
			accel: p.accel,
			legFrom: p.legFrom,
			cutAt: p.cutAt
		};
		this.steps = p.engaged || p.blocking ? [] : [...p.script];
		this.known = !(p.engaged || p.blocking);
		this.xs = [p.x];
		this.ys = [p.y];
	}
	/** Whether what he does next can be told from his script. If not, he keeps going as he is. */
	private known: boolean;

	private advance(): void {
		const { body: b, s } = this;
		let v: Vec | null = null;
		const now = s.t + (this.xs.length - 1) * C.DT;
		while (this.known && !v) {
			this.steps = outlook(s, this.player, this.steps);
			const [step, ...rest] = this.steps;
			switch (step?.op) {
				case 'to':
					v = runTo(s, b, step, outlook(s, this.player, rest)[0]);
					if (!v) this.cuts.push(this.xs.length - 1);
					break;
				case 'go':
					v = runOn(b, step.dir);
					break;
				case 'wait':
					if (now < step.until - 1e-9) v = [0, 0];
					break;
				case undefined:
				case 'sit':
				case 'open':
					v = [0, 0];
					break;
				default:
					this.known = false;
			}
			if (!v) this.steps = rest;
		}
		if (v) {
			let ax = v[0] - b.vx;
			let ay = v[1] - b.vy;
			const a = hypot(ax, ay);
			const most = b.accel * C.DT;
			if (a > most) [ax, ay] = [(ax * most) / a, (ay * most) / a];
			b.vx += ax;
			b.vy += ay;
		}
		b.x += b.vx * C.DT;
		b.y += b.vy * C.DT;
		this.xs.push(b.x);
		this.ys.push(b.y);
	}

	at(tick: number): Vec {
		while (this.xs.length <= tick) this.advance();
		return [this.xs[tick], this.ys[tick]];
	}

	/** Where something that leaves (x, y) at a speed first meets him. */
	meet(
		x: number,
		y: number,
		speed: number
	): { x: number; y: number; time: number; speed: number; from: Vec } | null {
		let before = -hypot(this.xs[0] - x, this.ys[0] - y);
		if (before > -1e-6)
			return { x: this.xs[0], y: this.ys[0], time: 0, speed: 0, from: this.at(0) };
		for (let k = 1; k <= C.LONGEST_FLIGHT / C.DT; k++) {
			const [px, py] = this.at(k);
			const ahead = speed * k * C.DT - hypot(px - x, py - y);
			if (ahead >= 0) {
				const f = before / (before - ahead);
				const [ox, oy] = this.at(k - 1);
				const cut = this.cuts.filter((c) => c < k).at(-1) ?? 0;
				return {
					x: ox + (px - ox) * f,
					y: oy + (py - oy) * f,
					time: (k - 1 + f) * C.DT,
					speed: hypot(px - ox, py - oy) / C.DT,
					from: this.at(cut)
				};
			}
			before = ahead;
		}
		return null;
	}
}

/** The forecast for a man, made once a tick. */
export function forecast(s: Snap, p: Player): Forecast {
	const known = s.forecasts.get(p.index);
	if (known && known.tick === s.tick) return known.path;
	const path = new Forecast(s, p);
	s.forecasts.set(p.index, { tick: s.tick, path });
	return path;
}
