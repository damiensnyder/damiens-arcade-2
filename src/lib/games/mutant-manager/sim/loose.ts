// A ball on the ground: how it bounces, who goes after it, and what he does once he has it.

import { runTime } from './carrier.js';
import * as C from './constants.js';
import { clamp, cos, exp, hypot, pow, radians, round, sin } from './math.js';
import { chase, seek } from './movement.js';
import { distance, type Player, type Snap, type Vec } from './state.js';

export interface LooseBall {
	x: number;
	y: number;
	vx: number;
	vy: number;
	/** Who had it last, or was to have it, and where it got away from him. */
	lostBy: Player;
	lostAt: Vec;
	since: number;
	/** The hop it is in: when that began, how long it takes, and how high it goes. The first one is only a fall. */
	hop: { at: number; takes: number; peak: number; number: number };
	/** Who goes after it, worked out again every so often. */
	chasers: Set<Player>;
	checkAt: number;
}

/** Everybody in this is on the ground for a while. */
export function knockDown(s: Snap, men: readonly Player[], seconds: number): void {
	const until = s.t + seconds;
	for (const p of men) {
		p.downUntil = Math.max(p.downUntil, until);
		if (p.side === 'D') s.regripAt.set(p.index, p.downUntil);
	}
	if (men.length) s.log({ type: 'down', who: men.map((p) => p.index), until: round(until, 2) });
}

function kick(s: Snap, b: LooseBall, most: number): void {
	const a = radians(360 * s.rng.random());
	const speed = most * (0.35 + 0.65 * s.rng.random());
	b.vx += speed * cos(a);
	b.vy += speed * sin(a);
}

/** The ball is out, with some of the speed of the man who lost it and a bounce nobody can foresee. */
export function letGo(
	s: Snap,
	lostBy: Player,
	x: number,
	y: number,
	by?: Player,
	why?: string
): void {
	s.log({
		type: 'fumble',
		carrier: lostBy.index,
		...(by && { by: by.index }),
		...(why && { why }),
		x: round(x, 1),
		y: round(y, 1)
	});
	const b: LooseBall = {
		x,
		y,
		vx: lostBy.vx * C.LOOSE_KEEPS,
		vy: lostBy.vy * C.LOOSE_KEEPS,
		lostBy,
		lostAt: [x, y],
		since: s.t,
		hop: { at: s.t, takes: C.LOOSE_FALL, peak: 1, number: 0 },
		chasers: new Set(),
		checkAt: s.t
	};
	kick(s, b, C.LOOSE_KICK);
	s.loose = b;
	s.holder = null;
	s.fight = null;
	s.ball = null;
	// blocks don't last once the ball is on the ground
	for (const e of s.engagements.values()) e.shedAt = Math.min(e.shedAt, s.t + C.LOOSE_NOTICED);
}

export function looseHeight({ hop: { at, takes, peak, number } }: LooseBall, t: number): number {
	const k = clamp((t - at) / takes, 0, 1);
	return number ? 4 * peak * k * (1 - k) : peak * (1 - k * k);
}

function roll(s: Snap, b: LooseBall): void {
	const { hop } = b;
	if (s.t >= hop.at + hop.takes - 1e-9 && hop.number <= C.LOOSE_HOPS) {
		const n = hop.number + 1;
		const shrinks = pow(C.LOOSE_SHRINKS, n);
		b.hop = {
			at: s.t,
			takes: C.LOOSE_HOP * shrinks,
			peak: n > C.LOOSE_HOPS ? 0 : C.LOOSE_PEAK * shrinks * shrinks,
			number: n
		};
		// it isn't round, so it comes up any which way
		const a = radians(C.LOOSE_TURN * (2 * s.rng.random() - 1));
		const keeps = 0.6 + 0.4 * s.rng.random();
		[b.vx, b.vy] = [
			keeps * (b.vx * cos(a) - b.vy * sin(a)),
			keeps * (b.vx * sin(a) + b.vy * cos(a))
		];
		kick(s, b, C.LOOSE_KICK * 0.4 * shrinks);
	}
	const slows = exp(-C.DT / (b.hop.number > C.LOOSE_HOPS ? C.LOOSE_ROLLS : C.LOOSE_FLIES));
	b.vx *= slows;
	b.vy *= slows;
	b.x += b.vx * C.DT;
	b.y += b.vy * C.DT;
}

