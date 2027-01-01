// Passes: whether a man is open, where the throw goes, and who comes down with it.

import * as C from './constants.js';
import { clamp, exp, hypot, log, pow, round } from './math.js';
import { unit } from './movement.js';
import { reachTime, runFree, runTime, scrambleGain } from './carrier.js';
import { inBox, type PassStep } from './play.js';
import { forecast } from './route.js';
import { distance, type Ball, type Player, type Snap, type Vec } from './state.js';
import { fromFirstBallStep } from './steps.js';
import { knockLoose, recoverer } from './tackling.js';

interface Throw {
	x: number;
	y: number;
	/** Seconds in the air. */
	flight: number;
	open: boolean;
	/** Nobody can bat it down on the way. */
	clear: boolean;
	lob: boolean;
	/** He makes a cut while the ball is on its way. */
	afterCut: boolean;
	/** How fast he'll be going when it gets there, and which way. */
	speed: number;
	way: Vec;
	/** As far as the passer can throw it, the way he is moving. */
	range: number;
}

const throwSpeed = (p: Player) => C.BALL_SPEED + C.BALL_SPEED_PER_ARMS * p.arms;
const longestThrow = (p: Player) => C.MAX_THROW + C.MAX_THROW_PER_ARMS * p.arms;

/** What is left of his arm when he is moving away from where he throws. */
function armLeft(p: Player, x: number, y: number): number {
	const [ux, uy] = unit(x - p.x, y - p.y);
	return clamp(1 + C.ARM_PER_RETREAT * (p.vx * ux + p.vy * uy), 0.3, 1);
}

function heightAt(t: number, flight: number, f: number): number {
	return (
		C.RELEASE_HEIGHT + (C.CATCH_HEIGHT - C.RELEASE_HEIGHT) * f + 0.5 * C.GRAVITY * t * (flight - t)
	);
}

/** Share of the way there, and yards off the ground. */
export function ballAt(
	b: Ball,
	now: number
): { x: number; y: number; height: number; left: number } {
	const flight = Math.max(1e-6, b.arrivesAt - b.thrownAt);
	const t = clamp(now - b.thrownAt, 0, flight);
	const f = clamp((now - b.thrownAt) / flight, 0, 1);
	return {
		x: b.fromX + (b.x - b.fromX) * f,
		y: b.fromY + (b.y - b.fromY) * f,
		height: heightAt(t, flight, t / flight),
		left: hypot(b.x - b.fromX, b.y - b.fromY) * (1 - f)
	};
}

// --- is he open?

/**
 * What a passer goes by: every defender where he was a moment ago, carried forward from there. Puts them there while
 * `look` runs.
 */
function asSeen<T>(s: Snap, p: Player, look: () => T): T {
	const lag = Math.max(0, C.SEE_LAG - C.SEE_LAG_PER_EYES * (p.eyes - 3));
	if (lag <= 0) return look();
	const now = s.history.length - 1;
	const real = s.defense.map((d) => [d.x, d.y, d.vx, d.vy]);
	const ticks = lag / C.DT;
	const i = Math.trunc(ticks);
	const f = ticks - i;
	const a = s.history[Math.max(0, now - i)].defense;
	const b = s.history[Math.max(0, now - i - 1)].defense;
	s.defense.forEach((d, n) => {
		const mix = (j: number) => a[n * 4 + j] * (1 - f) + b[n * 4 + j] * f;
		d.vx = mix(2);
		d.vy = mix(3);
		d.x = mix(0) + d.vx * lag;
		d.y = mix(1) + d.vy * lag;
	});
	const answer = look();
	s.defense.forEach((d, n) => ([d.x, d.y, d.vx, d.vy] = real[n]));
	return answer;
}

/** Would anyone be in the way of the ball while it is low enough to reach? */
function laneClear(s: Snap, p: Player, x: number, y: number, flight: number): boolean {
	const yards = hypot(x - p.x, y - p.y);
	if (yards < 1e-6) return true;
	const n = Math.max(2, Math.trunc(flight / 0.1));
	for (let k = 1; k < n; k++) {
		const t = (flight * k) / n;
		const f = t / flight;
		if (yards * (1 - f) <= C.BAT_END) break;
		if (heightAt(t, flight, f) > C.BAT_HEIGHT) continue;
		const bx = p.x + (x - p.x) * f;
		const by = p.y + (y - p.y) * f;
		for (const d of s.defense)
			if (hypot(d.x + d.vx * t - bx, d.y + d.vy * t - by) <= C.BAT_RADIUS + 0.3) return false;
	}
	return true;
}

