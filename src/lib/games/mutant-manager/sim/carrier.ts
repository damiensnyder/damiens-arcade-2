// Running with the ball: along a path he was given, or wherever there is room.

import * as C from './constants.js';
import { atan2, cos, hypot, radians, round, sin } from './math.js';
import { insideField, unit } from './movement.js';
import { heading, type Step } from './play.js';
import { brakingSpeed, cutLead, cutSpeed } from './route.js';
import type { Player, Snap, Vec } from './state.js';
import { hasBallWorkLeft } from './steps.js';

/** How long a defender needs to get within a radius of a spot, given which way he is already moving. */
export function reachTime(
	s: Snap,
	d: Player,
	x: number,
	y: number,
	radius: number,
	blockedExtra = 0
): number {
	const dx = x - d.x;
	const dy = y - d.y;
	const full = hypot(dx, dy);
	const dist = full - radius;
	let t = C.REACTION;
	const e = s.engagements.get(d.index);
	if (e) {
		if (blockedExtra > 0 && full <= C.ARM_TACKLE_RADIUS + radius) return t;
		t += Math.max(0, e.shedAt - s.t) + blockedExtra;
	}
	return t + runTime(d, x, y, radius);
}

/** How long a man needs to get within a radius of a spot, once he has made up his mind. */
export function runTime(d: Player, x: number, y: number, radius: number): number {
	const dx = x - d.x;
	const dy = y - d.y;
	const full = hypot(dx, dy);
	const dist = full - radius;
	if (dist <= 0) return 0;
	let t = 0;
	const ux = dx / full;
	const uy = dy / full;
	let along = d.vx * ux + d.vy * uy;
	const across = Math.abs(d.vx * uy - d.vy * ux);
	const a = d.accel;
	t += (C.DEFENDER_TURN * across) / a;
	if (along < 0) {
		t += (C.DEFENDER_TURN * -along) / a;
		along = 0;
	}
	along = Math.min(along, d.top);
	const speedUp = (d.top - along) / a;
	const speedUpYards = ((along + d.top) / 2) * speedUp;
	return speedUpYards >= dist
		? t + (-along + Math.sqrt(along * along + 2 * a * dist)) / a
		: t + (speedUp + (dist - speedUpYards) / d.top);
}

/** The soonest any defender could be at a spot. */
export function threatTime(s: Snap, x: number, y: number): number {
	let best = C.THREAT_CAP;
	for (const d of s.defense) {
		const yards = hypot(x - d.x, y - d.y);
		const e = s.engagements.get(d.index);
		const extra =
			e && yards > C.ARM_TACKLE_RADIUS ? Math.max(0, e.shedAt - s.t) + C.ENGAGED_EXTRA : 0;
		const t = yards / d.top + extra;
		if (t < best) best = t;
	}
	return best;
}

/** Yards he can run one way before anybody gets to him, and whether that takes him in. */
function room(
	s: Snap,
	p: Player,
	hx: number,
	hy: number,
	ux: number,
	uy: number
): [yards: number, scores: boolean] {
	const turn = ((1 - (hx * ux + hy * uy)) * 0.25 * p.top) / p.accel;
	let yards = 0;
	for (let j = 1; j <= C.DAYLIGHT_STEPS; j++) {
		const x = p.x + hx * j;
		const y = p.y + hy * j;
		if (x < 0.5 || x > s.width - 0.5) break;
		const t = j / p.top + turn;
		for (const d of s.defense) {
			if ((s.regripAt.get(d.index) ?? -1) > s.t + t) continue;
			if (reachTime(s, d, x, y, d.reach * 0.8, C.ENGAGED_EXTRA) <= t) return [yards, false];
		}
		yards = j;
		if (y >= 0) return [yards, true];
	}
	return [yards, false];
}

/** The way he is moving, or another way if he is hardly moving. */
function facing(p: Player, x: number, y: number): Vec {
	const speed = hypot(p.vx, p.vy);
	return speed > 0.5 ? [p.vx / speed, p.vy / speed] : [x, y];
}

/** Whichever way gets him farthest upfield before contact, looked at again every tenth of a second. */
export function runFree(s: Snap, p: Player): Vec {
	const m = p.memory;
	if (m.heading && s.t < m.headingAt!) return m.heading;
	const [ux, uy] = facing(p, 0, 1);
	let best: Vec = [0, 1];
	let bestScore = -Infinity;
	const last = C.DAYLIGHT_HEADINGS - 1;
	for (let k = 0; k <= last; k++) {
		const a = radians(-90 + (180 * k) / last);
		const hx = sin(a);
		const hy = cos(a);
		const [yards, scores] = room(s, p, hx, hy, ux, uy);
		const score =
			hy * (yards + C.DAYLIGHT_LEAN) +
			C.DAYLIGHT_ROOM * yards +
			(scores ? 50 : 0) -
			0.001 * Math.abs(k - last / 2);
		if (score > bestScore) [bestScore, best] = [score, [hx, hy]];
	}
	m.headingAt = s.t + 0.1;
	return (m.heading = [best[0] * p.top, best[1] * p.top]);
}

function breakOff(s: Snap, p: Player): Vec {
	s.log({ type: 'cut', who: p.index, x: round(p.x, 1), y: round(p.y, 1) });
	p.runningFree = true;
	return runFree(s, p);
}

