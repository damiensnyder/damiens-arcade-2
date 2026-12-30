// Where everybody stands before the snap, once two teams and the field they are on are known.

import * as C from './constants.js';
import { clamp } from './math.js';
import { unit } from './movement.js';

interface Standing {
	side: 'O' | 'D';
	x: number;
	y: number;
}

/** Nobody waits for the snap behind the end zone. */
export const DEEPEST = C.END_ZONE - 0.5;

/** Moves men who stand too close together apart, sideways, so nobody changes depth. x is from the left sideline. */
export function spaceOut(men: readonly Standing[], width: number, line: number): void {
	for (let pass = 0; pass < 60; pass++) {
		let moved = false;
		men.forEach((a, i) => {
			for (const b of men.slice(i + 1)) {
				const teammates = a.side === b.side;
				const gap = teammates ? C.TEAMMATE_GAP : 2 * C.RADIUS;
				let [ux, , d] = unit(b.x - a.x, b.y - a.y);
				if (d >= gap - 1e-6) continue;
				if (teammates) {
					ux = b.x - a.x < -1e-9 ? -1 : 1;
					if ((a.x <= 0.5 + 1e-6 && ux < 0) || (a.x >= width - 0.5 - 1e-6 && ux > 0)) ux = -ux;
				} else if (d < 1e-9) ux = 1;
				const push = (gap - d) / 2 + 1e-3;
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