function throwAt(s: Snap, p: Player, to: Player, speed: number, range: number): Throw | null {
	const path = forecast(s, to);
	const met = path.meet(p.x, p.y, speed);
	if (!met) return null;
	const { x, y, time: flight, from } = met;
	let open = x >= 0 && x <= s.width && y <= C.END_ZONE && hypot(x - p.x, y - p.y) <= range;
	if (open) {
		const margin =
			Math.max(
				C.OPEN_MARGIN_MIN,
				C.OPEN_MARGIN -
					C.OPEN_MARGIN_PER_ARMS * (p.arms - 3) -
					C.OPEN_MARGIN_PER_HANDS * (to.hands - 3)
			) +
			C.OPEN_MARGIN_DEEP * Math.max(0, flight - C.DEEP_FLIGHT) -
			s.forcing;
		open = !s.defense.some((d) => reachTime(s, d, x, y, C.OPEN_CONTEST_RADIUS) < flight + margin);
	}
	const [ux, uy, yards] = unit(x - from[0], y - from[1]);
	if (open) {
		// nobody standing between him and the ball either
		open =
			yards <= 1 ||
			!s.defense.some((d) => {
				const rx = d.x - from[0];
				const ry = d.y - from[1];
				const along = rx * ux + ry * uy;
				return (
					0.3 < along && along < yards - 0.3 && Math.abs(rx * uy - ry * ux) < C.PATH_BLOCK_RADIUS
				);
			});
	}
	return {
		x,
		y,
		flight,
		open,
		clear: laneClear(s, p, x, y, flight),
		lob: false,
		afterCut: path.cuts.some((k) => k * C.DT < flight),
		speed: met.speed,
		way: [ux, uy],
		range
	};
}

/** The throw he would make to a man right now: his hardest, over anyone in the lane, or a softer one that gains more. */
function planThrow(s: Snap, p: Player, to: Player): Throw | null {
	return asSeen(s, p, () => {
		const arm = armLeft(p, to.x, to.y);
		const top = throwSpeed(p) * arm;
		const range = longestThrow(p) * arm;
		let best = throwAt(s, p, to, top, range);
		if (!best) return null;
		if (!best.clear) {
			const lob = throwAt(s, p, to, top * C.LOB, range);
			if (lob?.clear) best = { ...lob, lob: true };
			else best.open = false;
		}
		for (const speed of C.TOUCH_SPEEDS) {
			if (speed >= top - 1) continue;
			const soft = throwAt(s, p, to, speed, range);
			if (soft?.open && soft.clear && (!best.open || soft.y > best.y + C.TOUCH_GAIN)) best = soft;
		}
		return best;
	});
}

/** A toss to where he will be, level with the passer or behind him. */
export function planBackward(s: Snap, p: Player, to: Player): Throw {
	const yards = distance(to, p);
	const speed = Math.max(C.PITCH_SPEED, Math.min(throwSpeed(p), yards * 1.6));
	const met = forecast(s, to).meet(p.x, p.y, speed);
	const x = met?.x ?? to.x;
	const y = Math.min(met?.y ?? to.y, p.y);
	return {
		x,
		y,
		flight: Math.max(0.15, hypot(x - p.x, y - p.y) / speed),
		open: true,
		clear: true,
		lob: false,
		afterCut: false,
		speed: met?.speed ?? 0,
		way: [0, 0],
		range: longestThrow(p)
	};
}

// --- the throw

