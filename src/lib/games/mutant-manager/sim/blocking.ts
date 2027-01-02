// Blocks: who takes whom, how long he holds him, and where the two of them go.

import * as C from './constants.js';
import { clamp, cos, exp, hypot, radians, sin, sum } from './math.js';
import { STILL, chase, seek, settle, track, unit } from './movement.js';
import { heading, type BlockStep } from './play.js';
import { distance, type Engagement, type Player, type Snap, type Vec } from './state.js';
import { hasPassLeft } from './steps.js';

/** A blocker too far behind a defender has no hold of him. */
const canHold = (front: number) => front >= C.FRONT_NONE;

/** He has the ball and may still throw it. */
export function isLooking(s: Snap, p: Player): boolean {
	return p === s.holder && !s.handedOff && !s.thrown && !p.runningFree;
}

function mayPass(s: Snap): boolean {
	const h = s.holder;
	return h !== null && isLooking(s, h) && (h.passer || hasPassLeft(h));
}

/** The play is a run as far as the blocks go. */
const isRun = (s: Snap) => s.runOn || s.handedOff;

// --- where a defender wants to go

/** How far to one side of the passer an outside rusher aims while he is still in front of him. */
export function rushOffset(s: Snap, d: Player): number {
	const step = d.current;
	if (
		step?.op !== 'rush' ||
		!step.side ||
		!s.holder ||
		s.handedOff ||
		s.thrown ||
		d.y < s.holder.y + 1
	)
		return 0;
	return step.side === 'left' ? -C.RUSH_SIDE_OFFSET : C.RUSH_SIDE_OFFSET;
}

function goalOf(s: Snap, d: Player): Vec {
	if (s.holder) return [s.holder.x + rushOffset(s, d), s.holder.y];
	if (s.ball?.inAir) return [s.ball.x, s.ball.y];
	return [d.x, d.y - 1];
}

/** How squarely a blocker is between a defender and where he wants to go. */
function frontness(s: Snap, b: Player, d: Player): number {
	const [gx, gy] = goalOf(s, d);
	const [ux, uy] = unit(gx - d.x, gy - d.y);
	const [bx, by] = unit(b.x - d.x, b.y - d.y);
	return bx * ux + by * uy;
}

// --- picking a man and getting to him

/** Just in front of a defender, on his way to the ball. */
function getInFront(s: Snap, p: Player, d: Player): Vec {
	const [gx, gy] = s.holder
		? [s.holder.x + C.GUARD_ANTICIPATE * rushOffset(s, d), s.holder.y]
		: s.ball?.inAir
			? [s.ball.x, s.ball.y]
			: [p.x, p.y];
	const [ux, uy, d1] = unit(gx - d.x, gy - d.y);
	const k = Math.min(0.8, d1);
	return chase(p, d.x + ux * k, d.y + uy * k);
}

function driveInto(p: Player, d: Player, ux: number, uy: number): Vec {
	return chase(p, d.x - ux * 0.8, d.y - uy * 0.8);
}

function goAt(s: Snap, p: Player, d: Player, step: BlockStep): Vec {
	if (step.mode === 'guard') return getInFront(s, p, d);
	if (step.mode === 'chip') {
		// where he will be by then
		const t = distance(p, d) / (2 * p.top);
		return chase(p, d.x + d.vx * t, d.y + d.vy * t);
	}
	const [ux, uy] = unit(d.x - p.x, d.y - p.y);
	return driveInto(p, d, ux, uy);
}

