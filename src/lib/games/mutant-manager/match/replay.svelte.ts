// A finished game, shown again. The tape only has the plays and the seeds, so every snap is run again, and comes out as
// it did.

import { tapedPlays, unpackLevels, unpackTape } from '../career/games.js';
import type { KeyedFixture } from '../career/rules.js';
import { squadOf } from '../career/season.js';
import type { Career } from '../career/types.js';
import { Stadium } from '../field/stadium.js';
import type { Mutant } from '../parts.js';
import { HOME, newGame, other, recordSnap, type Pair, type TapedSnap } from '../sim/game.js';
import { logSnap, type Drive } from '../sim/log.js';
import type { SnapResult } from '../sim/result.js';
import { ask } from '../worker/client.svelte.js';
import { downText, resultText } from './words.js';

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
	broken = $state(false);
	/** As far as the tape has been read. */
	log = $state.raw<Drive[]>([]);
	private results = $state.raw<SnapResult[]>([]);
	private scores: Pair<number>[] = [];
	private stopped = false;

	constructor(
		private career: Career,
		fixture: KeyedFixture
	) {
		const played = career.games[fixture.key];
		this.tape = unpackTape(played.tape);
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
		const { career, teams, tape } = this;
		const game = newGame(career.size);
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
					seed: snap.seed
				}).answer;
				if (this.stopped) return;
				Object.assign(game, {
					offense: snap.offense,
					down: snap.down,
					yardsToGo: snap.yardsToGo
				});
				const summary = recordSnap(game, result, snap, null);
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
		if (result) stadium.show(result, true);
	}

	private tick(): number {
		const { playback } = this.stadium;
		if (!playback) return 1;
		this.over = playback.over;
		if (!this.playing) return 0;
		if (playback.after > PAUSE && this.at + 1 < this.tape.length) this.goTo(this.at + 1);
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
		const starts = this.tape.slice(0, this.at + 1).filter((s) => s.down === 1).length;
		return Math.ceil(starts / 2);
	}
	private get logged() {
		return this.log.flatMap((d) => d.snaps)[this.at];
	}
	get title(): string {
		return this.over && this.logged ? resultText(this.logged) : downText(this.tape[this.at]);
	}
	get scorer(): string {
		const { logged } = this;
		if (!this.over || !logged || logged.points <= 0) return '';
		return `No. ${logged.last! + 1}, +${logged.points}`;
	}
}