/** How far a forward pass may drift, set so that throws to an open man are missed as often as MISS says. */
function forwardError(p: Player, yards: number, flight: number, speed: number): number {
	const M = C.MISS;
	const u = clamp((p.arms - C.scaled(1)) / (C.scaled(9) - C.scaled(1)), 0, 1);
	const short = Math.max(
		0.005,
		M.short.level1 * pow(M.short.level9 / M.short.level1, u) - M.shortCut
	);
	const long = M.long.level1 * pow(M.long.level9 / M.long.level1, u);
	const v = (yards - M.shortYards) / (M.longYards + M.longYardsPerArms * p.arms - M.shortYards);
	let share =
		v > 0
			? Math.min(0.95, short + (long - short) * Math.min(M.past, v))
			: short * Math.max(0.05, yards / M.shortYards);
	share *= M.still + (1 - M.still) * pow(Math.min(1, speed / M.fullSpeed), 2);
	const chased =
		M.chase * pow(Math.max(0, flight - C.BALL_READ), M.chasePower) * pow(M.chaseArms, 3 - p.arms);
	return (M.reach + chased) / Math.sqrt(-1.49 * log(share));
}

function backwardError(p: Player, yards: number): number {
	const L = C.LATERAL;
	return (
		((L.base + L.perYard * yards) * Math.max(0.2, 1 + L.perArms * (3 - p.arms)) +
			L.longPerYard * Math.max(0, yards - L.longYards - L.longYardsPerArms * p.arms)) *
		L.error
	);
}

/**
 * A man on the run can slow down for a deep ball but can't speed up for one, so it comes down a little behind where he
 * would be at full speed. Not if anyone on defense could get to it there.
 */
function underthrow(s: Snap, p: Player, plan: Throw, x: number, y: number, error: number): number {
	const { flight, way } = plan;
	const [ux, uy] = unit(x - p.x, y - p.y);
	const back =
		C.UNDERTHROW *
		error *
		clamp((flight - C.DEEP_FLIGHT) / C.UNDERTHROW_RAMP, 0, 1) *
		Math.min(1, plan.speed / C.MISS.fullSpeed) *
		clamp(2 * (way[0] * ux + way[1] * uy), 0, 1);
	if (back < 0.05) return 0;
	const contested = asSeen(s, p, () =>
		s.defense.some(
			(d) =>
				reachTime(s, d, x - way[0] * back, y - way[1] * back, C.CONTEST_RANGE) <
				flight + C.UNDERTHROW_ROOM
		)
	);
	return contested ? 0 : back;
}

