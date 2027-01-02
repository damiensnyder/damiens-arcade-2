// The rules around the snaps: downs, drives, points and when it's over. Nothing in here knows whether anyone is watching,
// so the game on the screen, the ones nobody watches and a game between two players all go through `recordSnap`.
//
//   Each team gets nine drives of four downs, starting 30 yards out. The visitors have the ball first.
//   After an interception or a lost fumble the other team's drive begins with the return, and goes on from wherever that
//   ends. A return that scores is all of that drive.
//   A man's first touchdown is worth 3, his second 4, and so on. A safety costs his team
//   what his next touchdown would be worth, and makes that worth 1 less.
//   It ends early once the team that's behind can't catch up in the drives it has left, even if its best scorer gets into
//   the end zone on all of them, and goes on while it's tied after nine.
//   Without the mercy rule, whoever is behind after nine drives goes on for as long as they score.

import type { Levels, TeamSize } from '../parts.js';
import { addStat, addToBox, blankBox, whoCarried, type Box } from './box.js';
import { FIELD_LENGTH } from './constants.js';
import { draw, weigh, type CoordinatorData, type Met, type Odds } from './coordinator.js';
import { flipDefense, type Play } from './play.js';
import type { Outcome, SnapResult } from './result.js';
import { Rng } from './rng.js';
import { runSnap } from './snap.js';

export const HOME = 0;
export const AWAY = 1;
export type Team = typeof HOME | typeof AWAY;
/** The home team's first. */
export type Pair<T> = [home: T, away: T];

/**
 * Goes up whenever the same seed gives another snap than before. Games on tape from any other one can't be shown again.
 * 13 was tried and taken back, so the next one is 14.
 */
export const ENGINE = 12;

export const START = 30;
export const DRIVES = 9;
export const DOWNS = 4;
/** What a man's first touchdown of a game is worth. Each one after that is worth 1 more than his last. */
export const TOUCHDOWN = 3;
/** A game still tied after this many drives each is settled by a coin. */
const LONGEST = 40;
/** How far back a defense remembers. */
const MEMORY = 60;

/** What can differ from one game to the next. */
export interface Rules {
	mercyRule: boolean;
}
export const USUAL: Rules = { mercyRule: true };

export interface TapedSnap {
	offense: Team;
	/** Numbers of the two plays, from wherever the game got them. */
	play: number;
	defense: number;
	flipped: boolean;
	yardsToGo: number;
	down: number;
	seed: number;
}

export interface GameState {
	size: TeamSize;
	rules: Rules;
	score: Pair<number>;
	/** What a first touchdown is worth. */
	touchdown: number;
	/** How many each man has scored, less one for every safety, which may take him below zero. */
	touchdowns: Pair<number[]>;
	box: Pair<Box>;
	/** What each drive came to, in points. Below zero it was a safety. */
	drives: Pair<number[]>;
	/** What each team's defense has been through. */
	met: Pair<Met[]>;
	offense: Team;
	/** Of both teams, from 1. */
	drive: number;
	down: number;
	yardsToGo: number;
	over: boolean;
	tape: TapedSnap[];
}

export function newGame(size: TeamSize, rules = USUAL, touchdown = TOUCHDOWN): GameState {
	const pair = <T>(make: () => T): Pair<T> => [make(), make()];
	return {
		size,
		rules,
		score: [0, 0],
		touchdown,
		touchdowns: pair(() => Array<number>(size).fill(0)),
		box: pair(() => blankBox(size)),
		drives: pair(() => []),
		met: pair(() => []),
		offense: AWAY,
		drive: 1,
		down: 1,
		yardsToGo: START,
		over: false,
		tape: []
	};
}

export const other = (team: Team): Team => (team === HOME ? AWAY : HOME);
export const hundredths = (v: number) => Math.round(v * 100) / 100;
const onField = (yards: number) => hundredths(Math.min(FIELD_LENGTH - 1, Math.max(1, yards)));

/** How far the ball moved. */
export const gainOf = (result: SnapResult) => (result.outcome === 'incomplete' ? 0 : result.yards);

