// The box score: what each man did, snap by snap.

import type { TeamSize } from '../parts.js';
import type { SnapResult } from './result.js';

/** In the order they are saved in. */
export const STATS = [
	'completions',
	'attempts',
	'passYards',
	'passTouchdowns',
	'intercepted',
	'catches',
	'targets',
	'catchYards',
	'catchTouchdowns',
	'runs',
	'runYards',
	'runTouchdowns',
	'fumbles',
	'lost',
	'tackles',
	'tacklesForLoss',
	'breakups',
	'interceptions',
	'forced',
	'takeaways',
	'points'
] as const;
export type Stat = (typeof STATS)[number];
/** Each man's numbers, in the order of STATS. */
export type Box = number[][];

const AT = Object.fromEntries(STATS.map((stat, i) => [stat, i])) as Record<Stat, number>;

export function blankBox(size: TeamSize): Box {
	return Array.from({ length: size }, () => STATS.map(() => 0));
}

export const statOf = (line: readonly number[], stat: Stat) => line[AT[stat]];

export function addStat(line: number[], stat: Stat, amount = 1): void {
	line[AT[stat]] += amount;
}

export interface Carried {
	/** The last man of the offense to have the ball. */
	last: number | null;
	pass: boolean;
}

/** Who ended up with the ball, as a number into the offense, and whether it was thrown. */
export function whoCarried(result: SnapResult): Carried {
	const holder = result.holders.findLast((h) => h !== null) ?? null;
	return {
		last: holder !== null && result.men[holder].side === 'O' ? numberOf(result, holder) : null,
		pass: result.events.some((e) => e.type === 'throw')
	};
}

const numberOf = (result: SnapResult, man: number) => +result.men[man].id.slice(1) - 1;

/** Adds a snap to both teams' boxes. Yards on a return aren't rushing yards. */
export function addToBox(result: SnapResult, offense: Box, defense: Box, isReturn = false): void {
	const add = (man: number | undefined, stat: Stat, amount = 1) => {
		if (man === undefined) return;
		const box = result.men[man].side === 'O' ? offense : defense;
		addStat(box[numberOf(result, man)], stat, amount);
	};
	const { outcome, events } = result;
	const yards = Math.round(result.yards * 10) / 10;
	const fumbles = events.filter((e) => e.type === 'fumble');
	let passer: number | undefined;
	let caught = false;
	for (const e of events) {
		switch (e.type) {
			case 'throw':
				passer = e.from;
				caught = false;
				add(e.from, 'attempts');
				add(e.to, 'targets');
				break;
			case 'catch':
				caught = true;
				add(passer, 'completions');
				add(e.by, 'catches');
				break;
			case 'interception':
				add(passer, 'intercepted');
				add(e.by, 'interceptions');
				add(e.by, 'takeaways');
				break;
			case 'incomplete':
				if (['broken up', 'batted down', 'knocked loose'].includes(e.why)) add(e.by, 'breakups');
				break;
			case 'tackle':
			case 'sack':
				for (const man of e.by) {
					add(man, 'tackles');
					// one that jarred the ball loose counts from where it was made
					const last = !fumbles.length || e.t > fumbles[fumbles.length - 1].t;
					if (!isReturn && (last ? yards : e.y - result.los) < 0) add(man, 'tacklesForLoss');
				}
				break;
			case 'fumble':
				add(e.carrier, 'fumbles');
				add(e.by, 'forced');
				if (outcome === 'fumble' && e === fumbles[fumbles.length - 1]) {
					add(e.carrier, 'lost');
					add(e.by ?? result.taker, 'takeaways');
				}
				break;
		}
	}
	if (isReturn) return;
	const { last } = whoCarried(result);
	if (last === null || outcome === 'incomplete' || outcome === 'interception') return;
	// what a teammate does with a ball he picks up is neither a run nor a catch
	const [lost] = fumbles;
	const own = !lost || numberOf(result, lost.carrier) === last;
	const line = offense[own ? last : numberOf(result, lost.carrier)];
	const gained = own ? yards : Math.min(yards, Math.round((lost.y - result.los) * 10) / 10);
	const touchdown = own && outcome === 'td' ? 1 : 0;
	if (caught) {
		add(passer, 'passYards', gained);
		addStat(line, 'catchYards', gained);
		add(passer, 'passTouchdowns', touchdown);
		addStat(line, 'catchTouchdowns', touchdown);
	} else if (!events.some((e) => e.type === 'sack')) {
		addStat(line, 'runs');
		addStat(line, 'runYards', gained);
		addStat(line, 'runTouchdowns', touchdown);
	}
}