export function throwBall(s: Snap, p: Player, to: Player, plan: Throw, hot = false): void {
	let { x, y } = plan;
	const { flight } = plan;
	let yards = hypot(x - p.x, y - p.y);
	const backward = y <= p.y + 1e-6;
	if (!backward && yards > plan.range) {
		// past his range, it comes down short
		const k = plan.range / yards;
		x = p.x + (x - p.x) * k;
		y = p.y + (y - p.y) * k;
		yards *= k;
	}
	let error = backward
		? backwardError(p, yards)
		: forwardError(p, yards, flight, plan.speed) * (1 + C.ERROR_PER_SPEED * hypot(p.vx, p.vy));
	let [ux, uy] = unit(x - p.x, y - p.y);
	// a free man in his face throws him off, most of all one in the path of the ball
	let pressured = false;
	let worst = 0;
	for (const d of s.defense) {
		if (s.engagements.has(d.index)) continue;
		const [dx, dy, gap] = unit(d.x - p.x, d.y - p.y);
		if (gap > C.PRESSURE_RADIUS) continue;
		pressured = true;
		const close = Math.min(
			1,
			(C.PRESSURE_RADIUS - gap) / (C.PRESSURE_RADIUS - C.PRESSURE_FULL_RADIUS)
		);
		const inPath = clamp(
			(dx * ux + dy * uy - C.PRESSURE_COS_OFF) / (C.PRESSURE_COS_FULL - C.PRESSURE_COS_OFF),
			0,
			1
		);
		worst = Math.max(worst, close * (C.PRESSURE_OFF_PATH + (1 - C.PRESSURE_OFF_PATH) * inPath));
	}
	error *= 1 + (C.PRESSURE_ERROR - 1) * worst;
	if (!backward) {
		const side = clamp(error, C.AIM_INSIDE_MIN, C.AIM_INSIDE_MAX);
		x = clamp(x, side, s.width - side);
		y = Math.min(y, C.END_ZONE - side);
		[ux, uy] = unit(x - p.x, y - p.y);
	}
	const aimX = x;
	const aimY = y;
	// past his range it is short enough already
	if (!backward && hypot(plan.x - p.x, plan.y - p.y) <= plan.range) {
		const back = underthrow(s, p, plan, x, y, error);
		x -= plan.way[0] * back;
		y -= plan.way[1] * back;
	}
	const along = s.rng.gauss(0, error);
	const across = s.rng.gauss(0, error * 0.7);
	x += ux * along - uy * across;
	y += uy * along + ux * across;
	if (backward) y = Math.min(y, p.y);
	const off = hypot(x - aimX, y - aimY);
	if (!backward) {
		if ((x >= -C.HIGH_BALL && x < 0) || (x > s.width && x <= s.width + C.HIGH_BALL))
			x = clamp(x, C.HIGH_BALL_BACK, s.width - C.HIGH_BALL_BACK);
		if (y > C.END_ZONE && y <= C.END_ZONE + C.HIGH_BALL) y = C.END_ZONE - C.HIGH_BALL_BACK;
	}
	s.ball = {
		inAir: true,
		fromX: p.x,
		fromY: p.y,
		x,
		y,
		aimX,
		aimY,
		off,
		thrownAt: s.t,
		arrivesAt: s.t + flight,
		backward,
		target: to,
		afterCut: plan.afterCut,
		passer: p,
		reachedAt: new Map(),
		batTried: new Set()
	};
	s.holder = null;
	const what = {
		from: p.index,
		to: to.index,
		x: round(x, 1),
		y: round(y, 1),
		flight: round(flight, 2)
	};
	if (backward) return s.log({ type: 'pitch', ...what });
	s.thrown = true;
	const crowd = s.defense.filter(
		(d) => hypot(d.x + d.vx * flight - x, d.y + d.vy * flight - y) <= 2.5
	).length;
	s.log({
		type: 'throw',
		...what,
		open: plan.open,
		lob: plan.lob,
		pressured,
		...(hot && { hot }),
		off: round(off, 1),
		crowd
	});
}

// --- the passer

function pocket(s: Snap, p: Player): Vec {
	let vx = 0;
	let vy = 0;
	for (const d of s.defense) {
		if (s.engagements.has(d.index)) continue;
		const [ux, uy, gap] = unit(p.x - d.x, p.y - d.y);
		if (gap <= 0 || gap >= C.POCKET_RADIUS) continue;
		const w = (C.POCKET_RADIUS - gap) / C.POCKET_RADIUS;
		vx += ux * w;
		vy += uy * w;
	}
	let [ux, uy, m] = unit(vx, vy);
	if (m < 1e-6) return [0, 0];
	if (p.y > s.los - 1.5 && uy > 0) uy = 0;
	const speed = C.POCKET_SPEED * p.top;
	return [ux * speed, uy * speed];
}

/** Tosses it back to the first of his men who is level or behind and has nobody close. */
function throwBackward(s: Snap, p: Player, step: PassStep): boolean {
	const named = step.reads.map((r) => s.byId.get(r.to)!);
	for (const q of step.any ? new Set([...named, ...s.offense]) : named) {
		if (q === p || q.engaged || q.y > p.y) continue;
		const plan = planBackward(s, p, q);
		if (
			s.defense.every(
				(d) => hypot(d.x + d.vx * plan.flight - plan.x, d.y + d.vy * plan.flight - plan.y) > 2
			)
		) {
			throwBall(s, p, q, plan);
			return true;
		}
	}
	return false;
}

/** A free defender this near, and he has to get rid of it as he is. */
export const hurried = (s: Snap, p: Player, space = C.SET_SPACE) =>
	s.defense.some((d) => !s.engagements.has(d.index) && distance(d, p) <= space);

/** The ball is ready to go, and his feet are set unless there's no time for that. */
function readyToThrow(s: Snap, p: Player): boolean {
	if (s.t < Math.max(s.heldSince + C.WINDUP, s.snappedAt + C.SNAP_THROW) - 1e-9) return false;
	return s.t - p.movedAt >= C.SET_TIME - 1e-9 || hurried(s, p);
}

