// Where everybody stands before the snap, once two teams and the field they are on are known.

import * as C from './constants.js';
import { clamp } from './math.js';
import { unit } from './movement.js';

interface Standing {
	side: 'O' | 'D';
	x: number;
	y: number;
	over?: Over | null;
}

/** Nobody waits for the snap behind the end zone. */
export const DEEPEST = C.END_ZONE - 0.5;

/** A defender who lines up over somebody: how many that one is from the left, and where he stands. */
export interface Over {
	nth: number;
	x: number;
}

/** Further off than this, a defender isn't really over his man, or in front of another defender. */
const NEARBY = 5;

/**
 * Where defenders stand sideways, once nobody is on the wrong side of a neighbour. One who lines up well to the side of his
 * man could be past the next defender when those two men are close together. They then keep to their own man's side of the
 * middle between the two.
 */
export function keepSides(men: readonly { x: number; y: number; over: Over | null }[]): number[] {
	const xs = men.map((m) => m.x);
	const isOver = (m: (typeof men)[0]) => !!m.over && Math.abs(m.x - m.over.x) <= NEARBY;
	men.forEach((a, i) => {
		men.forEach((b, j) => {
			if (!isOver(a) || !isOver(b) || a.over!.nth >= b.over!.nth) return;
			if (a.x <= b.x || Math.abs(a.y - b.y) > NEARBY) return;
			const middle = (a.over!.x + b.over!.x) / 2;
			xs[i] = Math.min(xs[i], middle);
			xs[j] = Math.max(xs[j], middle);
		});
	});
	return xs;
}

const tooClose = (a: Standing, b: Standing) =>
	Math.abs(a.x - b.x) < C.TEAMMATE_GAP && Math.abs(a.y - b.y) < C.TEAMMATE_GAP;

/**
 * Each man's place from left to right. Two who have to be moved apart go the way the men they line up over stand, so that
 * neither ends up in front of the other's man.
 */
function leftToRight(men: readonly Standing[]): number[] {
	const order = men.map((_, i) => i).sort((i, j) => men[i].x - men[j].x || i - j);
	for (let swapped = true; swapped;) {
		swapped = false;
		for (let k = 0; k < order.length - 1; k++) {
			const a = men[order[k]];
			const b = men[order[k + 1]];
			if (a.side !== b.side || !a.over || !b.over || a.over.nth <= b.over.nth || !tooClose(a, b))
				continue;
			[order[k], order[k + 1]] = [order[k + 1], order[k]];
			swapped = true;
		}
	}
	const places: number[] = [];
	order.forEach((i, place) => (places[i] = place));
	return places;
}

/**
 * Moves men who stand too close together apart, sideways, so nobody changes depth. Teammates stay in order. x is from the
 * left sideline.
 */
export function spaceOut(men: readonly Standing[], width: number, line: number): void {
	const places = leftToRight(men);
	for (let pass = 0; pass < 60; pass++) {
		let moved = false;
		men.forEach((a, i) => {
			for (let j = i + 1; j < men.length; j++) {
				const b = men[j];
				const teammates = a.side === b.side;
				const gap = teammates ? C.TEAMMATE_GAP : 2 * C.RADIUS;
				const [toB, , d] = unit(b.x - a.x, b.y - a.y);
				let ux = toB;
				let push = (gap - d) / 2 + 1e-3;
				if (teammates) {
					ux = places[i] < places[j] ? 1 : -1;
					const apart = (b.x - a.x) * ux;
					const dy = Math.abs(b.y - a.y);
					if (apart < -1e-9 && dy < gap - 1e-6)
						push = (Math.sqrt(gap * gap - dy * dy) - apart) / 2 + 1e-3;
					else if (d >= gap - 1e-6) continue;
				} else {
					if (d >= gap - 1e-6) continue;
					if (d < 1e-9) ux = 1;
				}
				a.x -= ux * push;
				b.x += ux * push;
				moved = true;
			}
		});
		for (const p of men) {
			p.x = clamp(p.x, 0.5, width - 0.5);
			p.y =
				p.side === 'O'
					? Math.min(p.y, line + C.OFFENSE_MAX_Y)
					: Math.max(p.y, line + C.DEFENSE_MIN_Y);
		}
		if (!moved) return;
	}
}