export interface SnapSummary {
	/** Who had the ball last, by number from 0. */
	last: number | null;
	pass: boolean;
	/** For the offense. Below zero it was a safety. */
	points: number;
	driveOver: boolean;
	/** The ball was on the ground, and his team kept it. */
	fumbled?: boolean;
	/** What the other team did with a ball it took, as the first thing on its own drive. */
	then?: SnapSummary;
}

/** Without the mercy rule: whether the team that's behind has had nine drives, and as many as the others, and just failed. */
function isBeaten({ score, drives }: Pick<GameState, 'score' | 'drives'>): boolean {
	if (score[HOME] === score[AWAY]) return false;
	const behind = score[HOME] < score[AWAY] ? HOME : AWAY;
	const theirs = drives[behind];
	return (
		theirs.length >= DRIVES &&
		theirs.length >= drives[other(behind)].length &&
		theirs[theirs.length - 1] <= 0
	);
}

/** With the mercy rule: whether the team that's behind can't make up for it anymore. `drives` is how many each has had. */
export function isOutOfReach(
	{ score, touchdowns, touchdown }: Pick<GameState, 'score' | 'touchdowns' | 'touchdown'>,
	drives: Pair<number>
): boolean {
	if (score[HOME] === score[AWAY]) return false;
	const behind = score[HOME] < score[AWAY] ? HOME : AWAY;
	const left = Math.max(DRIVES, ...drives) - drives[behind];
	const next = touchdown + Math.max(...touchdowns[behind]);
	const most = left * next + (left * (left - 1)) / 2;
	return Math.abs(score[HOME] - score[AWAY]) > most;
}

/** Whether a game is decided now that this team's drive is over. */
function isOver(
	game: Pick<GameState, 'rules' | 'score' | 'touchdowns' | 'touchdown' | 'drives' | 'drive'>,
	offense: Team
): boolean {
	if (offense === HOME && game.drive >= LONGEST * 2) return true;
	const [home, away] = game.drives;
	return game.rules.mercyRule ? isOutOfReach(game, [home.length, away.length]) : isBeaten(game);
}

/** Whether losing the ball now would be the end, so that there's no return. */
export function isLastChance(game: GameState): boolean {
	const drives = game.drives.map((d, i) => (i === game.offense ? [...d, 0] : d)) as Pair<number[]>;
	return isOver({ ...game, drives }, game.offense);
}

/** The team with the ball is done with it. The other one goes next, from `next` yards out. */
function endDrive(game: GameState, points: number, next: number, over: typeof isOver): void {
	const { offense } = game;
	game.drives[offense].push(points);
	if (over(game, offense)) {
		if (game.score[HOME] === game.score[AWAY]) game.score[Math.random() < 0.5 ? HOME : AWAY]++;
		game.over = true;
		return;
	}
	game.offense = other(offense);
	game.drive++;
	game.down = 1;
	game.yardsToGo = next;
}

const isScore = (outcome: Outcome) => outcome === 'td' || outcome === 'safety';

/** The points for a snap or a return, if it came to any. */
function countPoints(game: GameState, outcome: Outcome, last: number | null): number {
	if (!isScore(outcome) || last === null) return 0;
	const { offense, touchdown } = game;
	const had = game.touchdowns[offense];
	// a touchdown is never worth less than nothing
	const worth = touchdown + had[last];
	const points = outcome === 'td' ? worth : 0 - worth;
	had[last] = outcome === 'td' ? had[last] + 1 : Math.max(-touchdown, had[last] - 1);
	game.score[offense] += points;
	addStat(game.box[offense][last], 'points', points);
	return points;
}

/** What the other team did with a ball it took. */
function countReturn(
	game: GameState,
	then: SnapResult | undefined,
	over: typeof isOver
): SnapSummary | undefined {
	if (!then || game.over) return undefined;
	const { offense } = game;
	const { outcome } = then;
	addToBox(then, game.box[offense], game.box[other(offense)], true);
	const { last } = whoCarried(then);
	const points = countPoints(game, outcome, last);
	const driveOver = isScore(outcome) || outcome === 'fumble';
	const summary: SnapSummary = { last, pass: false, points, driveOver };
	if (!driveOver) {
		game.yardsToGo = outcome === 'touchback' ? START : onField(-then.los - then.yards);
		return summary;
	}
	endDrive(game, points, START, over);
	return { ...summary, then: countReturn(game, then.then, over) };
}