export function lookToPass(s: Snap, p: Player, step: PassStep): Vec | null {
	if (s.holder !== p || s.ball?.inAir) return null;
	const { reads } = step;
	const m = p.memory;
	if (s.caught && !reads[0]?.always) {
		// after a catch he runs with it until somebody is level or behind and free
		if (s.t - p.startedAt > 2 || throwBackward(s, p, step)) return null;
		return runFree(s, p);
	}
	const read = reads[m.read ?? 0];
	if (read?.always && (!s.thrown || s.caught) && read.to !== p.id) {
		const q = s.byId.get(read.to)!;
		const back = q.y <= p.y;
		if (s.thrown) {
			if (!back) return s.t - p.startedAt <= 2 ? runFree(s, p) : null;
			throwBall(s, p, q, planBackward(s, p, q));
			return null;
		}
		// a toss takes his hands, not his feet
		const toss = back && distance(q, p) <= C.TOSS;
		if (toss ? s.t < s.heldSince - 1e-9 : !readyToThrow(s, p)) return [0, 0];
		const plan = back ? planBackward(s, p, q) : p.y < s.los ? planThrow(s, p, q) : null;
		if (plan) {
			p.passer ||= !back;
			throwBall(s, p, q, plan);
			return null;
		}
	}
	if (s.thrown) return null;
	if (p.y >= s.los) {
		throwBackward(s, p, step);
		return null;
	}
	p.passer = true;
	if (m.read === undefined) {
		m.read = 0;
		m.readAt = s.t;
		m.dropY ??= p.y;
	}
	if (s.t >= (m.scrambleCheckAt ?? 0)) {
		m.scrambleCheckAt = s.t + 0.1;
		const rushed = s.defense.some(
			(d) => !s.engagements.has(d.index) && distance(d, p) <= C.PANIC_RADIUS
		);
		const lane = scrambleGain(s, p) >= C.SCRAMBLE_GAIN;
		if (rushed && !lane) {
			// he'll take a tighter window rather than a sack
			s.forcing = C.PANIC_MARGIN;
			let to: Player | null = null;
			let plan: Throw | null = null;
			let hot = false;
			for (const r of reads.slice(0, m.read! + 1)) {
				if (r.to === p.id) continue;
				hot = r.pressured;
				plan = planThrow(s, p, (to = s.byId.get(r.to)!));
				if (plan?.open) break;
			}
			s.forcing = 0;
			if (to && plan?.open && readyToThrow(s, p)) {
				throwBall(s, p, to, plan, hot);
				return null;
			}
		}
		if (lane || (rushed && hurried(s, p, C.FLEE_RADIUS))) {
			s.log({ type: 'scramble', who: p.index, why: rushed ? 'pressure' : 'lane' });
			p.runningFree = true;
			return runFree(s, p);
		}
	}
	// he works down his reads, and keeps the ones he has looked at in view
	const openSince = (m.openSince ??= new Map());
	const ready = readyToThrow(s, p);
	const hurry = hurried(s, p);
	const hot = hurried(s, p, C.HOT_SPACE);
	let setting = false;
	// a hot route takes none of his time while nobody is after him
	const further = () => m.read! + 1 < reads.length || (step.any && m.read! < reads.length);
	while (!hot && reads[m.read]?.pressured && further()) m.read++;
	for (let i = 0; i <= m.read && i < reads.length; i++) {
		const { to, clear, pressured } = reads[i];
		if (to === p.id) continue;
		if (pressured && !hot) {
			openSince.delete(i);
			continue;
		}
		const q = s.byId.get(to)!;
		let plan: Throw | null = null;
		if (clear) {
			if (!asSeen(s, p, () => s.defense.some((d) => inBox(d.x - s.ballX, d.y - s.los, clear)))) {
				plan = planThrow(s, p, q);
				if (plan && hypot(plan.x - p.x, plan.y - p.y) > plan.range) plan = null;
			}
		} else {
			plan = planThrow(s, p, q);
			if (!plan?.open) plan = null;
		}
		if (!plan) openSince.delete(i);
		else {
			if (!openSince.has(i)) openSince.set(i, s.t);
			setting = true;
			if (ready && s.t - openSince.get(i)! >= C.SEE_OPEN + s.beat - 1e-9) {
				throwBall(s, p, q, plan, pressured);
				return null;
			}
		}
	}
	if (m.read < reads.length) {
		if (s.t - m.readAt! >= C.READ_DWELL) {
			m.readAt = s.t;
			if (further()) m.read++;
		}
	} else if (step.any && s.t >= (m.anyCheckAt ?? 0)) {
		m.anyCheckAt = s.t + 0.1;
		const since = (m.anyOpenSince ??= new Map());
		const recognize = Math.max(0.2, C.ANY_RECOGNIZE - C.ANY_RECOGNIZE_PER_EYES * (p.eyes - 3));
		let best: { to: Player; plan: Throw } | null = null;
		for (const q of s.offense) {
			if (q === p || q.engaged || q.blocking) continue;
			const plan = planThrow(s, p, q);
			if (plan?.open) {
				if (!since.has(q.index)) since.set(q.index, s.t);
				if (s.t - since.get(q.index)! < recognize - 1e-9) continue;
				setting = true;
				if (!best || plan.y > best.plan.y) best = { to: q, plan };
			} else since.delete(q.index);
		}
		if (best && ready) {
			throwBall(s, p, best.to, best.plan);
			return null;
		}
	}
	// he has somebody: feet first, unless he is being chased
	return setting && !hurry ? [0, 0] : pocket(s, p);
}

