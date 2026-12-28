// How players get around. A behavior answers with the velocity a player wants, or null once his step is done.

import * as C from './constants.js';
import { clamp, hypot } from './math.js';
import type { Player, Snap, Vec } from './state.js';

export const STILL: Vec = [0, 0];

export function unit(dx: number, dy: number): [x: number, y: number, length: number] {
	const d = hypot(dx, dy);
	return d < 1e-9 ? [0, 0, 0] : [dx / d, dy / d, d];
}

/** The first moment something leaving (qx, qy) at a speed can meet a point moving from (px, py). */
export function meetingTime(
	px: number,
	py: number,
	vx: number,
	vy: number,
	qx: number,
	qy: number,
	speed: number
): number | null {
	const dx = px - qx;
	const dy = py - qy;
	const a = vx * vx + vy * vy - speed * speed;
	const b = 2 * (dx * vx + dy * vy);
	const c = dx * dx + dy * dy;
	if (c < 1e-12) return 0;
	if (Math.abs(a) < 1e-9) return b < 0 ? -c / b : null;
	const disc = b * b - 4 * a * c;
	if (disc < 0) return null;
	const r = Math.sqrt(disc);
	const t1 = (-b - r) / (2 * a);
	const t2 = (-b + r) / (2 * a);
	const best = Math.min(t1 > 1e-9 ? t1 : Infinity, t2 > 1e-9 ? t2 : Infinity);
	return best === Infinity ? null : best;
}

export function insideField(s: Snap, x: number, y: number): Vec {
	return [clamp(x, 0.5, s.width - 0.5), Math.min(y, C.END_ZONE - 0.5)];
}

/** To a spot: at full speed through it, or slowing down to stop on it. */
export function seek(
	s: Snap,
	p: Player,
	x: number,
	y: number,
	stop: boolean,
	arrive = stop ? 0.3 : 0.75
): Vec | null {
	const [tx, ty] = insideField(s, x, y);
	const [ux, uy, d] = unit(tx - p.x, ty - p.y);
	if (d < arrive) return null;
	const speed = stop ? Math.min(p.top, Math.sqrt(2 * p.accel * 0.8 * d)) : p.top;
	return [ux * speed, uy * speed];
}

/** To a spot, and then stay on it. */
export function settle(s: Snap, p: Player, x: number, y: number, arrive?: number): Vec {
	return seek(s, p, x, y, true, arrive) ?? STILL;
}

/** Keep up with a moving point. */
export function track(s: Snap, p: Player, x: number, y: number, vx: number, vy: number): Vec {
	const [tx, ty] = insideField(s, x, y);
	return [vx + (tx - p.x) / 0.3, vy + (ty - p.y) / 0.3];
}

/** At full speed toward a moving point, without ever arriving. */
export function chase(p: Player, x: number, y: number): Vec {
	const [ux, uy, d] = unit(x - p.x, y - p.y);
	const speed = Math.min(p.top, d * 6);
	return [ux * speed, uy * speed];
}
