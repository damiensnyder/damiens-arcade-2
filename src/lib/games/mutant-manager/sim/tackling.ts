// Getting the man with the ball down.

import * as C from './constants.js';
import { clamp, hypot, round } from './math.js';
import { unit } from './movement.js';
import { isLooking } from './blocking.js';
import { distance, type Player, type Snap } from './state.js';
import { hasPassLeft } from './steps.js';

const indexes = (players: Player[]) => players.map((p) => p.index);
const bestPecs = (players: Player[]) =>
	players.reduce((a, b) => (b.pecs > a.pecs || (b.pecs === a.pecs && b.index < a.index) ? b : a));

/** Who falls on a loose ball: anyone close, or the nearest man. */
export function recoverer(s: Snap, x: number, y: number): Player {
	const near = s.players.filter((q) => hypot(q.x - x, q.y - y) <= C.RECOVER_RADIUS);
	if (near.length) return near[s.rng.below(near.length)];
	return s.players.reduce((a, b) => (hypot(b.x - x, b.y - y) < hypot(a.x - x, a.y - y) ? b : a));
}

/** A hit on a man who has just caught it may jar it out. */
export function knockLoose(s: Snap, r: Player, tacklers: Player[]): boolean {
	const hitters = tacklers.filter((d) => distance(d, r) <= C.KNOCK_REACH);
	if (!hitters.length) return false;
	const d = bestPecs(hitters);
	const chance = clamp(
		C.KNOCK +
			C.KNOCK_PER_PECS * (d.pecs - 3) -
			C.KNOCK_PER_HANDS * (r.hands - 3) +
			C.KNOCK_GANG * (hitters.length - 1),
		0.02,
		0.45
	);
	if (s.rng.random() < 1 - chance) return false;
	s.log({
		type: 'incomplete',
		why: 'knocked loose',
		by: d.index,
		x: round(r.x, 1),
		y: round(r.y, 1)
	});
	return s.finish('incomplete', null);
}

/** Defenders who can get hold of him. */
function withinReach(s: Snap, h: Player): Player[] {
	const behindLine = h.y < s.los;
	const isSnapTaker = h === s.snapTaker;
	// a man who is being blocked can still get an arm out, but not at a passer or behind the line at the man who took the snap
	const armTackles = !(h.passer && !s.thrown) && !(isSnapTaker && behindLine);
	return s.defense.filter((d) => {
		if (d.downUntil > s.t) return false;
		const blocked = s.engagements.has(d.index) || d.stunnedUntil > s.t;
		if (blocked && !armTackles) return false;
		let reach = blocked ? Math.min(d.reach, C.ENGAGED_TACKLE_REACH) : d.reach;
		if (isSnapTaker && behindLine && !s.handedOff) reach = Math.min(reach, C.BACKFIELD_REACH);
		// nobody reaches across the line, or through somebody else
		if (distance(d, h) > reach || (behindLine && d.y > s.los)) return false;
		const [ux, uy, gap] = unit(h.x - d.x, h.y - d.y);
		return !s.players.some((q) => {
			if (q === h || q === d) return false;
			const rx = q.x - d.x;
			const ry = q.y - d.y;
			const along = rx * ux + ry * uy;
			return 0.15 < along && along < gap - 0.15 && Math.abs(rx * uy - ry * ux) < C.RADIUS;
		});
	});
}

/** A tackler who isn't in front of him misses more. */
function sideMiss(h: Player, d: Player): number {
	const speed = hypot(h.vx, h.vy);
	if (speed < 1) return 0;
	const dx = d.x - h.x;
	const dy = d.y - h.y;
	const facing = (dx * h.vx + dy * h.vy) / (Math.max(1e-6, hypot(dx, dy)) * speed);
	return (
		C.MISS_FROM_SIDE *
		clamp((C.MISS_SIDE_COS_NONE - facing) / (C.MISS_SIDE_COS_NONE - C.MISS_SIDE_COS_FULL), 0, 1)
	);
}