// --- the ball in the air

/** Time to leave his route for the ball: he has made his cut, or has only just enough time to get there. */
export function goesForBall(s: Snap, p: Player, b: Ball): boolean {
	const read = s.t - b.thrownAt >= p.ballRead;
	const x = read ? b.x : b.aimX;
	const y = read ? b.y : b.aimY;
	const [ux, uy, yards] = unit(x - p.x, y - p.y);
	const speed = hypot(p.vx, p.vy);
	if (
		yards < 0.5 ||
		(speed > 2 && p.vx * ux + p.vy * uy > 0.94 * speed) ||
		runTime(p, x, y, 0.2) + C.DT >= b.arrivesAt - s.t
	)
		b.afterCut = false;
	return !b.afterCut;
}

export function runUnderBall(s: Snap, p: Player, b: Ball): Vec {
	const read = s.t - b.thrownAt >= p.ballRead;
	const [ux, uy, d] = unit((read ? b.x : b.aimX) - p.x, (read ? b.y : b.aimY) - p.y);
	if (d < 0.05) return [0, 0];
	const speed = Math.min(p.top, d / Math.max(b.arrivesAt - s.t, C.DT));
	return [ux * speed, uy * speed];
}

function incomplete(
	s: Snap,
	why: Extract<(typeof s.events)[number], { type: 'incomplete' }>['why'],
	x: number,
	y: number,
	by?: Player
): true {
	s.log({ type: 'incomplete', why, ...(by && { by: by.index }), x: round(x, 1), y: round(y, 1) });
	return s.finish('incomplete', null);
}

function intercept(s: Snap, d: Player, x: number, y: number, tipped = false): true {
	s.log({
		type: 'interception',
		by: d.index,
		...(tipped && { tipped }),
		x: round(x, 1),
		y: round(y, 1)
	});
	s.taker = d;
	return s.finish('interception', null, x, y);
}

/** A backward pass on the ground is a live ball. */
function looseBall(s: Snap, p: Player, x: number, y: number, why: string, by?: Player): true {
	const q = recoverer(s, x, y);
	const at = { x: round(x, 1), y: round(y, 1) };
	if (q.side === 'D') {
		s.log({
			type: 'fumble',
			carrier: p.index,
			...(by && { by: by.index }),
			recovered: q.index,
			why,
			...at
		});
		s.taker = q;
		s.loose = true;
		return s.finish('fumble', null, x, y);
	}
	s.log({ type: 'bobble', who: p.index, why, recovered: q.index, ...at });
	return s.finish('tackle', q, clamp(x, 0, s.width), y);
}

