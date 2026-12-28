// What happened in a game, drive by drive, for the summary beside the field.

import { gainOf, type GameState, type Pair, type SnapSummary, type Team } from './game.js';
import type { Outcome, SnapResult } from './result.js';

export interface LoggedSnap {
	down: number;
	yardsToGo: number;
	outcome: Outcome;
	/** Whether it was thrown, and who had the ball last, from 0. */
	pass: boolean;
	last: number | null;
	yards: number;
	/** For the offense. -1 is a safety. */
	points: number;
	/** What the player's own play was called. */
	name?: string;
}
export interface Drive {
	offense: Team;
	snaps: LoggedSnap[];
	over: boolean;
	score: Pair<number>;
}

/** `before` is the game as it was at the snap. The log is replaced, never changed. */
export function logSnap(
	log: readonly Drive[],
	before: Pick<GameState, 'offense' | 'down' | 'yardsToGo'>,
	result: SnapResult,
	{ last, pass, points, driveOver }: SnapSummary,
	score: Pair<number>,
	name?: string
): Drive[] {
	const { offense, down, yardsToGo } = before;
	const { outcome } = result;
	const yards = points > 0 ? yardsToGo : outcome === 'interception' ? 0 : gainOf(result);
	const snap: LoggedSnap = { down, yardsToGo, outcome, pass, last, yards, points, name };
	const current = log.at(-1);
	const goesOn = current && !current.over;
	return [
		...(goesOn ? log.slice(0, -1) : log),
		{
			offense,
			snaps: [...(goesOn ? current.snaps : []), snap],
			over: driveOver,
			score: [...score]
		}
	];
}
