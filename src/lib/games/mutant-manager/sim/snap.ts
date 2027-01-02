// One play from the snap to the whistle.

import type { Levels, TeamSize } from '../parts.js';
import { lockUp, isLooking, moveBlocks, shedBlocks } from './blocking.js';
import * as C from './constants.js';
import { defenseMove } from './defense.js';
import { clamp, hypot, round } from './math.js';
import { offenseMove } from './offense.js';
import { ballAt, batBall, landBall } from './passing.js';
import { PlayError, centerOf, type Play } from './play.js';
import type { SnapResult } from './result.js';
import { Rng } from './rng.js';
import { goForLoose, looseHeight, rollBall } from './loose.js';
import { turnOver } from './returns.js';
import { DEEPEST, keepSides, spaceOut } from './spots.js';
import { Player, Snap, type Picture, type Vec } from './state.js';
import { hasBallWorkLeft } from './steps.js';
import { scores, tackle } from './tackling.js';

export interface SnapSetup {
	size: TeamSize;
	/** Each team's players, p1 first. */
	offense: readonly Levels[];
	defense: readonly Levels[];
	offensePlay: Play;
	defensePlay: Play;
	yardsToGo: number;
	rng: Rng;
}

function lineUp(s: Snap, { offense, defense, offensePlay, defensePlay }: SnapSetup): void {
	const most = (s.width - 1) / 2;
	const spots = offensePlay.players
		.map((p, i) => ({
			...p,
			levels: offense[i],
			x: clamp(p.x, -most, most),
			y: Math.min(p.y, C.OFFENSE_MAX_Y)
		}))
		.sort((a, b) => a.x - b.x || a.y - b.y || (a.id < b.id ? -1 : 1));
	s.offense = spots.map((p, i) => new Player(i, 'O', p.id, p.levels, s.ballX + p.x, s.los + p.y));
	s.offense.forEach((p, i) => {
		p.queue = [...spots[i].steps];
		s.byId.set(p.id, p);
	});
	s.snapTaker = s.byId.get(offensePlay.ball!)!;
	// a defender lines up over where his man really stands
	spaceOut(s.offense, s.width, s.los);
	const standing = defensePlay.players.map((p, i) => {
		const man = p.from === 'snap' ? s.snapTaker : p.from === null ? null : s.offense[p.from - 1];
		const x = clamp((man?.x ?? s.ballX) + p.x, 0.5, s.width - 0.5);
		const y = Math.min(s.los + Math.max(p.y, C.DEFENSE_MIN_Y), DEEPEST);
		const over = typeof p.from === 'number' ? { nth: p.from, x: s.offense[p.from - 1].x } : null;
		return { side: 'D' as const, x, y, over };
	});
	keepSides(standing).forEach((x, i) => (standing[i].x = x));
	spaceOut(standing, s.width, s.los);
	s.defense = defensePlay.players.map((p, i) => {
		const d = new Player(s.size + i, 'D', p.id, defense[i], standing[i].x, standing[i].y);
		d.queue = [...p.steps];
		return d;
	});
	s.players = [...s.offense, ...s.defense];
}

function prepare(s: Snap, setup: SnapSetup): void {
	const center = centerOf(setup.offensePlay);
	if (!center) {
		throw new PlayError(
			'The offense needs a center on the ball (straight over it, 0.5 to 1 yd behind the line) and the player taking the snap 1 to 5 yd behind him.'
		);
	}
	lineUp(s, setup);
	for (const p of s.players) {
		// a lag between two ticks is one or the other, in proportion
		p.lagTicks = Math.trunc(p.reaction / C.DT + s.rng.random());
		p.lag = p.lagTicks * C.DT;
	}
	s.beat = s.rng.random() * C.PASS_BEAT;
	s.offenseStart = s.offense.map((p): Vec => [p.x, p.y]);
	s.defenseStart = s.defense.map((p): Vec => [p.x, p.y]);
	s.center = s.byId.get(center.id)!;
	s.snapFrom = s.offenseStart[s.center.index];
	s.snapAt = Math.min(center.distance / C.SNAP_SPEED, C.SNAP_HANDS);
	s.readyAt = C.SNAP_HANDS;
	s.holder = s.snapTaker;
	s.heldSince = s.readyAt;
	s.order = s.offense.map((p) => p.index).sort((a, b) => s.offense[a].x - s.offense[b].x || a - b);
}

// --- what everyone sees

function motion(players: Player[]): Float64Array {
	const out = new Float64Array(players.length * 4);
	players.forEach((p, i) => out.set([p.x, p.y, p.vx, p.vy], i * 4));
	return out;
}

/** The man who took the snap has nothing left to do with the ball but run, and is on his way. */
function snapTakerRuns(s: Snap): boolean {
	const h = s.holder;
	return (
		h !== null &&
		h === s.snapTaker &&
		s.t >= s.snapAt &&
		!s.thrown &&
		(hypot(h.vx, h.vy) > 1.97 || h.y >= s.los - 1) &&
		(h.runningFree || !hasBallWorkLeft(h))
	);
}

/**
 * Two men trade places in the count as soon as one is past the other. Everybody is in it, whatever he does, or a defender
 * could tell who runs a route.
 */
