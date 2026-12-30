// What happened in a game, drive by drive, for the summary beside the field.

import { gainOf, other, type GameState, type Pair, type SnapSummary, type Team } from './game.js';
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
	/** Not a snap of its own: what he did with a ball his team took. */
	returned?: true;
}
export interface Drive {
	offense: Team;
	snaps: LoggedSnap[];
	over: boolean;
	score: Pair<number>;
}

/** Whether it was a snap, and not the return after one. */
export const isTaped = (snap: LoggedSnap) => !snap.returned;

function add(
	log: readonly Drive[],
	offense: Team,
	snap: LoggedSnap,
	over: boolean,
	score: Pair<number>
): Drive[] {
	const current = log.at(-1);
	const goesOn = current && !current.over;
	return [
		...(goesOn ? log.slice(0, -1) : log),
		{ offense, snaps: [...(goesOn ? current.snaps : []), snap], over, score: [...score] }
	];
}

/** `before` is the game as it was at the snap. The log is replaced, never changed. */
export function logSnap(
	log: readonly Drive[],
	before: Pick<GameState, 'offense' | 'down' | 'yardsToGo'>,
	result: SnapResult,
	{ last, pass, points, driveOver, then }: SnapSummary,
	score: Pair<number>,
	name?: string
): Drive[] {
	const { offense, down, yardsToGo } = before;
	const { outcome } = result;
	const yards = points > 0 ? yardsToGo : outcome === 'interception' ? 0 : gainOf(result);
	const snap: LoggedSnap = { down, yardsToGo, outcome, pass, last, yards, points, name };
	// the last of these to happen has the score as it is now
	const at = (s: SnapSummary | undefined, team: Team): Pair<number> => {
		const pair: Pair<number> = [...score];
		for (; s; s = s.then, team = other(team)) {
			if (s.points > 0) pair[team] -= s.points;
			else if (s.points < 0) pair[other(team)]--;
		}
		return pair;
	};
	let team = other(offense);
	let all = add(log, offense, snap, driveOver, at(then, team));
	let back = result.then;
	for (let s = then; s && back; s = s.then, back = back.then, team = other(team))
		all = add(
			all,
			team,
			{
				down: 0,
				yardsToGo: -back.los,
				outcome: back.outcome,
				pass: false,
				last: s.last,
				yards: back.outcome === 'touchback' || back.outcome === 'fumble' ? 0 : back.yards,
				points: s.points,
				returned: true
			},
			s.driveOver,
			at(s.then, other(team))
		);
	return all;
}
