// A finished game, shown again. The tape only has the plays and the seeds, so every snap is run again, and comes out as
// it did.

import { tapedPlays, unpackLevels, unpackTape } from '../career/games.js';
import type { KeyedFixture } from '../career/rules.js';
import { squadOf } from '../career/season.js';
import type { Career } from '../career/types.js';
import { Stadium } from '../field/stadium.js';
import type { Mutant } from '../parts.js';
import { HOME, newGame, other, recordSnap, type Pair, type TapedSnap } from '../sim/game.js';
import { isTaped, logSnap, type Drive } from '../sim/log.js';
import type { SnapResult } from '../sim/result.js';
import { ask } from '../worker/client.svelte.js';
import { downText, resultText, scorerText } from './words.js';

/** Seconds between two snaps. */
const PAUSE = 1.1;
/** Going back this long after a snap starts it over. */
const START_OVER = 1.2;
const RATES = [1, 2, 4];

export class Replay {
	readonly stadium: Stadium;
	readonly teams: Pair<{ name: string; mutants: Mutant[] }>;
	readonly tape: TapedSnap[];

	at = $state(0);
	playing = $state(true);
	rate = $state(RATES[0]);
	/** Whether the snap on the field is over. */
	over = $state(false);
	/** The other team has taken the ball. */
	private returned = $state(false);
	broken = $state(false);
	/** As far as the tape has been read. */
	log = $state.raw<Drive[]>([]);
	private drives: number;
	private results = $state.raw<SnapResult[]>([]);
	private scores: Pair<number>[] = [];
	private stopped = false;

	constructor(
		private career: Career,
		fixture: KeyedFixture
	) {
		const played = career.games[fixture.key];
		this.tape = unpackTape(played.tape);
		this.drives = played.drives[0].length + played.drives[1].length;
		this.teams = [fixture.home, fixture.away].map((name, i) => {
			const squad = squadOf(career, name);
			const mutants = unpackLevels(played.levels[i]).map((levels, man) => ({
				...levels,
				name: squad[man].name
			}));
			return { name, mutants };
		}) as Replay['teams'];
		this.stadium = new Stadium(career.size);
		this.stadium.ontick = () => this.tick();
		this.goTo(0);
		void this.read();
	}

	stop(): void {
		this.stopped = true;
	}

	/** Runs the whole tape, in order, while the first snaps are already being watched. */
	private async read(): Promise<void> {
		const { career, teams, tape, drives } = this;
		const game = newGame(career.size);
		// the rules it was played by aren't on tape, but how many drives it had is
		const isOver = () => game.drives[0].length + game.drives[1].length >= drives;
		try {
			for (const snap of tape) {
				const plays = tapedPlays(career, snap);
				const result = await ask('snap', {
					size: career.size,
					offense: teams[snap.offense].mutants,
					defense: teams[other(snap.offense)].mutants,
					offensePlay: plays.O,
					defensePlay: plays.D,
					flipped: snap.flipped,
					yardsToGo: snap.yardsToGo,
					seed: snap.seed,
					returns: true
				}).answer;
				if (this.stopped) return;
				Object.assign(game, {
					offense: snap.offense,
					down: snap.down,
					yardsToGo: snap.yardsToGo
				});
				const summary = recordSnap(game, result, snap, null, isOver);
				if (!summary.then) delete result.then;
				else if (!summary.then.then) delete result.then!.then;
				this.log = logSnap(this.log, snap, result, summary, game.score);
				this.scores.push([...game.score]);
				this.results = [...this.results, result];
				if (this.results.length - 1 === this.at) this.goTo(this.at);
			}
		} catch (e) {
			console.error(e);
			this.broken = true;
		}
	}

	goTo(at: number): void {
		const snap = this.tape[at];
		if (!snap) return;
		const { stadium } = this;
		this.at = at;
		this.over = false;
		stadium.stop();
		stadium.line = -snap.yardsToGo;
		stadium.offense = snap.offense === HOME ? 0 : 1;
		const result = this.results[at];
		if (result) stadium.show(result);
	}

	private tick(): number {
		const { playback } = this.stadium;
		if (!playback) return 1;
		this.over = this.stadium.over;
		this.returned = this.stadium.returning;
		if (!this.playing) return 0;
		if (this.over && playback.after > PAUSE && this.at + 1 < this.tape.length)
			this.goTo(this.at + 1);
		return this.rate;
	}

	toggle(): void {
		this.playing = !this.playing;
		if (!this.playing || !this.over) return;
		this.goTo(this.at + 1 < this.tape.length ? this.at + 1 : 0);
	}
	next(): void {
		this.goTo(Math.min(this.tape.length - 1, this.at + 1));
	}
	previous(): void {
		const started = (this.stadium.playback?.time ?? 0) > START_OVER;
		this.goTo(started ? this.at : Math.max(0, this.at - 1));
	}
	faster(): void {
		this.rate = RATES[(RATES.indexOf(this.rate) + 1) % RATES.length];
	}

	// ---------- on the scoreboard

	get score(): Pair<number> {
		// `results` grows along with the scores
		const read = this.results.length;
		const last = this.at - (this.over ? 0 : 1);
		return last < 0 || last >= read ? [0, 0] : this.scores[last];
	}
	/** Of each team, from 1. */
	get drive(): number {
		let left = this.at;
		const i = this.log.findIndex((d) => (left -= d.snaps.filter(isTaped).length) < 0);
		return i < 0 ? Math.max(1, Math.ceil(this.log.length / 2)) : Math.ceil((i + 1) / 2);
	}
	/** The snap on the field, and any returns after it. */
	private get logged() {
		const all = this.log.flatMap((d) => d.snaps);
		const starts = all.flatMap((s, i) => (isTaped(s) ? [i] : []));
		const from = starts[this.at];
		return from === undefined ? [] : all.slice(from, starts[this.at + 1]);
	}
	get title(): string {
		const { logged } = this;
		if (this.over && logged.length) return resultText(logged.at(-1)!);
		if (this.returned && logged.length > 1) return resultText(logged[0]);
		return downText(this.tape[this.at]);
	}
	get scorer(): string {
		const { logged, teams } = this;
		const end = logged.at(-1);
		if (!this.over || !end || !end.points) return '';
		// every return is by the other team
		const { offense } = this.tape[this.at];
		const team = logged.length % 2 ? offense : other(offense);
		return scorerText(teams[team].mutants[end.last!].name, end.points);
	}
}