/** Defenders under a low ball may get a hand on it. */
export function batBall(s: Snap, b: Ball): boolean {
	const { x, y, height, left } = ballAt(b, s.t);
	if (left <= C.BAT_END || height > C.BAT_HEIGHT) return false;
	const near = s.defense
		.map((d) => ({ d, gap: hypot(d.x - x, d.y - y) }))
		.sort((a, c) => a.gap - c.gap);
	for (const { d, gap } of near) {
		if (
			gap > C.BAT_RADIUS ||
			b.batTried.has(d.index) ||
			(s.engagements.has(d.index) && height > 2.2)
		)
			continue;
		b.batTried.add(d.index);
		if (s.rng.random() < 1 - (C.BAT + C.BAT_PER_HANDS * (d.hands - 3))) continue;
		b.inAir = false;
		if (s.rng.random() >= 1 - (C.BAT_TIPPED + 0.02 * (d.hands - 3)))
			return intercept(s, d, x, y, true);
		return b.backward
			? looseBall(s, b.target, x, y, 'batted down', d)
			: incomplete(s, 'batted down', x, y, d);
	}
	return false;
}

const bestHands = (players: Player[]) => players.reduce((a, b) => (b.hands > a.hands ? b : a));
const pickChance = (d: Player) =>
	C.PICK_RATE * (C.PICK_FREE + C.PICK_FREE_PER_HANDS * (d.hands - 3));

/** The men who can reach a ball, the one it was meant for first. */
function receiversNear(s: Snap, b: Ball): Player[] {
	const gap = (p: Player) => hypot(p.x - b.x, p.y - b.y);
	return s.offense
		.filter((p) => gap(p) <= p.catchRadius)
		.sort((p, q) => +(q === b.target) - +(p === b.target) || gap(p) - gap(q) || p.index - q.index);
}

/** The ball comes down. True once that ends the play. */
export function landBall(s: Snap, b: Ball): boolean {
	b.inAir = false;
	if (b.backward) return landBackward(s, b);
	const { x, y } = b;
	if (x < 0 || x > s.width || y > C.END_ZONE) return incomplete(s, 'out of bounds', x, y);
	const r = receiversNear(s, b)[0];
	const gapTo = (p: Player) => hypot(p.x - x, p.y - y);
	if (!r) {
		const near = s.defense.filter((d) => gapTo(d) <= C.DEFENDER_CATCH_RADIUS);
		if (!near.length) return incomplete(s, 'nobody there', x, y);
		const d = bestHands(near);
		return s.rng.random() >= 1 - pickChance(d)
			? intercept(s, d, x, y)
			: incomplete(s, 'broken up', x, y, d);
	}
	// every free defender near the ball gets a try, the likeliest first
	const rivals = s.defense.filter(
		(d) => !s.engagements.has(d.index) && gapTo(d) <= C.CONTEST_RANGE
	);
	const [ux, uy] = unit(x - b.fromX, y - b.fromY);
	const receiverAt = b.reachedAt.get(r.index) ?? 99;
	const K = C.CONTEST;
	const tries = rivals
		.map((d) => {
			const gap = gapTo(d);
			const first = (b.reachedAt.get(d.index) ?? 99) < receiverAt;
			const inPath = ((x - d.x) * ux + (y - d.y) * uy) / Math.max(gap, K.pathYards);
			const arms = b.passer.arms;
			const z =
				K.base -
				(arms < 3 ? K.perLowArms : K.perArms) * (arms - 3) -
				K.perYard * gap -
				K.perHands * (r.hands - 3) +
				K.perOff * (Math.min(b.off, K.offMax) - 1) +
				K.perDefenderHands * (d.hands - 3) +
				K.perDefenderPecs * (d.pecs - 3) +
				(first || gap < gapTo(r) ? K.closer : 0) +
				K.crowd * (rivals.length - 1) +
				K.path * inPath +
				K.lowHands * pow(Math.max(0, 3 - r.hands), 2) * Math.max(0, 1 - gap / K.lowHandsYards);
			return {
				d,
				first,
				chance: clamp(1 / (1 + exp(-z)), 0, 0.9),
				onBall: clamp(
					1 - Math.max(0, gap - C.CONTEST_FULL) / (C.CONTEST_RANGE - C.CONTEST_FULL),
					0,
					1
				)
			};
		})
		.sort((a, c) => c.chance - a.chance || a.d.index - c.d.index);
	for (const { d, first, chance, onBall } of tries) {
		if (s.rng.random() < 1 - chance) continue;
		const pick =
			C.PICK_RATE *
			(onBall *
				(C.PICK_CONTEST +
					C.PICK_CONTEST_PER_HANDS * (d.hands - 3) +
					(first ? C.PICK_CONTEST_FIRST : 0)) +
				C.PICK_CROWD * (rivals.length - 1));
		return s.rng.random() >= 1 - pick ? intercept(s, d, x, y) : incomplete(s, 'broken up', x, y, d);
	}
	if (tries.length) s.log({ type: 'contested', winner: r.index, loser: tries[0].d.index });
	if (s.rng.random() >= catchChance(r, b)) return incomplete(s, 'dropped', x, y, r);
	return catchBall(s, r, b);
}