/** What a man does about a ball on the ground. */
export function goForLoose(s: Snap, p: Player, b: LooseBall): Vec {
	p.blocking = false;
	// he goes the way he was going until he sees it
	if (s.t < b.since + p.lag + C.LOOSE_NOTICED - 1e-9) return [p.vx, p.vy];
	if (s.t >= b.checkAt - 1e-9) {
		b.checkAt = s.t + 0.2;
		b.chasers.clear();
		const wait = (q: Player) =>
			Math.max(0, q.downUntil - s.t) + runTime(q, b.x + 0.3 * b.vx, b.y + 0.3 * b.vy, 0.5);
		for (const men of [s.offense, s.defense])
			for (const { q } of men
				.map((q) => ({ q, t: wait(q) }))
				.sort((a, c) => a.t - c.t || a.q.index - c.q.index)
				.slice(0, C.LOOSE_CHASERS))
				b.chasers.add(q);
	}
	const gap = hypot(b.x - p.x, b.y - p.y);
	if (b.chasers.has(p)) {
		const t = Math.min(0.5, gap / p.top);
		return chase(p, b.x + b.vx * t, b.y + b.vy * t);
	}
	// behind it, for whatever comes of it
	const back = p.side === 'O' ? -C.LOOSE_BACK : C.LOOSE_BACK;
	return seek(s, p, clamp(p.x, b.x - 5, b.x + 5), b.y + back, true) ?? [0, 0];
}

/** Nobody from the other team is near enough to fall on him. */
const hasSpace = (s: Snap, p: Player) =>
	s.players.every(
		(q) => q.side === p.side || q.downUntil > s.t + 0.3 || distance(q, p) > C.LOOSE_SPACE
	);

/** Gets it, and either falls on it or is off with it. True if that ends the play. */
function recover(s: Snap, b: LooseBall, p: Player): boolean {
	const falls = !hasSpace(s, p);
	s.log({
		type: 'recovery',
		by: p.index,
		...(falls && { falls }),
		x: round(p.x, 1),
		y: round(p.y, 1)
	});
	s.loose = null;
	p.vx *= C.LOOSE_STOOPS;
	p.vy *= C.LOOSE_STOOPS;
	if (p.side === 'D') {
		s.taker = p;
		s.takerFell = falls;
		return s.finish('fumble', null, p.x, p.y);
	}
	s.give(p);
	if (p.y >= 0) {
		s.log({ type: 'touchdown', by: p.index });
		return s.finish('td', p);
	}
	if (falls) return s.finish('tackle', p);
	s.endsAt = Math.max(s.endsAt, s.t + C.LOOSE_TIME);
	// from here on he is like anybody who has just caught a pass, with nothing to do but run
	s.thrown = s.caught = true;
	s.caughtAt = s.t;
	s.handedOff = false;
	p.queue = [];
	p.current = null;
	p.memory = {};
	p.runningFree = true;
	return false;
}

/** It went over a sideline or the end line. The offense keeps it, but never farther on than where it was lost. */
function outOfBounds(s: Snap, b: LooseBall): true {
	const { lostBy, lostAt } = b;
	const at = { x: round(b.x, 1), y: round(b.y, 1) };
	if (b.y >= 0) {
		// out of the end zone they were going for: the other team's ball
		s.taker = s.defense.reduce((a, d) =>
			hypot(d.x - b.x, d.y - b.y) < hypot(a.x - b.x, a.y - b.y) ? d : a
		);
		s.takerFell = true;
		s.loose = null;
		s.log({ type: 'out_of_bounds', carrier: lostBy.index, ...at });
		return s.finish('fumble', null, b.x, b.y);
	}
	const y = Math.min(b.y, lostAt[1]);
	if (y < -C.FIELD_LENGTH) s.log({ type: 'safety', carrier: lostBy.index, ...at });
	else s.log({ type: 'out_of_bounds', carrier: lostBy.index, ...at });
	return s.finish('out_of_bounds', lostBy, clamp(b.x, 0, s.width), y);
}

/** One tick of a ball on the ground. True once that ends the play. */
export function rollBall(s: Snap): boolean {
	const b = s.loose;
	if (!b) return false;
	roll(s, b);
	if (b.x < 0 || b.x > s.width || b.y > C.END_ZONE || b.y < -C.FIELD_LENGTH - C.END_ZONE)
		return outOfBounds(s, b);
	if (s.t < b.since + C.LOOSE_LIVE - 1e-9) return false;
	const late = s.t > b.since + C.LOOSE_LONGEST;
	const near = s.players
		.filter((p) => p.downUntil <= s.t && (s.regripAt.get(p.index) ?? -1) <= s.t)
		.map((p) => ({ p, gap: hypot(p.x - b.x, p.y - b.y) }))
		.filter(({ gap }) => late || gap <= C.LOOSE_REACH)
		.map(({ p, gap }) => ({ p, score: gap + 0.5 * s.rng.random() - 0.05 * p.hands }))
		.sort((a, c) => a.score - c.score);
	for (const { p } of near) {
		const rivals = s.players.filter((q) => q.side !== p.side && distance(q, p) <= 1.5).length;
		const chance =
			C.LOOSE_GRAB + C.LOOSE_GRAB_PER_HANDS * (p.hands - 3) - C.LOOSE_GRAB_CROWD * rivals;
		if (late || s.rng.random() < clamp(chance, 0.2, 0.97)) return recover(s, b, p);
		// off his fingers
		s.regripAt.set(p.index, s.t + C.REGRIP);
		kick(s, b, C.LOOSE_KICK * 0.7);
	}
	return false;
}