/** Counts a snap. The game moves on to the next down, the next drive or the end. */
export function recordSnap(
	game: GameState,
	result: SnapResult,
	taped: Pick<TapedSnap, 'play' | 'defense' | 'flipped' | 'seed'>,
	called: Pick<Met, 'formation' | 'defense' | 'flipped'> | null,
	over = isOver
): SnapSummary {
	const { offense, yardsToGo, down } = game;
	const defense = other(offense);
	const { outcome } = result;
	const gain = gainOf(result);
	const { last, pass } = whoCarried(result);
	addToBox(result, game.box[offense], game.box[defense]);
	game.tape.push({ ...taped, offense, yardsToGo, down });
	if (called) {
		const met = game.met[defense];
		met.push({ ...called, yards: gain, outcome, yardsToGo });
		if (met.length > MEMORY) met.shift();
	}

	const points = countPoints(game, outcome, last);
	const taken = outcome === 'interception' || outcome === 'fumble';
	const driveOver = isScore(outcome) || taken || down === DOWNS;
	const fumbled = !taken && result.events.some((e) => e.type === 'fumble');
	const summary: SnapSummary = { last, pass, points, driveOver, fumbled };
	if (!driveOver) {
		game.down++;
		game.yardsToGo = onField(yardsToGo - gain);
		return summary;
	}
	endDrive(
		game,
		points,
		isScore(outcome) ? START : onField(FIELD_LENGTH - (yardsToGo - gain)),
		over
	);
	return taken ? { ...summary, then: countReturn(game, result.then, over) } : summary;
}

// ---------- games nobody watches

export interface WeightedPlay {
	play: Play;
	weight: number;
}
/** A team as the simulator sees it. */
export interface Side {
	men: readonly Levels[];
	offense: WeightedPlay[];
	defense: Play[];
}

export const newSeed = () => Math.floor(Math.random() * 1e9);

/** One of a list, likelier the more it weighs. */
export function pickWeighted(weights: readonly number[], random = Math.random): number {
	let left = random() * weights.reduce((sum, w) => sum + w, 0);
	const i = weights.findIndex((w) => (left -= w) < 0);
	return Math.max(0, i);
}

/** What the coordinator of the team without the ball calls, seeing only how the offense lines up. */
export function callDefense(
	game: Pick<GameState, 'size' | 'met' | 'offense' | 'yardsToGo'>,
	sides: Pair<Pick<Side, 'men' | 'defense'>>,
	offensePlay: Play,
	data: CoordinatorData
): { index: number; flipped: boolean; called: Pick<Met, 'formation' | 'defense' | 'flipped'> } {
	const team = other(game.offense);
	const { defense } = sides[team];
	const odds: Odds = weigh(
		{
			size: game.size,
			offensePlay,
			defenses: defense,
			offense: sides[game.offense].men,
			defense: sides[team].men,
			yardsToGo: game.yardsToGo,
			met: game.met[team]
		},
		data
	);
	const { index, flipped } = draw(odds, { random: Math.random });
	return {
		index,
		flipped,
		called: { formation: odds.formation, defense: odds.keys[index], flipped }
	};
}

/** Plays one snap of a game that nobody is watching. */
export function playSnap(
	game: GameState,
	sides: Pair<Side>,
	data: CoordinatorData
): { result: SnapResult; summary: SnapSummary } {
	const offense = sides[game.offense];
	const defense = sides[other(game.offense)];
	const play = pickWeighted(offense.offense.map((p) => p.weight));
	const offensePlay = offense.offense[play].play;
	const { index, flipped, called } = callDefense(game, sides, offensePlay, data);
	const seed = newSeed();
	const defensePlay = defense.defense[index];
	const result = runSnap(
		{
			size: game.size,
			offense: offense.men,
			defense: defense.men,
			offensePlay,
			defensePlay: flipped ? flipDefense(defensePlay) : defensePlay,
			yardsToGo: game.yardsToGo,
			rng: new Rng(seed)
		},
		false,
		!isLastChance(game)
	);
	const summary = recordSnap(game, result, { play, defense: index, flipped, seed }, called);
	return { result, summary };
}