/** The defender "L2" or "C" means for this blocker, by where they lined up. */
function countedMan(s: Snap, p: Player, at: NonNullable<BlockStep['count']>): Player | null {
	const middle = s.offenseStart[s.center.index][0];
	const [px, py] = s.offenseStart[p.index];
	const line: { d: Player; over: boolean; gap: number }[] = [];
	s.defenseStart.forEach(([x, y], i) => {
		if (y > s.los + C.COUNT_DEPTH + 1e-9) return;
		const v = x - middle;
		const over = Math.abs(v) <= C.COUNT_OVER;
		// the man over the center is the first to the right
		if (at.side === 'C' ? over : at.side === 'L' ? v < -C.COUNT_OVER : v >= -C.COUNT_OVER)
			line.push({ d: s.defense[i], over, gap: Math.abs(v) });
	});
	line.sort((a, b) => +b.over - +a.over || a.gap - b.gap || a.d.index - b.d.index);
	const found = line[Math.max(0, at.n - 1)]?.d;
	if (found) {
		const [x, y] = s.defenseStart[found.index - s.size];
		if (hypot(x - px, y - py) <= C.COUNT_REACH + 1e-9) return found;
	}
	let best: Player | null = null;
	let bestScore = Infinity;
	s.defenseStart.forEach(([x, y], i) => {
		if (y > s.los + C.COUNT_FALLBACK_DEPTH + 1e-9 || Math.abs(x - px) > C.COUNT_REACH + 1e-9)
			return;
		const score = hypot(x - px, y - py) + C.CLAIMED_PENALTY * s.claims(p, s.defense[i]);
		if (score < bestScore) [best, bestScore] = [s.defense[i], score];
	});
	return best;
}

function directionScore(s: Snap, p: Player, d: Player, ux: number, uy: number): number {
	const vx = d.x - p.x;
	const vy = d.y - p.y;
	if (vx * ux + vy * uy < -1.5) return Infinity;
	const aside = Math.abs(vx * uy - vy * ux);
	if (p.climbed)
		return s.engagements.has(d.index)
			? Infinity
			: hypot(vx, vy) + C.CLIMB_ACROSS * aside + C.CLAIMED_PENALTY * s.claims(p, d);
	const dropping = d.y > s.los + 4 && d.vy > -0.5;
	return (
		hypot(vx, vy) + aside + C.CLAIMED_PENALTY * s.claims(p, d) + (dropping ? C.DEEP_PENALTY : 0)
	);
}

export function block(s: Snap, p: Player, step: BlockStep): Vec {
	p.blocking = true;
	const m = p.memory;
	if (step.near) {
		// whoever is closest to the spot, until he gets away
		const x = s.ballX + step.near[0];
		const y = s.los + step.near[1];
		if (!m.target || s.isImmune(m.target, p)) {
			m.target = null;
			let gap = Infinity;
			for (const d of s.defense) {
				const g = hypot(d.x - x, d.y - y);
				if (g < gap && !s.isImmune(d, p)) [m.target, gap] = [d, g];
			}
		}
		p.target = m.target;
		return p.target ? goAt(s, p, p.target, step) : settle(s, p, x, y);
	}
	if (step.count) {
		if (m.assigned === undefined) m.assigned = countedMan(s, p, step.count);
		const d = m.assigned;
		if (d && !s.isImmune(d, p) && !(step.mode === 'guard' && d.y > s.los + 4)) {
			p.target = d;
			return goAt(s, p, d, step);
		}
	}
	const [ux, uy] = heading(step.dir);
	const now = m.target ?? null;
	const lost = !now || s.isImmune(now, p);
	if (lost || s.t >= (m.retargetAt ?? 0)) {
		m.retargetAt = s.t + C.RETARGET;
		let best: Player | null = null;
		let bestScore = Infinity;
		for (const d of s.defense) {
			if (s.isImmune(d, p)) continue;
			const score = directionScore(s, p, d, ux, uy);
			if (score < bestScore) [best, bestScore] = [d, score];
		}
		if (best) {
			if (lost || bestScore < directionScore(s, p, now, ux, uy) - C.SWITCH_GAIN) m.target = best;
		} else if (lost) m.target = null;
	}
	const d = (p.target = m.target ?? null);
	if (!d) {
		m.home ??= [p.x + 1.5 * ux, p.y + 1.5 * uy];
		return settle(s, p, m.home[0], m.home[1]);
	}
	return step.mode === 'push' ? driveInto(p, d, ux, uy) : goAt(s, p, d, step);
}

/** Goes to knock a man off his stride. Null once he has, or when he can't get to him. */
export function chip(s: Snap, p: Player, step: BlockStep): Vec | null {
	if (!p.memory.chipped && s.t - p.startedAt < C.CHIP_LIMIT) {
		const v = block(s, p, step);
		const d = p.target;
		if (d && canHold(frontness(s, p, d))) {
			const [ux, uy, gap] = unit(d.x - p.x, d.y - p.y);
			const closing = p.top - d.vx * ux - d.vy * uy;
			if (gap - C.CONTACT <= closing * C.CHIP_WITHIN) return v;
		}
	}
	p.blocking = false;
	return null;
}

