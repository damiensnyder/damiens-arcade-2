// How the screens word things.

import type { Phase } from '../career/types.js';

export const ordinal = (n: number) => {
	const teen = n % 100 > 10 && n % 100 < 14;
	return n + ((!teen && ['th', 'st', 'nd', 'rd'][n % 10]) || 'th');
};

/** Numbers separated by a proper dash, like a score or a record. */
export const score = (...numbers: number[]) => numbers.join('–');

/** A whole number, or with one decimal, with a proper minus. */
export const number = (v: number, decimals = 0) => v.toFixed(decimals).replace(/^-/, '−');

export const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

/** How far along a career is. */
export function whenText(c: { phase: Phase; week: number; playoffRound: number }): string {
	switch (c.phase) {
		case 'season':
			return `week ${c.week + 1}`;
		case 'playoffs':
			return c.playoffRound > 1 ? 'the final' : 'playoffs';
		case 'cup':
			return 'Solar System Cup';
		case 'new':
			return 'new season';
		case 'over':
			return 'season over';
	}
}
