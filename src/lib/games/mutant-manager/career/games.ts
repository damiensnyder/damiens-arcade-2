// Between a career and the simulator: what a team brings to a game, and what is kept of one.

import { PARTS, type Levels, type Mutant, type TeamSize } from '../parts.js';
import { playsFor } from '../data/index.js';
import {
	canSnap,
	knows,
	toRaw,
	type Book,
	type Formation,
	type NamedPlay,
	type Side
} from '../plays/model.js';
import { AWAY, HOME, type GameState, type Pair, type TapedSnap, type Team } from '../sim/game.js';
import { parsePlay, type RawPlay } from '../sim/play.js';
import type { KeyedFixture } from './rules.js';
import { ownBook, squadOf } from './season.js';
import type { Career, PlayedGame } from './types.js';

/** A playbook kept outside of any career, for practice and for teams that pick it. */
export interface Playbook extends Book {
	id: string;
	name: string;
}

/** A play as the simulator reads it. */
export function rawOf(side: Side, play: NamedPlay, size: TeamSize): RawPlay {
	return toRaw(side, play.m, side === 'D' ? playsFor(size).opener : null);
}

/** Whether these mutants can run it: someone to snap the ball, and the Brains for every part. */
export function canRun(side: Side, play: NamedPlay, team: readonly Mutant[]): boolean {
	if (side === 'O' && !canSnap(play.m)) return false;
	return knows(
		play.m,
		team.map((m) => m.brains)
	);
}

/**
 * The formations a team takes into a game. The player's come from the playbook picked in practice, as long as there is
 * something in it they can run.
 */
export function gameBook(career: Career, team: string, shelf: readonly Playbook[]): Book {
	const own = ownBook(career, team);
	if (team !== career.city) return own;
	const pick = (side: Side): Formation[] => {
		const picked = shelf.find((b) => b.id === career.inUse[side])?.[side];
		const runs = picked?.some((f) => f.plays.some((p) => canRun(side, p, career.mutants)));
		return runs ? picked! : (career.book ?? own)[side];
	};
	return { O: pick('O'), D: pick('D') };
}

export interface TeamCard {
	men: Levels[];
	offense: { raw: RawPlay; weight: number }[];
	defense: RawPlay[];
}

/** Everything the simulator needs to know about a team, in a form that can be sent to it. */
export function teamCard(career: Career, team: string, shelf: readonly Playbook[]): TeamCard {
	const men = squadOf(career, team);
	const book = gameBook(career, team, shelf);
	const isPlayer = team === career.city;
	const list = (side: Side) => {
		const all = (formations: Formation[]) =>
			formations.flatMap((f) =>
				f.plays.map((p) => ({
					play: p,
					weight: (f.w || 1 / Math.max(1, formations.length)) * (p.w || 1 / f.plays.length)
				}))
			);
		const usable = ({ play }: { play: NamedPlay }) =>
			!isPlayer || (canRun(side, play, men) && isReadable(side, play, career.size));
		const picked = all(book[side]).filter(usable);
		return picked.length ? picked : all(ownBook(career, team)[side]).filter(usable);
	};
	return {
		men: men.map(levelsOf),
		offense: list('O').map(({ play, weight }) => ({ raw: rawOf('O', play, career.size), weight })),
		defense: list('D').map(({ play }) => rawOf('D', play, career.size))
	};
}

function isReadable(side: Side, play: NamedPlay, size: TeamSize): boolean {
	try {
		return !!parsePlay(rawOf(side, play, size), side, size);
	} catch {
		return false;
	}
}

const levelsOf = (m: Mutant): Levels =>
	Object.fromEntries(PARTS.map((part) => [part, m[part]])) as Levels;

// ---------- what is kept of a game

export const packLevels = (team: readonly Levels[]) =>
	team.map((m) => PARTS.map((part) => m[part]).join('')).join('');

export function unpackLevels(text: string): Levels[] {
	const men: Levels[] = [];
	for (let i = 0; i < text.length; i += PARTS.length)
		men.push(Object.fromEntries(PARTS.map((part, j) => [part, +text[i + j]])) as Levels);
	return men;
}

export const packTape = (tape: readonly TapedSnap[]) =>
	tape
		.map((s) => [s.offense, s.play, s.defense, +s.flipped, s.yardsToGo, s.down, s.seed].join())
		.join(';');

export function unpackTape(text: string): TapedSnap[] {
	if (!text) return [];
	return text.split(';').map((line) => {
		const [offense, play, defense, flipped, yardsToGo, down, seed] = line.split(',').map(Number);
		return { offense: offense as Team, play, defense, flipped: !!flipped, yardsToGo, down, seed };
	});
}

/** Files a finished game. `cards` are what the teams brought, which the snaps on its tape point into. */
export function recordGame(
	career: Career,
	fixture: KeyedFixture,
	game: Pick<GameState, 'score' | 'box' | 'drives' | 'tape'>,
	cards: Pair<Pick<TeamCard, 'men' | 'defense'> & { offense: { raw: RawPlay }[] }>
): Career {
	const plays = { O: [...career.plays.O], D: [...career.plays.D] };
	const places = { O: new Map<string, number>(), D: new Map<string, number>() };
	for (const side of ['O', 'D'] as const) plays[side].forEach((p, i) => places[side].set(p, i));
	const place = (side: Side, raw: RawPlay) => {
		const text = JSON.stringify(raw);
		let i = places[side].get(text);
		if (i === undefined) places[side].set(text, (i = plays[side].push(text) - 1));
		return i;
	};
	const tape = game.tape.map((s) => ({
		...s,
		play: place('O', cards[s.offense].offense[s.play].raw),
		defense: place('D', cards[s.offense === HOME ? AWAY : HOME].defense[s.defense])
	}));
	const played: PlayedGame = {
		score: game.score,
		box: game.box.map((team) =>
			team.map((line) => line.map((v) => Math.round(v * 10) / 10))
		) as Pair<PlayedGame['box'][0]>,
		drives: game.drives,
		tape: packTape(tape),
		levels: [packLevels(cards[HOME].men), packLevels(cards[AWAY].men)]
	};
	return { ...career, plays, games: { ...career.games, [fixture.key]: played } };
}

/** The two plays of a snap on tape. The defense is as drawn, even where the tape says it was flipped. */
export const tapedPlays = (career: Career, snap: TapedSnap): Record<Side, RawPlay> => ({
	O: JSON.parse(career.plays.O[snap.play]),
	D: JSON.parse(career.plays.D[snap.defense])
});