/** He hits him and is free to go on. A man somebody else has hold of is held that much longer. */
function hit(s: Snap, p: Player, d: Player): void {
	const [ux, uy] = unit(d.x - p.x, d.y - p.y);
	const into = Math.max(0, p.vx * ux + p.vy * uy);
	p.vx -= into * ux;
	p.vy -= into * uy;
	const time = clamp(C.CHIP + C.CHIP_PER_ABS * (p.abs - d.abs), C.CHIP_MIN, C.CHIP_MAX);
	d.stunnedUntil = Math.max(d.stunnedUntil, s.t + time);
	const e = s.engagements.get(d.index);
	if (e) {
		e.vx = e.vy = 0;
		e.helped += time;
		e.shedAt += time;
	} else {
		d.vx = ux * C.CHIP_SHOVE;
		d.vy = uy * C.CHIP_SHOVE;
	}
	s.keepApart(d, p);
	p.memory.chipped = true;
	p.blocking = false;
	s.log({ type: 'chip', blocker: p.index, defender: d.index });
}

/** Gets in front of the runner and takes the first free man who threatens him. */
export function leadBlock(s: Snap, p: Player, runner: Player): Vec {
	p.blocking = true;
	const speed = hypot(runner.vx, runner.vy);
	const f = Math.min(1, speed / runner.top);
	const moving = speed > 1e-6;
	const [ux, uy] = unit(
		(moving ? runner.vx / speed : 0) * f,
		(moving ? runner.vy / speed : 0) * f + (1 - f) + 0.3
	);
	const wide = Math.abs(s.offenseStart[p.index][0] - s.ballX) >= C.LEAD_WIDE_X;
	const how = wide ? C.LEAD_WIDE : C.LEAD;
	const x = runner.x + runner.vx * how.look;
	let y = runner.y + runner.vy * how.look;
	if (wide) y = Math.max(y, s.los) + how.up;
	let best: Player | null = null;
	let bestScore = Infinity;
	for (const d of s.defense) {
		if (s.engagements.has(d.index) || s.isImmune(d, p)) continue;
		const rx = d.x - runner.x;
		const ry = d.y - runner.y;
		if (rx * ux + ry * uy < -0.5 || hypot(rx, ry) > how.range) continue;
		const score =
			hypot(d.x - x, d.y - y) + C.LEAD_MINE * distance(d, p) + C.LEAD_CLAIMED * s.claims(p, d);
		if (score < bestScore) [best, bestScore] = [d, score];
	}
	if (best && bestScore < how.limit) {
		p.target = best;
		return getInFront(s, p, best);
	}
	p.target = null;
	// out ahead, a yard to his own side of the runner's lane
	const side = (p.x - runner.x) * uy - (p.y - runner.y) * ux < 0 ? 1 : -1;
	return track(
		s,
		p,
		runner.x + runner.vx * 0.3 + how.ahead * ux + -uy * side * C.LEAD_SIDE,
		runner.y + runner.vy * 0.3 + how.ahead * uy + ux * side * C.LEAD_SIDE,
		runner.vx,
		runner.vy
	);
}

/** Nobody is running yet: gets set just past the line. */
export function setUpToLead(s: Snap, p: Player): Vec {
	p.blocking = true;
	return seek(s, p, p.x, s.los + 1, true) ?? STILL;
}

// --- coming off a double-team

/** Who will run with it: the man the holder is about to give it to, or the holder. */
function runnerToBe(s: Snap): Player | null {
	const h = s.holder;
	if (!h) return null;
	for (const step of h.script) {
		if (step.op === 'handoff' || step.op === 'pitch') return s.byId.get(step.to) ?? h;
		if (step.op === 'pass' || step.op === 'fake') break;
	}
	return h;
}

