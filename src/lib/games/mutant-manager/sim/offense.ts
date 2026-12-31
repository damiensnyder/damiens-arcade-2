// What the offense does, step by step.

import * as C from './constants.js';
import { clearOut, followPath, runFree } from './carrier.js';
import { block, climb, leadBlock, release, setUpToLead } from './blocking.js';
import { clamp, hypot, round } from './math.js';
import { STILL, seek, settle, unit } from './movement.js';
import {
	goesForBall,
	hurried,
	lookToPass,
	planBackward,
	runUnderBall,
	throwBall
} from './passing.js';
import { heading, type Step } from './play.js';
import { runOn, runTo } from './route.js';
import { distance, type Player, type Snap, type Vec } from './state.js';
import { giverOf, hasBallWorkLeft, outlook, runSteps } from './steps.js';

/** Somebody is running with it for good, so everyone else blocks for him. Settled once a tick, the first time it matters. */
function leadBlocking(s: Snap): boolean {
	if (s.leading.tick !== s.tick) {
		const h = s.holder;
		const now =
			h !== null &&
			!s.ball?.inAir &&
			(s.caught || h.runningFree || h.y >= s.los || (s.handedOff && !hasBallWorkLeft(h)));
		s.leading = { tick: s.tick, now };
	}
	return s.leading.now;
}

/** He has the ball to run with, not to give to somebody. */
function isRunner(s: Snap, p: Player): boolean {
	return s.handedOff || s.caught || p.runningFree || p.y >= s.los || !hasBallWorkLeft(p);
}

/** Up to a man who is moving, slowing down as he gets there. */
function approach(p: Player, x: number, y: number, slowest: number): Vec {
	const [ux, uy, d] = unit(x - p.x, y - p.y);
	const speed = Math.min(p.top, Math.max(slowest, d * 2.5));
	return [ux * speed, uy * speed];
}

/** Stays where the runner can hand or pitch it to him. */
function trail(s: Snap, p: Player, runner: Player): Vec {
	const g = giverOf(s, p);
	if (g?.from === runner && g.how === 'handoff') {
		return distance(runner, p) <= C.HANDOFF_RANGE * 0.8
			? [runner.vx, runner.vy]
			: approach(p, runner.x, runner.y, 1.5);
	}
	if (!s.runOn) return STILL;
	const side = p.x >= runner.x ? 1 : -1;
	return (
		seek(s, p, clamp(runner.x + side * 5, 1, s.width - 1), runner.y - 2, true) ?? [
			runner.vx,
			runner.vy
		]
	);
}

/** The most open spot nearby, looked at again every 0.3 seconds. */
function findOpen(s: Snap, p: Player): Vec {
	const m = p.memory;
	if (s.t >= (m.openCheckAt ?? 0)) {
		m.openCheckAt = s.t + 0.3;
		m.openSpot = [p.x, p.y];
		const spots: Vec[] = [m.openSpot];
		for (let k = 0; k < 12; k++) {
			const [ux, uy] = OPEN_DIRECTIONS[k];
			for (const r of [C.OPEN_SPACE / 2, C.OPEN_SPACE]) spots.push([p.x + r * ux, p.y + r * uy]);
		}
		let bestScore = -Infinity;
		for (const [x, y] of spots) {
			if (x < 1 || x > s.width - 1 || y > C.END_ZONE - 0.5 || y < s.los) continue;
			const gap = Math.min(...s.defense.map((d) => hypot(x - d.x, y - d.y)));
			const score = Math.min(gap, 6) - 0.1 * hypot(x - p.x, y - p.y);
			if (score > bestScore) [bestScore, m.openSpot] = [score, [x, y]];
		}
	}
	return settle(s, p, m.openSpot![0], m.openSpot![1]);
}
const OPEN_DIRECTIONS = Array.from({ length: 12 }, (_, k) => heading(k * 30));

/** Is his man near enough for a fake, without a step up toward the line? */
const meets = (p: Player, to: Player) =>
	hypot(to.x - p.x, Math.min(to.y - p.y, 0)) <= C.HANDOFF_RANGE;