/** A free defender is right ahead on the way to a spot. */
function blockedPath(s: Snap, p: Player, x: number, y: number): boolean {
	const [ux, uy, d] = unit(x - p.x, y - p.y);
	const ahead = Math.min(Math.max(d, 1.5), C.BAIL_AHEAD);
	return s.defense.some((q) => {
		if (s.engagements.has(q.index)) return false;
		const rx = q.x - p.x;
		const ry = q.y - p.y;
		const along = rx * ux + ry * uy;
		return along >= 0 && along <= ahead && Math.abs(rx * uy - ry * ux) <= C.BAIL_RADIUS;
	});
}

/** On a path: keeps to it, dodging a little, until it stops paying or somebody is in the way. `on` has no end point to reach. */
export function followPath(
	s: Snap,
	p: Player,
	x: number,
	y: number,
	on = false,
	next?: Step
): Vec | null {
	const [tx, ty] = insideField(s, x, y);
	const [ux, uy, d] = unit(tx - p.x, ty - p.y);
	// he slows down for a cut as he would on a route
	let most = p.top;
	let arrive = C.PATH_ARRIVE;
	if (next?.op === 'to' || next?.op === 'go') {
		const [nx, ny] =
			next.op === 'go' ? heading(next.dir) : unit(s.ballX + next.x - tx, s.los + next.y - ty);
		const cos = ux * nx + uy * ny;
		const speed = cutSpeed(p, cos, C.PATH_CUT_ROOM);
		const lead = cutLead(p, Math.min(speed, hypot(p.vx, p.vy)), cos);
		arrive = Math.max(C.PATH_CUT_ARRIVE, lead);
		most = Math.min(p.top, brakingSpeed(p, speed, d - cutLead(p, speed, cos)));
	}
	if (!on && d < arrive) return null;
	if (!on && d < 3 && p.vx * ux + p.vy * uy < 0) return null; // dodged past it
	if (d < 1e-6) return runFree(s, p);
	if (p.y > s.los && uy < 0 && !on) return null; // never back for a point he has passed
	// a man with another handoff to make keeps to his path whatever happens
	const mustKeep = s.handedOff && !s.caught && hasBallWorkLeft(p);
	if (!mustKeep) {
		const m = p.memory;
		const closest = m.pathBest?.x === tx && m.pathBest.y === ty ? m.pathBest.yards : d;
		m.pathBest = { x: tx, y: ty, yards: Math.min(closest, d) };
		const atSideline = p.x < 2 || p.x > s.width - 2;
		let leave = d > closest + C.PATH_GIVE_UP || (atSideline && Math.abs(tx - p.x) > 2);
		if (!leave && s.t >= (m.pathCheckAt ?? -1)) {
			// boxed in, with open field to be had elsewhere
			m.pathCheckAt = s.t + 0.1;
			const [fx, fy] = facing(p, ux, uy);
			const base = atan2(ux, uy);
			let here = 0;
			for (const a of [-45, -20, 0, 20, 45])
				here = Math.max(
					here,
					room(s, p, sin(base + radians(a)), cos(base + radians(a)), fx, fy)[0]
				);
			if (here < C.PATH_BOXED) {
				let upfield = 0;
				for (const a of [-60, -30, 0, 30, 60]) {
					const hy = cos(radians(a));
					upfield = Math.max(upfield, hy * room(s, p, sin(radians(a)), hy, fx, fy)[0]);
				}
				leave = upfield >= C.PATH_OPEN_FIELD;
			}
		}
		if (leave || blockedPath(s, p, tx, ty)) return breakOff(s, p);
	}
	const base = atan2(ux, uy);
	let best: Vec = [ux, uy];
	let bestScore = -Infinity;
	for (let k = 0; k < 7; k++) {
		const a = base + radians(-C.PATH_CONE + (2 * C.PATH_CONE * k) / 6);
		const hx = sin(a);
		const hy = cos(a);
		const px = p.x + C.LOOKAHEAD * hx;
		const py = p.y + C.LOOKAHEAD * hy;
		if (px < 0.5 || px > s.width - 0.5) continue;
		const score = threatTime(s, px, py) + C.PATH_PULL * (hx * ux + hy * uy) + (py >= 0 ? 1 : 0);
		if (score > bestScore) [bestScore, best] = [score, [hx, hy]];
	}
	return [best[0] * most, best[1] * most];
}

/** How far upfield of the line a passer could get if he took off now. */
export function scrambleGain(s: Snap, p: Player): number {
	let best = -Infinity;
	for (const deg of [-50, -25, 0, 25, 50]) {
		const a = radians(deg);
		const hx = sin(a);
		const hy = cos(a);
		let reached = -Infinity;
		for (let k = 1; k < 15; k++) {
			const x = p.x + hx * k;
			const y = p.y + hy * k;
			if (x < 0.5 || x > s.width - 0.5 || threatTime(s, x, y) <= k / p.top + 0.25) break;
			reached = y;
		}
		best = Math.max(best, reached);
	}
	return best - s.los;
}

/** Out of the way of the man he has just given the ball to. */
export function clearOut(p: Player, runner: Player): Vec {
	const [ux, uy] = facing(runner, 0, 1);
	const side = (p.x - runner.x) * uy - (p.y - runner.y) * ux < 0 ? 1 : -1;
	return [-uy * side * p.top * 0.8 - ux * p.top * 0.3, ux * side * p.top * 0.8 - uy * p.top * 0.3];
}