/** Two pushing one man: the one farther from the runner goes on to the next free defender. */
export function climb(s: Snap, p: Player): void {
	const step = p.block;
	if (step?.mode !== 'push' || step.near || step.count || p.climbed) return;
	const d = p.engaged ?? p.memory.target;
	const e = d && s.engagements.get(d.index);
	if (!d || !e) return;
	const others = e.blockers.filter((q) => q !== p);
	if (!others.length || (p.engaged && s.t - (e.doubledAt ?? s.t) < C.CLIMB_AFTER - 1e-9)) return;
	const r = runnerToBe(s);
	if (!r || r === p || (isLooking(s, s.holder!) && hasPassLeft(s.holder!))) return;
	const mine = distance(p, r);
	if (others.some((q) => distance(q, r) > mine || (distance(q, r) === mine && q.index > p.index)))
		return;
	if (e.weight * (combinedAbs(others) - d.abs) < 0) return;
	const [ux, uy] = heading(step.dir);
	let next: Player | null = null;
	let bestScore = Infinity;
	for (const q of s.defense) {
		if (s.engagements.has(q.index) || s.isImmune(q, p) || q.y < d.y - 0.5) continue;
		const vx = q.x - p.x;
		const vy = q.y - p.y;
		if (vx * ux + vy * uy < -1.5 || hypot(vx, vy) > C.CLIMB_RANGE || s.claims(p, q)) continue;
		const score =
			hypot(vx, vy) +
			C.CLIMB_ACROSS * Math.abs(vx * uy - vy * ux) +
			C.CLIMB_THREAT * distance(q, r);
		if (score < bestScore) [next, bestScore] = [q, score];
	}
	if (!next) return;
	if (p.engaged) {
		release(s, p);
		s.log({ type: 'climb', blocker: p.index, defender: d.index });
		// the man left on him holds him as long as one blocker does
		e.shedAt = Math.max(s.t + C.SHED_MIN, e.since + holdTime(s, e, d));
	}
	p.climbed = true;
	p.memory.target = next;
	p.memory.retargetAt = s.t + C.RETARGET;
}

// --- hold of him

function combinedAbs(blockers: Player[]): number {
	return combined(blockers.map((b) => b.abs));
}

/** The strongest counts in full, each other one for a set amount and a share. */
function combined(strengths: number[]): number {
	strengths.sort((a, b) => b - a);
	return (
		strengths[0] +
		sum(
			strengths.slice(1).map((v) => (v > 0 ? C.SECOND_BLOCKER + C.SECOND_BLOCKER_PER_ABS * v : 0))
		)
	);
}

function holdTime(s: Snap, e: Engagement, d: Player): number {
	const push = isPushed(e);
	const guard = e.blockers.some((b) => b.block?.mode === 'guard') ? C.GUARD_HOLD : 1;
	const kind =
		mayPass(s) && !isRun(s)
			? push
				? C.PUSH_HOLD * C.PUSH_HOLD_PASSER
				: guard
			: (push ? C.PUSH_HOLD : guard) * (e.weight === 1 ? C.RUN_HOLD : 1);
	const gap = e.weight * (combinedAbs(e.blockers) - d.abs);
	return (
		e.helped +
		e.spread *
		kind *
		clamp(C.SHED + C.SHED_PER_ABS * gap - C.SHED_PER_HIPS * (d.hips - 3), C.SHED_MIN, C.SHED_MAX)
	);
}

/** Everyone on him is on a push block. */
function isPushed(e: Engagement): boolean {
	return e.blockers.every((b) => b.block?.mode === 'push');
}

function engage(s: Snap, p: Player, d: Player): void {
	let e = s.engagements.get(d.index);
	if (!e) {
		const nearBall = Math.abs(d.x - s.ballX) <= C.BOX_X && d.y <= s.los + C.BOX_Y;
		e = {
			blockers: [],
			since: s.t,
			doubledAt: null,
			shedAt: 0,
			spread: 1 + C.SHED_SPREAD * (2 * s.rng.random() - 1),
			weight: nearBall ? 1 : C.OPEN_FIELD_ABS,
			helped: 0,
			vx: d.vx,
			vy: d.vy,
			workSide: null,
			upfieldSince: null
		};
		s.engagements.set(d.index, e);
	}
	e.blockers.push(p);
	p.engaged = d;
	if (e.blockers.length === 2) e.doubledAt = s.t;
	e.shedAt = e.since + holdTime(s, e, d);
	s.log({ type: 'engage', blocker: p.index, defender: d.index });
}