function recount(s: Snap): void {
	const { order, offense } = s;
	for (let moved = true; moved;) {
		moved = false;
		for (let k = 0; k < order.length - 1; k++) {
			if (offense[order[k]].x > offense[order[k + 1]].x) {
				[order[k], order[k + 1]] = [order[k + 1], order[k]];
				moved = true;
			}
		}
	}
}

function takePicture(s: Snap): Picture {
	const b = s.ball?.inAir ? s.ball : null;
	const runs = snapTakerRuns(s);
	recount(s);
	return {
		t: s.t,
		offense: motion(s.offense),
		defense: motion(s.defense),
		holder: s.holder?.index ?? null,
		thrown: s.thrown,
		run: s.handedOff || runs || s.t < s.fakeUntil || (s.holder !== null && s.holder.runningFree),
		snapTakerRuns: runs,
		fake: s.t < s.fakeUntil && !s.handedOff ? s.fakeTo!.index : null,
		fooled: false,
		pass: b && {
			aimX: b.aimX,
			aimY: b.aimY,
			x: b.x,
			y: b.y,
			thrownAt: b.thrownAt,
			arrivesAt: b.arrivesAt,
			target: b.target.index
		},
		order: [...s.order]
	};
}

function frame(s: Snap): (number | null)[] {
	const row: (number | null)[] = [];
	for (const p of s.players) row.push(round(p.x, 2), round(p.y, 2));
	if (s.ball?.inAir) {
		const { x, y, height } = ballAt(s.ball, s.t);
		row.push(round(x, 2), round(y, 2), round(height, 2));
	} else if (s.loose) {
		const { x, y } = s.loose;
		row.push(round(x, 2), round(y, 2), round(looseHeight(s.loose, s.t), 2));
	} else if (s.holder) {
		// on its way back from the center
		const f = s.t < s.snapAt ? clamp(s.t / s.snapAt, 0, 1) : 1;
		const [x, y] = s.snapFrom;
		row.push(
			round(f < 1 ? x + (s.holder.x - x) * f : s.holder.x, 2),
			round(f < 1 ? y + (s.holder.y - y) * f : s.holder.y, 2),
			null
		);
	} else row.push(null, null, null);
	return row;
}

// --- one tick

function accelerate(s: Snap, p: Player, v: Vec): void {
	// he waits for the snap and gets a grip on it before he goes anywhere
	let [vx, vy] = p === s.snapTaker && s.t < s.readyAt - 1e-9 ? [0, 0] : v;
	const top = p.top * (isLooking(s, p) ? C.LOOKING_SPEED : 1);
	const speed = hypot(vx, vy);
	if (speed > top) {
		vx = (vx * top) / speed;
		vy = (vy * top) / speed;
	}
	let ax = vx - p.vx;
	let ay = vy - p.vy;
	const a = hypot(ax, ay);
	const most = p.accel * C.DT;
	if (a > most) {
		ax = (ax * most) / a;
		ay = (ay * most) / a;
	}
	p.vx += ax;
	p.vy += ay;
}

/** Bodies can't overlap. The stronger man gives less ground. */
function separate(s: Snap): void {
	const { players } = s;
	const gap = 2 * C.RADIUS;
	for (let i = 0; i < players.length; i++) {
		const a = players[i];
		for (let j = i + 1; j < players.length; j++) {
			const b = players[j];
			let dx = b.x - a.x;
			let dy = b.y - a.y;
			if (Math.abs(dx) >= gap || Math.abs(dy) >= gap) continue;
			let d = hypot(dx, dy);
			if (d >= gap) continue;
			if (d < 1e-9) [dx, dy, d] = [1, 0, 1];
			const over = gap - d;
			const share = clamp(0.5 + C.SHOVE_PER_ABS * (b.abs - a.abs), 0.05, 0.95);
			const ux = dx / d;
			const uy = dy / d;
			a.x -= ux * over * share;
			a.y -= uy * over * share;
			b.x += ux * over * (1 - share);
			b.y += uy * over * (1 - share);
		}
	}
}

function move(s: Snap): void {
	const seen = s.defense.map((d) => {
		const S = s.seenBy(d);
		if (S.thrown || (S.holder !== null && S.offense[S.holder * 4 + 1] > s.los)) d.pursuing = true;
		return S;
	});
	const wanted = s.offense.map((p): Vec => {
		const v = s.loose ? goForLoose(s, p, s.loose) : offenseMove(s, p);
		const from = p.memory.dropY;
		// a passer who can't find anyone doesn't keep drifting back
		const tooDeep =
			from !== undefined &&
			p === s.holder &&
			!s.thrown &&
			p.y < s.los &&
			p.y <= from - C.PASSER_BACK_LIMIT;
		return tooDeep && v[1] < 0 ? [v[0], 0] : v;
	});
	s.defense.forEach((d, i) => 
		wanted.push(s.loose ? goForLoose(s, d, s.loose) : defenseMove(s, d, seen[i]))
	);
	for (const d of s.defense) if (d.stunnedUntil > s.t) wanted[d.index] = [0, 0];
	for (const p of s.players) if (p.downUntil > s.t) [p.vx, p.vy, wanted[p.index]] = [0, 0, [0, 0]];
	for (const p of s.players)
		if (!p.engaged && !s.engagements.has(p.index)) accelerate(s, p, wanted[p.index]);
	moveBlocks(s);
	if (s.fight && s.holder) {
		for (const p of [s.holder, ...s.fight.by.filter((d) => !s.engagements.has(d.index))]) {
			p.vx = s.fight.vx;
			p.vy = s.fight.vy;
		}
	}
	for (const p of s.players) {
		p.x += p.vx * C.DT;
		p.y += p.vy * C.DT;
		if (hypot(p.vx, p.vy) > C.SET_SPEED) p.movedAt = s.t;
	}
}

