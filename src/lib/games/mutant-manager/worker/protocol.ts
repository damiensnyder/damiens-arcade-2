// What the page asks the simulator for. It runs in a worker so that the screen never waits for it.

import type { Levels, TeamSize } from '../parts.js';
import type { Call } from '../sim/coordinator.js';
import type { Met } from '../sim/coordinator.js';
import type { GameState, Pair } from '../sim/game.js';
import type { RawPlay } from '../sim/play.js';
import type { Outcome, SnapResult } from '../sim/result.js';
import type { TeamCard } from '../career/games.js';

export interface SnapQuestion {
	size: TeamSize;
	offense: Levels[];
	defense: Levels[];
	offensePlay: RawPlay;
	defensePlay: RawPlay;
	/** Runs the defense the other way round. */
	flipped?: boolean;
	yardsToGo: number;
	seed: number;
}
export interface CallQuestion {
	size: TeamSize;
	offense: Levels[];
	defense: Levels[];
	/** Only where everybody lines up is looked at. */
	offensePlay: RawPlay;
	defenses: RawPlay[];
	yardsToGo: number;
	met: Met[];
	practice?: boolean;
	/** How many calls to draw. */
	count: number;
}
export interface CallAnswer {
	calls: Call[];
	formation: Met['formation'];
	/** By defense. */
	keys: string[];
}
export type FinishedGame = Pick<GameState, 'score' | 'box' | 'drives' | 'tape'>;
export interface Progress {
	score: Pair<number>;
	drive: number;
}
export type Tested = { outcome: Outcome; yards: number };

export interface Jobs {
	snap: { ask: SnapQuestion; answer: SnapResult; progress: never };
	call: { ask: CallQuestion; answer: CallAnswer; progress: never };
	game: {
		ask: { size: TeamSize; cards: Pair<TeamCard> };
		answer: FinishedGame;
		progress: Progress;
	};
	/** The same few snaps many times. */
	test: {
		ask: { snaps: SnapQuestion[] };
		answer: null;
		progress: { from: number; results: Tested[] };
	};
}
export type JobKind = keyof Jobs;

export type ToWorker =
	| { [K in JobKind]: { id: number; kind: K; ask: Jobs[K]['ask'] } }[JobKind]
	| { id: number; kind: 'stop' };
export type FromWorker =
	| { id: number; progress: unknown }
	| { id: number; answer: unknown }
	| { id: number; error: string };