/** On a reverse, he hands it over as they pass each other, though he was to meet the other man farther on. */
function passingBy(s: Snap, p: Player): boolean {
	const next = p.queue[0];
	if (s.holder !== p || p === s.snapTaker || s.caught || next?.op !== 'handoff') return false;
	const gap = distance(s.byId.get(next.to)!, p);
	const before = p.memory.lastGap ?? gap;
	p.memory.lastGap = gap;
	return gap <= C.REVERSE_RANGE && gap > before;
}

function fakeTo(s: Snap, p: Player, to: Player): void {
	s.fakeUntil = s.t + C.FAKE_SHOWS;
	s.fakeTo = to;
	p.passer = true;
	s.log({ type: 'fake', from: p.index, to: to.index });
}

function act(s: Snap, p: Player, step: Step): Vec | null {
	const h = s.holder;
	const mine = h === p;
	// he hasn't got a grip on the snap yet
	if (
		mine &&
		s.t < s.readyAt - 1e-9 &&
		(step.op === 'handoff' ||
			step.op === 'pitch' ||
			step.op === 'fake' ||
			step.op === 'pass' ||
			step.op === 'scramble')
	) {
		return STILL;
	}
	switch (step.op) {
		case 'to':
			// no time to finish his drop
			if (
				mine &&
				s.t >= s.heldSince &&
				p.queue[0]?.op === 'pass' &&
				!s.caught &&
				hurried(s, p, C.DROP_SPACE)
			)
				return null;
			// the man he is to fake to is there already, so he does it on the way
			if (mine && s.t >= s.readyAt && !s.thrown && p.queue[0]?.op === 'fake') {
				const to = s.byId.get(p.queue[0].to)!;
				if (to !== p && meets(p, to)) {
					p.queue.shift();
					fakeTo(s, p, to);
				}
			}
			if (passingBy(s, p)) return null;
			return mine && s.t >= s.snapAt && isRunner(s, p)
				? followPath(s, p, s.ballX + step.x, s.los + step.y, false, outlook(s, p, p.queue)[0])
				: runTo(s, p, step, outlook(s, p, p.queue)[0]);
		case 'go': {
			if (!mine || !isRunner(s, p)) return runOn(p, step.dir);
			const [ux, uy] = heading(step.dir);
			return followPath(s, p, p.x + 10 * ux, p.y + 10 * uy, true);
		}
		case 'wait':
			return s.t >= step.until - 1e-9 ? null : STILL;
		case 'sit':
			return mine ? null : STILL;
		case 'open':
			return mine ? null : findOpen(s, p);
		case 'block':
			return mine || (step.release !== null && s.t - p.startedAt >= step.release - 1e-9)
				? null
				: block(s, p, step);
		case 'lead': {
			if (mine) return null;
			if (!h) return s.ball?.inAir ? leadBlock(s, p, s.ball.target) : STILL;
			const runner = step.to ? s.byId.get(step.to)! : null;
			if (runner && runner !== p && h !== runner && !isRunner(s, h)) return leadBlock(s, p, runner);
			return runner || isRunner(s, h) ? leadBlock(s, p, h) : setUpToLead(s, p);
		}
		case 'hold':
			if (mine || !giverOf(s, p)) return null;
			return h ? trail(s, p, h) : STILL;
		case 'take': {
			if (mine) return null;
			const g = step.here ? null : giverOf(s, p);
			if (g?.how === 'handoff' && (g.from !== h || s.handedOff || s.thrown)) {
				// his man isn't the one who took the snap: stay with him until the ball gets there
				p.startedAt = s.t;
				return trail(s, p, g.from);
			}
			if (!h || s.thrown || s.t - p.startedAt > 3) return null;
			if (step.here) return STILL;
			// once there he runs on, and gets it on the move
			return distance(h, p) <= C.HANDOFF_RANGE ? null : approach(p, h.x, h.y, 1.5);
		}
		case 'handoff': {
			const to = s.byId.get(step.to)!;
			if (!mine || to === p) return null;
			const gap = distance(to, p);
			const waited = s.t - p.startedAt;
			if (s.caught) {
				// no going back for the other man past the line: run on until he is close and not ahead
				if (waited > 2) return null;
				if (gap > C.HANDOFF_RANGE || to.y > p.y + 1e-6) {
					const [vx, vy] = runFree(s, p);
					return [vx * 0.6, vy * 0.6];
				}
			}
			if (waited > 2.5) return null;
			const reach = p === s.snapTaker || s.caught ? C.HANDOFF_RANGE : C.REVERSE_RANGE;
			if (gap <= reach && (p.y < s.los || to.y <= p.y + 1e-6)) {
				s.give(to);
				s.handedOff = true;
				s.handedFrom = { player: p, at: s.t };
				s.log({
					type: 'handoff',
					from: p.index,
					to: to.index,
					x: round(to.x, 1),
					y: round(to.y, 1)
				});
				return null;
			}
			return approach(p, to.x, to.y, 1);
		}
		case 'pitch': {
			const to = s.byId.get(step.to)!;
			if (!mine || to === p || (s.thrown && !s.caught) || s.t - p.startedAt > 2) return null;
			if (to.y <= p.y) {
				throwBall(s, p, to, planBackward(s, p, to));
				return null;
			}
			return s.caught ? runFree(s, p) : STILL;
		}
		case 'fake': {
			const to = s.byId.get(step.to)!;
			if (!mine || to === p || s.thrown) return null;
			// he never steps up to the line or runs after his man: once the man is going away, the fake is made
			const y = Math.min(to.y, p.y);
			const gap = distance(to, p);
			const near = meets(p, to);
			const waited = s.t - p.startedAt;
			const leaving = gap > (p.memory.lastGap ?? gap) + 1e-6 || (to.vy > 1 && to.y > p.y - 0.3);
			p.memory.lastGap = gap;
			if (((near || leaving) && waited >= C.FAKE_MESH) || waited > 2) {
				fakeTo(s, p, to);
				return null;
			}
			return near ? STILL : approach(p, to.x, y, 1);
		}
		case 'pass':
			return lookToPass(s, p, step);
		case 'scramble':
			if (!mine) return null;
			p.memory.dropY ??= p.y;
			if (!p.runningFree && !s.thrown) s.log({ type: 'scramble', who: p.index });
			p.runningFree = true;
			return runFree(s, p);
		default:
			return null;
	}
}

