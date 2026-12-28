// A team as it comes to a game: its mutants, its playbook, and which of the plays they can run.

import { playsFor } from '../data/index.js';
import { PARTS, type Levels, type Mutant, type TeamSize } from '../parts.js';
import {
	canSnap,
	knows,
	toRaw,
	type Book,
	type Formation,
	type NamedPlay,
	type PlayModel,
	type Side
} from '../plays/model.js';
import { parsePlay, type RawPlay } from '../sim/play.js';

/** A play as the simulator reads it. */
export const rawOf = (side: Side, play: PlayModel, size: TeamSize): RawPlay =>
	toRaw(side, play, side === 'D' ? playsFor(size).opener : null);

/** Whether these mutants can run it: someone to snap the ball, and the Brains for every part. */
export function canRun(side: Side, { m }: NamedPlay, team: readonly Mutant[]): boolean {
	if (side === 'O' && !canSnap(m)) return false;
	return knows(
		m,
		team.map((mutant) => mutant.brains)
	);
}

function isReadable(raw: RawPlay, side: Side, size: TeamSize): boolean {
	try {
		return !!parsePlay(raw, side, size);
	} catch {
		return false;
	}
}

export interface UsablePlay {
	formation: Formation;
	play: NamedPlay;
	raw: RawPlay;
	/** How often it's called when nobody picks. */
	weight: number;
}
export interface MatchTeam {
	name: string;
	mutants: Mutant[];
	book: Book;
	usable: Record<Side, UsablePlay[]>;
}

/**
 * `spare` stands in for a side of the playbook in which there's nothing they can run. The plays of the game's own teams
 * are made to fit, so those aren't checked.
 */
export function matchTeam(
	name: string,
	mutants: Mutant[],
	book: Book,
	size: TeamSize,
	{ spare, checked = true }: { spare?: Book; checked?: boolean } = {}
): MatchTeam {
	const usable = (side: Side, formations: Formation[]) =>
		formations.flatMap((formation) =>
			formation.plays.flatMap((play): UsablePlay[] => {
				if (checked && !canRun(side, play, mutants)) return [];
				const raw = rawOf(side, play.m, size);
				if (checked && !isReadable(raw, side, size)) return [];
				const weight =
					(formation.w || 1 / Math.max(1, formations.length)) *
					(play.w || 1 / formation.plays.length);
				return [{ formation, play, raw, weight }];
			})
		);
	const own = { ...book };
	const list = (side: Side) => {
		const plays = usable(side, book[side]);
		if (plays.length || !spare) return plays;
		own[side] = spare[side];
		return usable(side, spare[side]);
	};
	const plays = { O: list('O'), D: list('D') };
	return { name, mutants, book: own, usable: plays };
}

/** Everything the simulator needs to know about a team, in a form that can be sent to it. */
export interface TeamCard {
	men: Levels[];
	offense: { raw: RawPlay; weight: number }[];
	defense: RawPlay[];
}

export const cardOf = ({ mutants, usable }: MatchTeam): TeamCard => ({
	men: mutants.map(levelsOf),
	offense: usable.O.map(({ raw, weight }) => ({ raw, weight })),
	defense: usable.D.map(({ raw }) => raw)
});

const levelsOf = (m: Mutant): Levels =>
	Object.fromEntries(PARTS.map((part) => [part, m[part]])) as Levels;
