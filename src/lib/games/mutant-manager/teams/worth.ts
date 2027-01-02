// What a level more is worth, in points, from thousands of games between lineups that cost the same. Brains don't count,
// since a playbook is made to fit them.

import { PARTS, type Levels, type TeamSize } from '../parts.js';
import type { Tier } from './leagues.js';
import { squadLevels } from './squads.js';

export type Group = 'qb' | 'rb' | 'wr' | 'te' | 'ol';

export function groupsOf(size: TeamSize): Record<Group | 'all', number[]> {
	const from = (start: number) => Array.from({ length: size - start }, (_, i) => start + i);
	const te = size === 11 ? 5 : 4;
	const wr = size === 11 ? [2, 3, 4] : [2, 3];
	return { qb: [0], rb: [1], wr, te: [te], ol: from(te + 1), all: from(0) };
}

type Worth = Partial<Levels>;

/** What whoever gets the ball adds to a play, in points a snap. */
export const CARRIES: Record<Group, Worth> = {
	qb: { hands: 0.017, hips: 0.035, legs: 0.008, feet: 0.035 },
	rb: { hands: 0.003, hips: 0.04, legs: 0.034, feet: 0.032 },
	wr: { eyes: 0.005, arms: 0.005, hands: 0.021, abs: 0.006, hips: 0.01, legs: 0.004, feet: 0.011 },
	te: { hands: 0.01, hips: 0.008, legs: 0.002, feet: 0.021 },
	ol: {}
};
/** And what the quarterback adds when he throws it. */
export const THROWS: Worth = { eyes: 0.01, arms: 0.017 };

/** What a man brings in a game whoever gets the ball: on defense, and as a blocker. */
export const HELPS: Record<Group, Worth> = {
	qb: { eyes: 0.07, arms: 0.05, pecs: 0.34, abs: 0.12, hips: 0.02, legs: 0.05, feet: 0.33 },
	rb: { eyes: 0.25, hands: 0.1, pecs: 0.33, abs: 0.5, hips: 0.03, legs: 0.15, feet: 0.37 },
	wr: { eyes: 0.11, pecs: 0.3, abs: 0.25, hips: 0.1, legs: 0.08, feet: 0.34 },
	te: { eyes: 0.26, hands: 0.02, pecs: 0.31, abs: 0.4, hips: 0.03, legs: 0.07, feet: 0.29 },
	ol: { eyes: 0.08, pecs: 0.12, abs: 0.37, hips: 0.03, legs: 0.02, feet: 0.2 }
};
/**
 * A point a snap by this many is what it comes to in a game, next to what a lineup brings without the ball. That counts
 * for more at 11 a side.
 */
export const SNAPS: Record<TeamSize, number> = { 7: 52, 9: 58, 11: 32 };

/** What a lineup brings without the ball by tier, next to the practice squad, when it costs the usual part of the cap. */
export const USUAL_HELPS = [-7, -6.6, -3.6];

export const gain = (man: Levels, usual: Levels, worth: Worth) =>
	PARTS.reduce((sum, part) => sum + (worth[part] ?? 0) * (man[part] - usual[part]), 0);

/** What a lineup does for the plays of each man, next to the practice squad. */
export function playersOf(men: readonly Levels[], size: TeamSize, tier: Tier) {
	const usual = squadLevels(size, tier);
	const groups = groupsOf(size);
	const groupOf = (i: number) =>
		(Object.keys(CARRIES) as Group[]).find((g) => groups[g].includes(i))!;
	return {
		carries: men.map((man, i) => gain(man, usual[i], CARRIES[groupOf(i)])),
		throws: gain(men[0], usual[0], THROWS),
		/** In points a game at 9 a side. */
		helps: (men.reduce((sum, man, i) => sum + gain(man, usual[i], HELPS[groupOf(i)]), 0) * 9) / size
	};
}