/** Free blockers get hold of whoever they have run into. */
export function lockUp(s: Snap): void {
	for (const p of s.offense) {
		if (!p.blocking || p.engaged || p === s.holder || p.downUntil > s.t) continue;
		// a lead blocker, or one who has come off a double-team, doesn't join a block somebody else has
		const alone = p.climbed || !p.block;
		let best: Player | null = null;
		let bestGap = Infinity;
		for (const d of s.defense) {
			const taken = s.engagements.has(d.index);
			if (alone && taken) continue;
			const gap = distance(d, p);
			if (
				gap > C.CONTACT + (d === p.target && taken ? C.DOUBLE_TEAM_REACH : 0) ||
				s.isImmune(d, p) ||
				!canHold(frontness(s, p, d))
			)
				continue;
			const score = gap - (d === p.target ? 0.5 : 0);
			if (score < bestGap) [best, bestGap] = [d, score];
		}
		if (best) (p.block?.mode === 'chip' ? hit : engage)(s, p, best);
	}
}

/** A blocker lets go. */
function release(s: Snap, p: Player): void {
	const d = p.engaged;
	if (!d) return;
	const e = s.engagements.get(d.index);
	if (e) {
		e.blockers = e.blockers.filter((b) => b !== p);
		if (!e.blockers.length) s.engagements.delete(d.index);
	}
	s.keepApart(d, p);
	p.engaged = null;
}

/** A defender gets away from everyone. */
function breakFree(s: Snap, index: number, how: 'shed' | 'slip'): void {
	const d = s.players[index];
	const { blockers } = s.engagements.get(index)!;
	s.engagements.delete(index);
	for (const b of blockers) {
		b.engaged = null;
		s.keepApart(d, b);
	}
	s.log({ type: how, defender: index, blockers: blockers.map((b) => b.index) });
}

export function shedBlocks(s: Snap): void {
	for (const index of [...s.engagements.keys()].sort((a, b) => a - b)) {
		const e = s.engagements.get(index)!;
		if (s.t < e.shedAt - 1e-9) continue;
		if (isPushed(e) && mayPass(s) && !isRun(s)) {
			// past a push block, he is on the passer at once
			const d = s.players[index];
			const [gx, gy] = goalOf(s, d);
			const [ux, uy] = unit(gx - d.x, gy - d.y);
			d.vx = ux * C.PUSH_SWIM * d.top;
			d.vy = uy * C.PUSH_SWIM * d.top;
		}
		breakFree(s, index, 'shed');
	}
}

function carryMomentum(s: Snap, e: Engagement, v: [number, number]): void {
	const k = C.RUSH_MOMENTUM * exp(-(s.t - e.since) / C.RUSH_MOMENTUM_TIME);
	v[0] += e.vx * k;
	v[1] += e.vy * k;
}