function catchChance(r: Player, b: Ball): number {
	const yards = hypot(b.x - b.fromX, b.y - b.fromY);
	// an easy short throw is hard to drop
	const hard =
		Math.max(0.2, 1 - C.CATCH_PENALTY_CUT * (r.hands - 3)) *
		clamp(pow(yards / C.SHORT_THROW, 2), 0.1, 1);
	const p =
		C.CATCH +
		C.CATCH_PER_HANDS * (r.hands - 3) -
		hard * C.CATCH_STRIDE * Math.min(1, hypot(r.vx, r.vy) / r.top) -
		hard * C.CATCH_REACH * Math.min(1, hypot(r.x - b.x, r.y - b.y) / r.catchRadius);
	return Math.max(0.05, Math.min(0.995, p));
}

function catchBall(s: Snap, r: Player, b: Ball): boolean {
	s.give(r);
	s.caught = true;
	s.caughtAt = s.t;
	s.catcher = r;
	// with a hook and lateral he still has a pitch to make
	r.queue = fromFirstBallStep(r);
	r.runningFree = !r.queue.length;
	r.current = null;
	const speed = hypot(r.vx, r.vy);
	const most = clamp(C.CATCH_SPEED - C.STRIDE_PER_OFF * (b.off - 0.6), 0.25, 0.9) * r.top;
	if (speed > most) {
		r.vx = (r.vx * most) / speed;
		r.vy = (r.vy * most) / speed;
	}
	s.log({ type: 'catch', by: r.index, x: round(r.x, 1), y: round(r.y, 1) });
	if (r.y >= 0) {
		const hitters = s.defense.filter(
			(d) => !s.engagements.has(d.index) && distance(d, r) <= d.reach
		);
		if (knockLoose(s, r, hitters)) return true;
		s.log({ type: 'touchdown', by: r.index });
		return s.finish('td', r);
	}
	return s.t >= C.PLAY_TIME && s.finish('time', r);
}

function landBackward(s: Snap, b: Ball): boolean {
	const { x, y, target } = b;
	if (x < 0 || x > s.width) {
		s.log({ type: 'out_of_bounds', carrier: target.index, x: round(x, 1), y: round(y, 1) });
		return s.finish('tackle', target, clamp(x, 0, s.width), y);
	}
	const gapTo = (p: Player) => hypot(p.x - x, p.y - y);
	const r = receiversNear(s, b)[0];
	const rivals = s.defense.filter(
		(d) => gapTo(d) <= C.DEFENDER_CATCH_RADIUS && !s.engagements.has(d.index)
	);
	if (rivals.length && (!r || Math.min(...rivals.map(gapTo)) < gapTo(r))) {
		const d = bestHands(rivals);
		return s.rng.random() < pickChance(d)
			? intercept(s, d, x, y)
			: looseBall(s, target, x, y, 'broken up', d);
	}
	if (!r) return looseBall(s, target, x, y, 'nobody there');
	const drop =
		Math.max(0.002, C.PITCH_DROP - C.PITCH_DROP_PER_HANDS * (r.hands - 3)) *
		(1 + gapTo(r) / r.catchRadius);
	if (s.rng.random() < drop) return looseBall(s, r, x, y, 'dropped');
	s.give(r);
	s.handedOff = true;
	s.log({ type: 'caught pitch', by: r.index, x: round(r.x, 1), y: round(r.y, 1) });
	return false;
}
