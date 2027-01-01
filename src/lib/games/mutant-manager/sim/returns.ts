// What happens after an interception or a lost fumble: whoever has the ball runs with it, and the others go after him.

import type { Levels } from '../parts.js';
import { scrambleGain } from './carrier.js';
import * as C from './constants.js';
import { clamp, hypot, round } from './math.js';
import { Player, Snap, type Vec } from './state.js';

/** Nobody here stands behind a line of scrimmage. */
const NO_LINE = C.FIELD_LENGTH + C.END_ZONE + 10;

/** The same men at the same moment, seen from the other side: the team that took the ball is the offense now. */
export function turnOver(
	before: Snap,
	levels: { offense: readonly Levels[]; defense: readonly Levels[] }
): Snap {
	const s = new Snap(before.size, NO_LINE, before.rng);
	const cross = (q: Player, i: number, side: 'O' | 'D', of: readonly Levels[]) => {
		const x = clamp(s.width - q.x, 0.5, s.width - 0.5);
		const y = clamp(-C.FIELD_LENGTH - q.y, 0.5 - C.FIELD_LENGTH - C.END_ZONE, C.END_ZONE - 0.5);
		const p = new Player(i, side, q.id, of[+q.id.slice(1) - 1], x, y);
		[p.vx, p.vy, p.lag, p.lagTicks] = [-q.vx, -q.vy, q.lag, q.lagTicks];
		if (q.downUntil > before.t) p.downUntil = round(q.downUntil - before.t, 2);
		return p;
	};
	s.offense = before.defense.map((q, i) => cross(q, i, 'O', levels.defense));
	s.defense = before.offense.map((q, i) => cross(q, s.size + i, 'D', levels.offense));
	s.players = [...s.offense, ...s.defense];
	for (const p of s.offense) s.byId.set(p.id, p);
	for (const d of s.defense) d.pursuing = true;
	const spots = (men: Player[]) => men.map((p): Vec => [p.x, p.y]);
	s.offenseStart = spots(s.offense);
	s.defenseStart = spots(s.defense);
	s.order = s.offense.map((p) => p.index).sort((a, b) => s.offense[a].x - s.offense[b].x || a - b);

	// from here on he is like anybody who has just caught a pass
	const p = s.byId.get(before.taker!.id)!;
	s.center = s.offense[0];
	s.snapTaker = p;
	s.snapAt = -9;
	s.snappedAt = s.readyAt = -9;
	s.give(p);
	s.thrown = s.caught = true;
	s.caughtAt = 0;
	p.runningFree = true;
	const speed = hypot(p.vx, p.vy);
	const most = C.CATCH_SPEED * p.top;
	if (speed > most) {
		p.vx *= most / speed;
		p.vy *= most / speed;
	}
	s.takenAt = [p.x, p.y];
	for (const q of s.players) {
		if (q.downUntil <= 0) continue;
		if (q.side === 'D') s.regripAt.set(q.index, q.downUntil);
		s.log({ type: 'down', who: [q.index], until: q.downUntil });
	}
	if (p.y >= 0) {
		s.log({ type: 'touchdown', by: p.index });
		s.finish('td', p);
		return s;
	}
	if (before.takerFell) {
		s.log({ type: 'down', who: [p.index], until: 9 });
		s.finish('tackle', p);
		return s;
	}
	// out of his own end zone only if he can get farther than where the ball would be put anyway
	if (p.y < -C.FIELD_LENGTH && scrambleGain(s, p) + s.los < -C.TOUCHBACK) s.finish('tackle', p);
	return s;
}