/** A defender and his blockers move as one. Sets the speed of each. */
export function moveBlocks(s: Snap): void {
	const run = isRun(s);
	const passing = mayPass(s);
	const slipped: number[] = [];
	for (const [index, e] of s.engagements) {
		const d = s.players[index];
		const { blockers } = e;
		if (run && d.y > s.los + C.UPFIELD) {
			e.upfieldSince ??= s.t;
			e.shedAt = Math.min(e.shedAt, e.upfieldSince + e.spread * C.UPFIELD_HOLD);
		}
		const stunned = d.stunnedUntil > s.t;
		const abs = d.abs - (stunned ? C.SECOND_BLOCKER : 0);
		const pushers = blockers.filter((b) => b.block?.mode === 'push');
		if (pushers.length) {
			const facing = pushers.map((b) => heading(b.block!.dir));
			const [ux, uy] = unit(sum(facing.map((h) => h[0])), sum(facing.map((h) => h[1])));
			const strengths = blockers.map((b) => {
				const [ax, ay] = unit(d.x - b.x, d.y - b.y);
				const front = pushers.includes(b) ? ax * ux + ay * uy : Math.max(0, frontness(s, b, d));
				return b.abs * clamp((front + 0.3) / 0.8, 0, 1);
			});
			const drive = e.weight * (combined(strengths) - abs) + C.PUSH;
			if (drive > 0) {
				const speed =
					Math.min(C.PUSH_MAX, drive * C.RUN_PUSH_PER_ABS) *
					(passing && !run ? C.PUSH_DRIVE_PASSER : 1);
				for (const p of [d, ...blockers]) [p.vx, p.vy] = [ux * speed, uy * speed];
				const front = Math.max(...blockers.map((b) => frontness(s, b, d)));
				e.shedAt -= C.DT * C.PUSH_AROUND * (1 - clamp(front / C.FRONT_FULL, 0, 1));
				continue;
			}
		}
		const gap = e.weight * (combinedAbs(blockers) - abs);
		const [gx, gy] = goalOf(s, d);
		let v: [number, number];
		let mirror: { blocker: Player; x: number; y: number } | null = null;
		if (run && gap > 0 && !pushers.length && blockers.some((b) => b.block?.mode !== 'guard')) {
			// nobody told them which way: they drive him back
			const [ux, uy] = unit(
				d.x - sum(blockers.map((b) => b.x)) / blockers.length,
				d.y - sum(blockers.map((b) => b.y)) / blockers.length
			);
			v = [ux * gap * C.RUN_PUSH_PER_ABS, uy * gap * C.RUN_PUSH_PER_ABS];
		} else {
			// he keeps working toward the ball. A man in front of him holds him, one beside him shoves him wide
			const [ux, uy] = unit(gx - d.x, gy - d.y);
			const fronts = blockers.map((b) => {
				const [bx, by] = unit(b.x - d.x, b.y - d.y);
				return bx * ux + by * uy;
			});
			const front = Math.max(...fronts);
			if (!canHold(front)) {
				slipped.push(index);
				continue;
			}
			const held = blockers.map(
				(b, i) =>
					b.abs * clamp((fronts[i] + C.FRONT_OFFSET) / (C.FRONT_FULL + C.FRONT_OFFSET), 0, 1)
			);
			const edge = e.weight * (combined(held) - abs);
			const loose = 1 - clamp(front / C.FRONT_FULL, 0, 1);
			const protecting = passing && !run;
			let speed = run
				? clamp(-edge * C.RUN_PUSH_PER_ABS, 0, C.RUSH_PUSH_MAX)
				: clamp(
						C.RUSH_PUSH - C.RUSH_PUSH_PER_ABS * edge,
						protecting ? C.RUSH_PUSH_MIN : 0,
						C.RUSH_PUSH_MAX
					);
			speed = stunned ? 0 : speed + C.SIDE_LEAK * d.top * loose;
			v = [ux * speed, uy * speed];
			blockers.forEach((b, i) => {
				if (fronts[i] <= C.FRONT_NONE) return;
				const k = ((C.SIDE_PUSH * b.abs) / 3) * (1 - Math.abs(fronts[i]));
				const [px, py] = unit(d.x - b.x, d.y - b.y);
				v[0] += px * k;
				v[1] += py * k;
			});
			e.shedAt -= C.DT * (protecting ? 1 : C.PUSH_AROUND) * loose;
			if (protecting) {
				// the rusher works his way around, and the man in front of him slides to stay square
				const b = blockers[fronts.indexOf(front)];
				const done = clamp((s.t - e.since) / Math.max(0.3, e.shedAt - e.since), 0, 1);
				e.workSide ??= (b.x - d.x) * uy - (b.y - d.y) * ux > 0 ? 1 : -1;
				const a = e.workSide * radians(C.RUSH_WORK_ANGLE) * done;
				const ca = cos(a);
				const sa = sin(a);
				mirror = {
					blocker: b,
					x: d.x + (ux * ca - uy * sa) * C.CONTACT * 0.95,
					y: d.y + (ux * sa + uy * ca) * C.CONTACT * 0.95
				};
			}
		}
		carryMomentum(s, e, v);
		for (const p of [d, ...blockers]) [p.vx, p.vy] = v;
		if (mirror) {
			const b = mirror.blocker;
			let mx = (mirror.x - b.x) / C.MIRROR_TIME;
			let my = (mirror.y - b.y) / C.MIRROR_TIME;
			const speed = hypot(mx, my);
			const most = C.MIRROR_SPEED * b.top;
			if (speed > most) [mx, my] = [(mx * most) / speed, (my * most) / speed];
			b.vx = v[0] + mx;
			b.vy = v[1] + my;
		}
	}
	for (const index of slipped) breakFree(s, index, 'slip');
}
