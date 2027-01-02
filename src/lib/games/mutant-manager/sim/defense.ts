// What the defense does. Everyone acts on the picture he saw a moment ago.

import * as C from './constants.js';
import { rushOffset } from './blocking.js';
import { clamp, hypot } from './math.js';
import { STILL, chase, seek, settle, track, unit } from './movement.js';
import {
	inBox,
	type Box,
	type Depth,
	type Leverage,
	type ManStep,
	type SpyStep,
	type Step
} from './play.js';
import { runTo } from './route.js';
import type { Picture, Player, Snap, Vec } from './state.js';
import { indexOf, nextStep, runSteps } from './steps.js';

/** Where he takes a man to be now, from where he saw him. */
function guess(
	seen: Picture,
	i: number,
	d: Player
): [x: number, y: number, vx: number, vy: number] {
	const o = seen.offense;
	const vx = o[i * 4 + 2];
	const vy = o[i * 4 + 3];
	return [o[i * 4] + vx * d.lag, o[i * 4 + 1] + vy * d.lag, vx, vy];
}

/** Where to run to cut a man off: right at him when he is close, ahead of him when he isn't. */
function angleOn(s: Snap, d: Player, x: number, y: number, vx: number, vy: number): Vec {
	const lead = C.PURSUIT_LEAD * Math.min(1, hypot(x - d.x, y - d.y) / C.PURSUIT_LEAD_YARDS);
	const [ux, uy] = unit(clamp(x + vx * lead, 0, s.width) - d.x, y + vy * lead - d.y);
	return [ux * d.top, uy * d.top];
}

function pursue(s: Snap, d: Player, seen: Picture): Vec {
	const b = seen.pass;
	if (b) {
		const read = seen.t - b.thrownAt >= d.ballRead;
		const x = read ? b.x : b.aimX;
		const y = read ? b.y : b.aimY;
		const left = b.arrivesAt - s.t;
		if (hypot(x - d.x, y - d.y) / d.top + 0.15 <= left + 0.15) return settle(s, d, x, y, 0.2);
		// too late for the ball: an angle on the man who catches it
		const vx = seen.offense[b.target * 4 + 2];
		const vy = seen.offense[b.target * 4 + 3];
		return angleOn(s, d, x - vx * Math.max(left, 0), y - vy * Math.max(left, 0), vx, vy);
	}
	return seen.holder === null ? STILL : angleOn(s, d, ...guess(seen, seen.holder, d));
}

// --- coverage

/** The man he covers: the one he was given, or whoever is now that many from the side. */
function assignedTo(s: Snap, step: ManStep | SpyStep, seen: Picture): number {
	const { who } = step;
	if (!('switching' in step && step.switching) || (who.by !== 'L' && who.by !== 'R'))
		return indexOf(s, who, seen);
	return seen.order[indexOf(s, who)];
}

function cover(
	s: Snap,
	d: Player,
	i: number,
	leverage: Leverage,
	depth: Depth,
	seen: Picture
): Vec {
	let [x, y, vx, vy] = guess(seen, i, d);
	const ahead = Math.max(0, C.ANTICIPATE + C.ANTICIPATE_PER_EYES * (d.eyes - 3));
	x += vx * ahead * C.ANTICIPATE_SIDEWAYS;
	y += Math.max(vy, 0) * ahead;
	const toMiddle = x > s.ballX ? -1 : 1;
	const ox = leverage === null ? 0 : leverage === 'inside' ? toMiddle : -toMiddle;
	let ty: number;
	if (depth === 'press') ty = y + 0.6;
	else if (depth === 'under') ty = y - 1;
	else {
		// a cushion, more against a faster man, kept while he runs upfield and given up once he slows or breaks off
		const top = s.offense[i].top;
		const want = Math.max(1, C.CUSHION + C.CUSHION_PER_SPEED * Math.max(0, top - d.top));
		const all = (d.memory.cushion ??= new Map());
		let c = all.get(i);
		if (!c) all.set(i, (c = { yards: Math.max(want, d.y - y), at: s.t }));
		c.yards =
			vy > 0.5 * top
				? Math.max(c.yards, want)
				: Math.max(1, c.yards - C.CUSHION_CLOSE * (s.t - c.at));
		c.at = s.t;
		ty = y + c.yards;
	}
	if (depth !== 'off' && ty < d.y) {
		// lets the man come to him instead of charging at the snap
		ty = Math.max(ty, d.y - C.DOWNHILL_STEP);
		if (s.t - s.snapAt < C.PRESS_WAIT) vy = Math.max(vy, 0);
	}
	return track(s, d, x + ox, ty, vx, vy);
}

/** The man in his zone, kept until he leaves it (`hold`) or for good. */
function zoneMan(s: Snap, d: Player, box: Box, hold: boolean, seen: Picture): number | null {
	const o = seen.offense;
	const now = d.memory.man ?? null;
	if (now !== null && now !== seen.holder) {
		if (
			!hold ||
			inBox(o[now * 4] - s.ballX, o[now * 4 + 1] - s.los, [
				box[0] - 1,
				box[1] + 1,
				box[2] - 1,
				box[3] + 1
			])
		)
			return now;
	}
	let best: number | null = null;
	let bestGap = Infinity;
	for (let i = 0; i < s.size; i++) {
		if (i === seen.holder) continue;
		const [x, y] = guess(seen, i, d);
		if (!inBox(x - s.ballX, y - s.los, box)) continue;
		const gap = hypot(o[i * 4] - d.x, o[i * 4 + 1] - d.y);
		if (gap < bestGap) [best, bestGap] = [i, gap];
	}
	return best;
}