/** Off the field, or into an end zone with it. */
function atTheLines(s: Snap): boolean {
	const h = s.holder;
	for (const p of s.players) {
		if (p === h) continue;
		p.x = clamp(p.x, 0.5, s.width - 0.5);
		p.y = Math.min(p.y, C.END_ZONE - 0.5);
	}
	if (!h) return false;
	const at = { x: round(h.x, 1), y: round(h.y, 1) };
	const inside = h.x >= 0 && h.x <= s.width;
	if (inside && scores(h)) {
		s.log({ type: 'touchdown', by: h.index });
		return s.finish('td', h);
	}
	if (h.y < -(C.FIELD_LENGTH + C.END_ZONE)) {
		if (s.takenAt) return s.finish('out_of_bounds', h);
		s.log({ type: 'safety', carrier: h.index, ...at });
		return s.finish('safety', h);
	}
	if (inside) return false;
	s.log({ type: 'out_of_bounds', carrier: h.index, ...at });
	return s.finish('out_of_bounds', h, clamp(h.x, 0, s.width), h.y);
}

function outOfTime(s: Snap): boolean {
	const h = s.holder;
	if (s.t < s.endsAt - 1e-9 || s.ball?.inAir || s.loose) return false;
	if (!h) return s.finish('incomplete', null);
	const sack = h === s.snapTaker && !s.thrown && !s.handedOff && h.y < s.los;
	s.log({ type: 'time', carrier: h.index, sack, x: round(h.x, 1), y: round(h.y, 1) });
	return s.finish(sack ? 'sack' : 'time', h);
}

/** One twentieth of a second. True once the play is over. */
function step(s: Snap): boolean {
	move(s);
	s.t += C.DT;
	if (rollBall(s)) return true;
	const b = s.ball?.inAir ? s.ball : null;
	if (b) {
		for (const p of s.players)
			if (!b.reachedAt.has(p.index) && hypot(p.x - b.x, p.y - b.y) <= p.catchRadius)
				b.reachedAt.set(p.index, s.t);
		if (s.t < b.arrivesAt - 1e-9 ? batBall(s, b) : landBall(s, b)) return true;
	}
	lockUp(s);
	if (tackle(s)) return true;
	separate(s);
	if (atTheLines(s)) return true;
	shedBlocks(s);
	if (outOfTime(s)) return true;
	s.tick++;
	return false;
}

/** Plays it out from here. */
function play(s: Snap, record: boolean): Pick<SnapResult, 'frames' | 'holders'> {
	const frames: (number | null)[][] = [];
	const holders: (number | null)[] = [];
	const shoot = () => {
		if (record) frames.push(frame(s));
		holders.push(s.holder?.index ?? null);
	};
	if (!s.result)
		do {
			s.history.push(takePicture(s));
			if (s.tick % C.RECORD_EVERY === 0) shoot();
		} while (!step(s));
	shoot();
	return { frames, holders };
}

function resultOf(
	s: Snap,
	setup: Pick<SnapSetup, 'offense' | 'defense'>,
	record: boolean,
	returns: boolean
): SnapResult {
	const from = s.takenAt?.[1] ?? s.los;
	const seen = play(s, record);
	const { outcome, y } = s.result!;
	const end =
		outcome === 'td' ? 0 : outcome === 'safety' ? C.FIELD_LENGTH : Math.min(C.FIELD_LENGTH - 1, -y);
	const gained =
		outcome === 'incomplete' || outcome === 'interception' || outcome === 'fumble'
			? 0
			: -from - end;
	const result: SnapResult = {
		men: s.players.map((p) => ({ side: p.side, id: p.id })),
		...seen,
		events: s.events,
		outcome,
		yards: round(gained, 2),
		los: from
	};
	if (!s.taker) return result;
	result.taker = s.taker.index;
	if (!returns) return result;
	const turned = { offense: setup.defense, defense: setup.offense };
	return { ...result, then: resultOf(turnOver(s, setup), turned, record, returns) };
}

/**
 * Plays it out. `record` off leaves out the frames, for games nobody watches. With `returns` a turnover isn't the end:
 * the other team runs with it.
 */
export function runSnap(setup: SnapSetup, record = true, returns = false): SnapResult {
	const s = new Snap(setup.size, setup.yardsToGo, setup.rng);
	prepare(s, setup);
	return resultOf(s, setup, record, returns);
}
