// The nine body parts a mutant is made of, each at a level from 1 to 9.

export const PARTS = [
	'brains',
	'eyes',
	'arms',
	'hands',
	'pecs',
	'abs',
	'hips',
	'legs',
	'feet'
] as const;
export type Part = (typeof PARTS)[number];
export type Levels = Record<Part, number>;

export const MAX_LEVEL = 9;

export type TeamSize = 7 | 9 | 11;
export const TEAM_SIZES: readonly TeamSize[] = [7, 9, 11];

/** Yards from sideline to sideline. */
export const FIELD_WIDTH: Record<TeamSize, number> = { 7: 30, 9: 36, 11: 42 };