function whenOut(s: Snap, p: Player): Vec {
	if (s.holder === p) {
		p.runningFree = true;
		return runFree(s, p);
	}
	return s.holder && leadBlocking(s) ? leadBlock(s, p, s.holder) : STILL;
}

export function offenseMove(s: Snap, p: Player): Vec {
	const h = s.holder;
	const doStep = (step: Step) => act(s, p, step);
	climb(s, p);
	p.blocking = false;
	if (
		h &&
		h !== p &&
		!p.engaged &&
		!s.ball?.inAir &&
		(s.caught || s.handedOff) &&
		leadBlocking(s) &&
		giverOf(s, p)
	) {
		// still to get the ball, so he doesn't turn into a blocker
		return runSteps(s, p, doStep, () => trail(s, p, h));
	}
	if (p.engaged) {
		const until = p.block?.release ?? null;
		if (until === null || s.t - p.startedAt < until - 1e-9) {
			p.blocking = true;
			return STILL;
		}
		release(s, p);
		p.current = null;
	}
	if (s.ball?.inAir && s.ball.target === p) {
		if (s.ball.afterCut && !goesForBall(s, p, s.ball)) return runSteps(s, p, doStep, () => STILL);
		return runUnderBall(s, p, s.ball);
	}
	if (h === p && p.runningFree) return runFree(s, p);
	const from = s.handedFrom;
	if (h && h !== p && from?.player === p && s.t - from.at < C.CLEAR_OUT_TIME) return clearOut(p, h);
	if (h && h !== p && leadBlocking(s) && p.current?.op !== 'block' && p.current?.op !== 'lead')
		return leadBlock(s, p, h);
	return runSteps(s, p, doStep, () => whenOut(s, p));
}
