// Between a career and the simulator: what a team brings to a game, and what is kept of one.

import { PARTS, type Levels } from '../parts.js';
import { canRun, matchTeam, type MatchTeam, type TeamCard } from '../match/team.js';
import type { Book, Formation, Side } from '../plays/model.js';
import type { Playbook } from '../plays/playbooks.js';
import { AWAY, HOME, type GameState, type Pair, type TapedSnap, type Team } from '../sim/game.js';
import type { RawPlay } from '../sim/play.js';
import type { KeyedFixture } from './rules.js';
import { ownBook, squadOf } from './season.js';
import type { Career, PlayedGame } from './types.js';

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

/** A team of a career as it comes to a game. */
export const teamFor = (career: Career, team: string, shelf: readonly Playbook[]): MatchTeam =>
	matchTeam(team, squadOf(career, team), gameBook(career, team, shelf), career.size, {
		spare: ownBook(career, team),
		checked: team === career.city
	});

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