/** Stays across from a man, or `aside` yards to his side, coming up no closer than somebody in between lets him. */
function mirror(s: Snap, d: Player, i: number, seen: Picture, aside = 0): Vec {
	const [x, y, vx] = guess(seen, i, d);
	const [ux, uy, gap] = unit(x - d.x, y - d.y);
	let blocked = false;
	for (let j = 0; j < s.size && !blocked; j++) {
		if (j === i) continue;
		const rx = seen.offense[j * 4] - d.x;
		const ry = seen.offense[j * 4 + 1] - d.y;
		const along = rx * ux + ry * uy;
		blocked = 0 < along && along < Math.min(gap, 3) && Math.abs(rx * uy - ry * ux) < 1;
	}
	return track(s, d, x + aside, blocked ? d.y : d.y + clamp(y - d.y, -1.5, 1.5), vx, 0);
}

/** How far to the side of a back in the backfield his man waits. One who is outside of him already stays there, and
 *  doesn't come in over him, where the back could run around him. */
function besideBack(s: Snap, d: Player, i: number, seen: Picture): number {
	const [x, , vx] = guess(seen, i, d);
	const off = d.x - x;
	const outside = (x - s.ballX) * Math.sign(off) > -1.5;
	return (outside ? clamp(off, -C.BACK_OUTSIDE, C.BACK_OUTSIDE) : 0) + vx * C.BACK_LEAD;
}

// --- steps

/** Anyone but the man who took the snap has the ball, or he is running with it, and no forward pass has gone up. */
function runShows(s: Snap, seen: Picture): boolean {
	return (
		seen.holder !== null &&
		!seen.thrown &&
		(seen.holder !== s.snapTaker.index || seen.snapTakerRuns)
	);
}

function act(s: Snap, d: Player, step: Step, seen: Picture): Vec | null {
	const m = d.memory;
	if (
		(step.op === 'man' || step.op === 'zone' || step.op === 'spy') &&
		step.run &&
		(m.playingRun || runShows(s, seen))
	) {
		if (!seen.fooled) m.playingRun = true;
		if (!seen.thrown) return pursue(s, d, seen);
	}
	switch (step.op) {
		case 'to':
			return d.queue[0]?.op === 'to'
				? runTo(s, d, step, d.queue[0], 'D')
				: seek(s, d, s.ballX + step.x, s.los + step.y, true, 0.4);
		case 'wait':
			return s.t >= step.until - 1e-9 ? null : STILL;
		case 'tackle':
			return pursue(s, d, seen);
		case 'rush': {
			if (seen.holder === null || s.handedOff) return pursue(s, d, seen);
			const [x, y] = guess(seen, seen.holder, d);
			return chase(d, x + rushOffset(s, d), y);
		}
		case 'man': {
			const i = assignedTo(s, step, seen);
			if (seen.holder === i) return pursue(s, d, seen);
			// a man who hangs back behind the line is watched, not covered
			const hangsBack =
				!seen.thrown &&
				!s.handedOff &&
				seen.offense[i * 4 + 1] < s.los - 2 &&
				seen.offense[i * 4 + 3] < 2;
			return hangsBack
				? mirror(s, d, i, seen, besideBack(s, d, i, seen))
				: cover(s, d, i, step.leverage, step.depth, seen);
		}
		case 'spy':
			return mirror(s, d, assignedTo(s, step, seen), seen);
		case 'zone': {
			m.home ??= [d.x, d.y];
			m.man = zoneMan(s, d, step.box, step.mode === 'hold', seen);
			return m.man === null
				? settle(s, d, m.home[0], m.home[1], 0.4)
				: cover(s, d, m.man, step.leverage, step.depth, seen);
		}
		default:
			return null;
	}
}

/** Has he taken a fake for a run, and not yet seen through it? */
function fooled(s: Snap, d: Player, seen: Picture): boolean {
	return (
		seen.fake !== null &&
		!seen.thrown &&
		d.runSeenAt !== null &&
		s.t - d.runSeenAt < C.BITE - C.BITE_PER_EYES * d.eyes
	);
}

export function defenseMove(s: Snap, d: Player, seen: Picture): Vec {
	if (s.engagements.has(d.index)) return STILL;
	if (d.pursuing) return pursue(s, d, seen);
	// he plays the faked runner as if he had the ball
	if (fooled(s, d, seen))
		seen = { ...seen, holder: seen.fake, fake: null, run: true, fooled: true };
	const h = seen.holder;
	if (
		h !== null &&
		!seen.thrown &&
		(h !== s.snapTaker.index || seen.snapTakerRuns) &&
		seen.offense[h * 4 + 1] >= s.los - C.CRASH_Y &&
		Math.abs(seen.offense[h * 4] - d.x) <= C.CRASH_X
	) {
		return pursue(s, d, seen);
	}
	if (!seen.run) d.runSeenAt = null;
	else d.runSeenAt ??= s.t;
	const readTime = C.RUN_READ - C.RUN_READ_PER_EYES * d.eyes;
	let since = seen.run ? s.t - d.runSeenAt! : -1;
	if (seen.fake !== null && since > readTime + C.BITE - C.BITE_PER_EYES * d.eyes) since = -1; // he has seen through it
	if (since >= readTime - 1e-9) {
		// he has read a run: everyone not on a man or in a zone comes up
		if (!d.current && d.queue.length) nextStep(s, d);
		if (d.current?.op !== 'man' && d.current?.op !== 'zone') {
			if (seen.fake === null) return pursue(s, d, seen);
			const x = seen.offense[seen.fake * 4];
			return settle(s, d, x + (d.x - x) * 0.5, Math.max(s.los + 1, Math.min(d.y, s.los + 3)));
		}
	}
	return runSteps(
		s,
		d,
		(step) => act(s, d, step, seen),
		() => pursue(s, d, seen)
	);
}
