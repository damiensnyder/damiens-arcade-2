// The nine body parts a mutant is made of, each at a level from 1 to 9, and what they cost.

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
export type Mutant = Levels & { name: string };

export const PART_NAMES: Record<Part, string> = {
	brains: 'Brains',
	eyes: 'Eyes',
	arms: 'Arm',
	hands: 'Hands',
	pecs: 'Chest',
	abs: 'Abs',
	hips: 'Hips',
	legs: 'Legs',
	feet: 'Feet'
};

export const PART_USES: Record<Part, string> = {
	brains: 'Maximum steps learned per play',
	eyes: 'Reaction time',
	arms: 'Throwing power and accuracy',
	hands: 'Catching ability',
	pecs: 'Tackling ability',
	abs: 'Blocking strength',
	hips: 'Evasiveness',
	legs: 'Top speed',
	feet: 'Acceleration and cutting'
};

export const MAX_LEVEL = 9;
/** What a part costs a season, in millions, by level. */
export const PRICES = [0, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];

export type TeamSize = 7 | 9 | 11;
export const TEAM_SIZES: readonly TeamSize[] = [7, 9, 11];

/** Yards from sideline to sideline. */
export const FIELD_WIDTH: Record<TeamSize, number> = { 7: 30, 9: 36, 11: 42 };

export const tenths = (v: number) => Math.round(v * 10) / 10;
export const cents = (v: number) => Math.round(v * 100) / 100;

export function costOf(mutant: Levels): number {
	return PARTS.reduce((sum, part) => sum + PRICES[mutant[part]], 0);
}

export function payroll(team: readonly Levels[]): number {
	return +team.reduce((sum, m) => sum + costOf(m), 0).toFixed(1);
}

/** A better part costs the difference in price. A worse one gives half of the difference back. */
export function swapCost(from: number, to: number): number {
	const gap = PRICES[to] - PRICES[from];
	return cents(to > from ? gap : gap / 2);
}

/** Millions, as players read them. */
export function money(millions: number): string {
	const v = Math.abs(millions);
	const sign = millions < 0 ? '−' : '';
	if (v >= 1000) return `${sign}$${+(v / 1000).toFixed(2)}B`;
	if (v === 0) return '$0';
	return v >= 0.9995 ? `${sign}$${+v.toFixed(1)}M` : `${sign}$${Math.round(v * 1000)}k`;
}