function bringDown(s: Snap, h: Player, by: Player[], fresh: Player[]): true {
	const sack = (h.passer || (isLooking(s, h) && hasPassLeft(h))) && !s.thrown && h.y < s.los;
	const at = { x: round(h.x, 1), y: round(h.y, 1) };
	s.log({ type: sack ? 'sack' : 'tackle', carrier: h.index, by: indexes(by), ...at });
	const d = bestPecs(fresh);
	const fumble =
		C.FUMBLE +
		C.FUMBLE_PER_PECS * (d.pecs - 3) -
		C.FUMBLE_PER_HANDS * (h.hands - 3) +
		C.FUMBLE_GANG * (fresh.length - 1) +
		(sack ? C.FUMBLE_SACK : 0);
	if (s.rng.random() >= 1 - clamp(fumble, C.FUMBLE_MIN, C.FUMBLE_MAX)) {
		const q = recoverer(s, h.x, h.y);
		const lost = q.side === 'D';
		s.log({
			type: 'fumble',
			carrier: h.index,
			by: d.index,
			recovered: q.index,
			...(!lost && { own: true }),
			...at
		});
		if (lost) {
			s.taker = q;
			s.loose = true;
			s.fallen = new Set([h, ...by]);
			return s.finish('fumble', null, h.x, h.y);
		}
	}
	return s.finish(sack ? 'sack' : 'tackle', h);
}

/** Tries to tackle the man with the ball. True once that ends the play. */
export function tackle(s: Snap): boolean {
	const h = s.holder;
	if (!h || s.ball?.inAir) return false;
	const touching = withinReach(s, h);
	const ready = touching.filter((d) => (s.regripAt.get(d.index) ?? -1) <= s.t);
	if (s.fight) {
		// one more tackler, or a yard or two, ends it
		const { by, endsAt } = s.fight;
		const joining = ready.filter((d) => !by.includes(d));
		return (
			(joining.length > 0 || s.t >= endsAt - 1e-7) &&
			bringDown(s, h, [...by, ...joining], [...by, ...joining])
		);
	}
	if (!touching.length) return false;
	if (h.y >= 0 && h.x >= 0 && h.x <= s.width) {
		s.log({ type: 'touchdown', by: h.index });
		return s.finish('td', h);
	}
	if (!ready.length) return false;
	if (h === s.catcher && s.t - s.caughtAt <= C.KNOCK_TIME + 1e-9) {
		s.catcher = null;
		if (knockLoose(s, h, ready)) return true;
	}
	// everyone gets a try, and he gets away only if they all miss
	const running = !isLooking(s, h) && s.t - s.caughtAt > C.MISS_AFTER_CATCH;
	const escaped = ready.every((d) => {
		let miss = C.MISS_TACKLE + C.MISS_PER_HIPS * (h.hips - 3) - C.MISS_PER_PECS * (d.pecs - 3);
		if (running) miss += C.MISS_RUN + sideMiss(h, d);
		if (s.engagements.has(d.index)) miss += C.MISS_ARM_TACKLE;
		return (
			s.rng.random() >= 1 - clamp(miss, C.MISS_MIN, C.MISS_MAX) * (ready.length > 1 ? C.GANG : 1)
		);
	});
	if (escaped) {
		for (const d of ready) s.regripAt.set(d.index, s.t + C.REGRIP);
		const keep = clamp(C.STUMBLE + C.STUMBLE_PER_HIPS * (h.hips - 3), 0.2, 0.95);
		h.vx *= keep;
		h.vy *= keep;
		s.log({ type: 'broken_tackle', carrier: h.index, by: indexes(ready) });
		return false;
	}
	if (running && h.vy > 0 && !(h.y < s.los && ((h.passer && !s.thrown) || h === s.snapTaker))) {
		// he fights on, less far with more men on him
		const F = C.FIGHT;
		const held = Math.max(
			...ready.map((d) => F.perPecs * (d.pecs - 3) + F.perDefenderAbs * (d.abs - 3))
		);
		const yards =
			(clamp(F.yards + F.perHips * (h.hips - 3) + F.perAbs * (h.abs - 3) - held, 0, F.max) *
				Math.min(1, h.vy / h.top)) /
			ready.length;
		if (yards >= 0.2 - 1e-9) {
			const [ux, uy] = unit(0.5 * h.vx, h.vy);
			const speed = Math.max(1.5, F.speed * hypot(h.vx, h.vy));
			s.fight = { by: ready, vx: ux * speed, vy: uy * speed, endsAt: s.t + yards / speed };
			s.log({ type: 'fight', carrier: h.index, by: indexes(ready) });
			return false;
		}
	}
	return bringDown(s, h, touching, ready);
}
