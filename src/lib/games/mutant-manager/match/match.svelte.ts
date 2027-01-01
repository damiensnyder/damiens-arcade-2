// A game with the player in it, from the first huddle to the last whistle. The rules are in sim/game.ts. This is what goes
// on around each snap: who calls what and when, the clock, and Mack taking over.

import { Editor, type EditorHost } from '../editor/editor.svelte.js';
import { inkKeyOf, paintEditor } from '../editor/ink.js';
import { paintPlay, type Pen } from '../field/ink.js';
import { Stadium, type Moment } from '../field/stadium.js';
import type { TeamSize } from '../parts.js';
import { idsOf, mirror, type Formation, type PlayModel, type Side } from '../plays/model.js';
import { linesOf } from '../plays/routes.js';
import {
	AWAY,
	HOME,
	isLastChance,
	START,
	newGame,
	newSeed,
	other,
	pickWeighted,
	recordSnap,
	type GameState,
	USUAL,
	type Pair,
	type Rules,
	type SnapSummary,
	type TapedSnap,
	type Team
} from '../sim/game.js';
import type { Met } from '../sim/coordinator.js';
import { logSnap, type Drive, type LoggedSnap } from '../sim/log.js';
import type { PlayerId, RawPlay } from '../sim/play.js';
import type { SnapResult } from '../sim/result.js';
import { ask } from '../worker/client.svelte.js';
import type { SnapQuestion } from '../worker/protocol.js';
import { canRun, cardOf, rawOf, type MatchTeam, type TeamCard, type UsablePlay } from './team.js';
import { downText, resultText } from './words.js';

/** Seconds to call a play, and again to make changes at the line. */
const CLOCK = 9;
/** How long the other coach thinks, Mack thinks, and a play that nobody changes waits. */
const THEY_THINK = 1.6;
const MACK_THINKS = 0.7;
const SETTLE = 1.2;
/** How long the result stays up, and a touchdown. */
const REST = 2;
const CELEBRATE = 3.4;
/** How long a play that's shown again stays up when it's over. */
const LINGER = 1;
/** How fast everything goes while Mack coaches. */
const MACK_RATE = 2;

/**
 * `theirs` is while the other team calls its play, `line` is for changes before the snap, and `dead` is while the result
 * is up.
 */
export type Phase = 'pick' | 'theirs' | 'line' | 'live' | 'dead' | 'final';

export interface MatchOptions {
	size: TeamSize;
	teams: Pair<MatchTeam>;
	/** The player's. */
	mine: Team;
	playClock: () => boolean;
	rules?: () => Rules;
	onfinish?: (match: Match) => void;
}

interface DefenseCall {
	/** The play as drawn, before it's turned around. */
	raw: RawPlay;
	flipped: boolean;
	/** For what its coordinator remembers. */
	called: Pick<Met, 'formation' | 'defense' | 'flipped'>;
}

export class Match {
	readonly stadium: Stadium;
	readonly size: TeamSize;
	readonly mine: Team;
	teams = $state.raw() as Pair<MatchTeam>;

	phase = $state<Phase>('pick');
	clock = $state(CLOCK);
	/** What's picked so far, as numbers into the menu. */
	form = $state<number | null>(null);
	play = $state<number | null>(null);
	/** The play that's pointed at. */
	hover = $state<number | null>(null);
	/** The player's defense runs the other way round. */
	flipped = $state(false);
	offensePlay = $state.raw<PlayModel | null>(null);
	defensePlay = $state.raw<PlayModel | null>(null);
	/** For changes at the line. */
	editor = $state.raw<Editor | null>(null);

	offense = $state<Team>(AWAY);
	drive = $state(1);
	down = $state(1);
	yardsToGo = $state(START);
	score = $state.raw<Pair<number>>([0, 0]);
	touchdowns = $state.raw<Pair<number[]>>([[], []]);
	log = $state.raw<Drive[]>([]);
	/** What the last snap came to, while it's up. */
	result = $state<string | null>(null);
	scorer = $state.raw<{ team: Team; man: number; points: number } | null>(null);
	/** Mack is playing the rest of the game, out of sight. */
	finishing = $state(false);
	/** The last play is being shown again. The game waits. */
	rewatching = $state(false);
	/** The simulator doesn't answer. */
	broken = $state(false);

	/** The drive that Mack coaches. */
	private lent = $state(0);
	/** The last snap, and where the game was when the player went back to it. */
	private last = $state.raw<(Moment & { result: SnapResult }) | null>(null);
	private now: Moment | null = null;
	/** Seconds in this phase. */
	private since = 0;
	/** Goes up whenever an answer that is still on its way has become useless. */
	private turn = 0;
	private asking = false;
	private failures = 0;
	private call: DefenseCall | null = null;
	private snapped: {
		result: SnapResult;
		taped: Pick<TapedSnap, 'play' | 'defense' | 'flipped' | 'seed'>;
	} | null = null;
	protected summary: SnapSummary | null = null;

	protected data: GameState;
	/** Every play that was run, as the tape counts them. */
	private raws: Pair<Record<Side, RawPlay[]>> = [
		{ O: [], D: [] },
		{ O: [], D: [] }
	];

	constructor(private options: MatchOptions) {
		const { size, teams, mine } = options;
		this.size = size;
		this.teams = teams;
		this.mine = mine;
		this.data = newGame(size, this.rules);
		this.stadium = new Stadium(size);
		this.stadium.ontick = (seconds) => this.tick(seconds);
		this.stadium.onink = (pen) => this.paint(pen);
	}

	/** Everybody to his place. */
	begin(): this {
		const { data, stadium } = this;
		this.touchdowns = data.touchdowns;
		stadium.offense = this.seat(data.offense);
		this.huddle();
		stadium.jump();
		return this;
	}

	// ---------- who's who

	/** The player's team is on the left. */
	seat = (team: Team): 0 | 1 => (team === this.mine ? 0 : 1);
	get theirs(): Team {
		return other(this.mine);
	}
	get attacking(): boolean {
		return this.offense === this.mine;
	}
	/** The side of the ball the player is on. */
	get side(): Side {
		return this.attacking ? 'O' : 'D';
	}
	get formations(): Formation[] {
		return this.teams[this.mine].book[this.side].filter((f) => f.plays.length);
	}
	get formation(): Formation | null {
		return this.form === null ? null : (this.formations[this.form] ?? null);
	}
	canRun = (play: Formation['plays'][0]) => canRun(this.side, play, this.teams[this.mine].mutants);

	get coached(): boolean {
		return this.lent === this.drive;
	}
	/** Whether the first snap has been taken. Until then the teams can still change. */
	get begun(): boolean {
		return this.log.length > 0 || this.phase === 'live';
	}
	get clockRuns(): boolean {
		return this.options.playClock();
	}
	private get rules(): Rules {
		return this.options.rules?.() ?? USUAL;
	}
	get title(): string {
		return this.rewatching ? 'Replay' : (this.result ?? downText(this));
	}

	// ---------- calling plays

	private to(phase: Phase): void {
		this.phase = phase;
		this.since = 0;
		this.clock = CLOCK;
	}

	protected huddle(): void {
		const { data, stadium } = this;
		this.turn++;
		this.asking = false;
		this.offense = data.offense;
		this.drive = data.drive;
		this.down = data.down;
		this.yardsToGo = data.yardsToGo;
		this.form = this.play = this.hover = null;
		this.flipped = false;
		this.offensePlay = this.defensePlay = null;
		this.result = this.editor = this.scorer = null;
		this.call = this.snapped = this.summary = null;
		stadium.line = -data.yardsToGo;
		stadium.set = false;
		this.arrange();
		this.to(this.attacking ? 'pick' : 'theirs');
	}

	private arrange(): void {
		this.stadium.arrange(this.offensePlay, this.defensePlay);
	}

	pickFormation(form: number): void {
		if (this.phase !== 'pick' || this.coached || this.finishing || !this.formations[form]) return;
		this.form = form;
		this.play = this.hover = null;
		if (this.attacking) {
			this.offensePlay = this.formations[form].plays[0].m;
			this.arrange();
		}
	}

	back(): void {
		if (this.phase !== 'pick' || this.coached || this.finishing) return;
		this.form = this.hover = null;
		if (this.attacking) this.offensePlay = null;
		this.arrange();
	}

	pickPlay(play: number): void {
		const picked = this.formation?.plays[play];
		if (this.phase !== 'pick' || this.coached || this.finishing) return;
		if (!picked || !this.canRun(picked)) return;
		this.play = play;
		this.take(this.flipped ? mirror(picked.m) : picked.m);
	}

	get canFlip(): boolean {
		return !this.attacking && !this.coached && !this.finishing && this.phase !== 'final';
	}
	/** Turns the player's defense around, before it's picked or at the line. */
	flip(): void {
		if (!this.canFlip || !['theirs', 'pick', 'line'].includes(this.phase)) return;
		this.flipped = !this.flipped;
		const { editor } = this;
		if (this.phase !== 'line' || !editor) return;
		this.defensePlay = mirror(this.defensePlay!);
		this.openEditor(mirror(editor.host.called!), editor.man);
		this.arrange();
	}

	/** The player's team runs this. */
	private take(play: PlayModel): void {
		this.hover = null;
		if (this.attacking) {
			this.offensePlay = play;
			this.to('theirs');
		} else {
			this.defensePlay = play;
			this.lineUp();
		}
		this.arrange();
	}

	private takeUsable({ formation, play }: UsablePlay, m = play.m): void {
		const form = this.formations.indexOf(formation);
		this.form = form < 0 ? null : form;
		this.play = form < 0 ? null : formation.plays.indexOf(play);
		this.take(m);
	}

	private anyOffense(team: Team): UsablePlay {
		const plays = this.teams[team].usable.O;
		return plays[pickWeighted(plays.map((p) => p.weight))];
	}

	private timeUp(): void {
		if (!this.attacking) return void this.mackDefends();
		const { formation } = this;
		const able = (formation?.plays ?? []).filter(this.canRun);
		if (!able.length) return this.takeUsable(this.anyOffense(this.mine));
		const pointed = this.hover === null ? null : formation!.plays[this.hover];
		const picked =
			pointed && able.includes(pointed) ? pointed : able[Math.floor(Math.random() * able.length)];
		this.pickPlay(formation!.plays.indexOf(picked));
	}

	/** Asks for something, and drops the answer if the game has moved on by then. */
	private async wait<T>(answer: Promise<T>): Promise<T | null> {
		const { turn } = this;
		this.asking = true;
		try {
			const value = await answer;
			this.failures = 0;
			return turn === this.turn ? value : null;
		} catch (e) {
			console.error(e);
			if (turn !== this.turn) return null;
			// one bad snap is played again. If that goes on, something is really wrong
			if (++this.failures > 2) this.broken = true;
			else this.huddle();
			return null;
		} finally {
			if (turn === this.turn) this.asking = false;
		}
	}

	/** What a team's coordinator calls. It only sees how the offense lines up. */
	private async callDefense(team: Team): Promise<{ usable: UsablePlay; call: DefenseCall } | null> {
		const { size, data, offensePlay } = this;
		const plays = this.teams[team].usable.D;
		const answer = await this.wait(
			ask('call', {
				size,
				offense: this.teams[this.offense].mutants,
				defense: this.teams[team].mutants,
				offensePlay: rawOf('O', offensePlay!, size),
				defenses: plays.map((p) => p.raw),
				yardsToGo: data.yardsToGo,
				met: data.met[team],
				count: 1
			}).answer
		);
		if (!answer) return null;
		const [{ index, flipped }] = answer.calls;
		const { formation, keys } = answer;
		return {
			usable: plays[index],
			call: {
				raw: plays[index].raw,
				flipped,
				called: { formation, defense: keys[index], flipped }
			}
		};
	}

	private async theyCall(): Promise<void> {
		if (!this.attacking) {
			this.offensePlay = this.anyOffense(this.offense).play.m;
			this.to('pick');
			return this.arrange();
		}
		const answer = await this.callDefense(this.theirs);
		if (!answer) return;
		this.call = answer.call;
		const { m } = answer.usable.play;
		this.defensePlay = answer.call.flipped ? mirror(m) : m;
		this.lineUp();
		this.arrange();
	}

	private async mackDefends(): Promise<void> {
		if (this.asking) return;
		const answer = await this.callDefense(this.mine);
		if (!answer || this.phase !== 'pick') return;
		this.call = answer.call;
		const { m } = answer.usable.play;
		this.takeUsable(answer.usable, answer.call.flipped ? mirror(m) : m);
	}

	private lineUp(): void {
		this.to('line');
		this.stadium.set = true;
		this.openEditor((this.attacking ? this.offensePlay : this.defensePlay)!);
	}

	/** For changes to what was called. */
	private openEditor(called: PlayModel, man: PlayerId | null = null): void {
		const match = this;
		const host: EditorHost = {
			called,
			team: 0,
			brains: this.teams[this.mine].mutants.map((m) => m.brains),
			get side() {
				return match.side;
			},
			get play() {
				return (match.attacking ? match.offensePlay : match.defensePlay) ?? called;
			},
			get other() {
				return (match.attacking ? match.defensePlay : match.offensePlay) ?? called;
			},
			get yardsToGo() {
				return match.yardsToGo;
			},
			save(play) {
				if (match.attacking) match.offensePlay = play;
				else match.defensePlay = play;
			}
		};
		const editor = new Editor(host);
		const first = man ?? idsOf(called).find((id) => editor.changesFor(id));
		if (first) editor.pick(first);
		this.editor = editor;
	}

	// ---------- the snap

	/** The number of a play on this game's tape. */
	private place(team: Team, side: Side, raw: RawPlay): number {
		const list = this.raws[team][side];
		const i = list.indexOf(raw);
		return i < 0 ? list.push(raw) - 1 : i;
	}

	async snap(): Promise<void> {
		if (this.phase !== 'line' || this.asking || this.finishing || this.rewatching) return;
		const { size, data, offense, call } = this;
		const defense = other(offense);
		const seed = newSeed();
		const mine = defense === this.mine;
		// Mack's defense may have been changed at the line, so it goes on tape the way it was run
		const defensePlay = mine || !call ? rawOf('D', this.defensePlay!, size) : call.raw;
		const flipped = !mine && !!call?.flipped;
		const question: SnapQuestion = {
			size,
			offense: this.teams[offense].mutants,
			defense: this.teams[defense].mutants,
			offensePlay: rawOf('O', this.offensePlay!, size),
			defensePlay,
			flipped,
			yardsToGo: data.yardsToGo,
			seed,
			returns: this.returns && !isLastChance({ ...data, rules: this.rules })
		};
		const result = await this.wait(ask('snap', question).answer);
		if (!result) return;
		this.snapped = {
			result,
			taped: {
				play: this.place(offense, 'O', question.offensePlay),
				defense: this.place(defense, 'D', defensePlay),
				flipped,
				seed
			}
		};
		this.editor = null;
		this.stadium.set = false;
		this.last = { ...this.stadium.moment, result };
		this.stadium.show(result);
		this.to('live');
	}

	/** Whether a turnover goes on with a return. */
	protected returns = true;

	private whistle(): void {
		const { data, offense } = this;
		const { result, taped } = this.snapped!;
		data.rules = this.rules;
		const before = { ...data };
		const summary = recordSnap(data, result, taped, this.call?.called ?? null);
		this.summary = summary;
		const name = this.attacking && this.play !== null ? this.formation?.plays[this.play].name : '';
		this.log = logSnap(this.log, before, result, summary, data.score, name);
		this.score = [...data.score];
		this.touchdowns = data.touchdowns.map((men) => [...men]) as Pair<number[]>;
		let team = offense;
		let end = summary;
		for (; end.then; end = end.then) team = other(team);
		if (end.points) this.scorer = { team, man: end.last!, points: end.points };
		this.result = this.tell(this.log.at(-1)!.snaps.at(-1)!, team);
		this.to('dead');
	}

	private tell(
		snap: Pick<LoggedSnap, 'outcome' | 'points' | 'yards' | 'down' | 'returned'>,
		team: Team
	): string {
		return resultText(snap, {
			offense: this.teams[team].name,
			defense: this.teams[other(team)].name,
			mine: team === this.mine
		});
	}

	protected next(): void {
		const { data, stadium } = this;
		stadium.stop();
		if (data.over) return this.end();
		if (this.seat(data.offense) !== stadium.offense) stadium.turnAround();
		this.huddle();
	}

	get canRewatch(): boolean {
		return !!this.last && this.phase !== 'live' && !this.finishing && !this.broken;
	}
	/** Shows the last play again, or goes back to the game. */
	rewatch(): void {
		const { stadium, last } = this;
		if (this.rewatching) return this.goOn();
		if (!this.canRewatch) return;
		this.now = stadium.moment;
		stadium.cutTo(last!);
		stadium.set = false;
		stadium.show(last!.result);
		this.rewatching = true;
	}
	private goOn(): void {
		const { stadium } = this;
		this.rewatching = false;
		if (this.phase === 'dead') return this.next();
		stadium.cutTo(this.now!);
		stadium.set = this.phase === 'line';
		this.arrange();
		stadium.jump();
	}

	private end(): void {
		const { score, teams, stadium } = this;
		this.turn++;
		this.offensePlay = this.defensePlay = null;
		this.form = this.play = this.hover = null;
		this.editor = this.scorer = null;
		this.result = `${teams[score[HOME] > score[AWAY] ? HOME : AWAY].name} wins`;
		stadium.set = false;
		this.arrange();
		this.to('final');
		this.options.onfinish?.(this);
	}

	private tick(seconds: number): number {
		if (this.finishing || this.broken) return 1;
		const { stadium } = this;
		if (this.rewatching) {
			stadium.inkKey = '';
			if (stadium.over && stadium.playback!.after > LINGER) this.goOn();
			return 1;
		}
		const rate = this.coached ? MACK_RATE : 1;
		this.since += seconds * rate;
		stadium.inkKey = this.inkKey;
		switch (this.phase) {
			case 'pick':
				if (this.coached) {
					if (this.since < MACK_THINKS) break;
					if (this.attacking) this.takeUsable(this.anyOffense(this.mine));
					else void this.mackDefends();
				} else if (this.runDown(seconds)) this.timeUp();
				break;
			case 'theirs':
				if (this.since > THEY_THINK && !this.asking) void this.theyCall();
				break;
			case 'line': {
				const up = !this.coached && this.runDown(seconds);
				const nothing = this.coached || !this.editor?.canChange;
				const settled = stadium.farthest < 0.2 && this.since > SETTLE;
				if (up || (nothing && settled)) void this.snap();
				break;
			}
			case 'live':
				if (stadium.over) this.whistle();
				else if (stadium.playback!.over) {
					// the ball has changed hands, and there's more to see
					const { outcome } = stadium.playback!.result;
					this.result = this.tell(
						{ outcome, points: 0, yards: 0, down: 1 },
						stadium.offense === this.seat(this.offense) ? this.offense : other(this.offense)
					);
				}
				break;
			case 'dead':
				if (stadium.playback!.after > (this.scorer && this.scorer.points > 0 ? CELEBRATE : REST))
					this.next();
		}
		return rate;
	}

	/** Whether there's no time left. */
	private runDown(seconds: number): boolean {
		if (!this.clockRuns) return false;
		this.clock = Math.max(0, this.clock - seconds);
		return !this.clock;
	}

	// ---------- Mack

	/** Hands him this drive, or takes it back. */
	lend(on: boolean): void {
		if (this.finishing || this.phase === 'final') return;
		this.lent = on ? this.data.drive : 0;
		if (!on || this.phase !== 'pick') return;
		this.back();
		this.since = 0;
	}

	/** He plays the rest of the game, and nobody watches. */
	async finish(): Promise<void> {
		if (this.rewatching) this.goOn();
		if (this.finishing || this.phase === 'final') return;
		if (this.phase === 'live') this.whistle();
		this.last = null;
		this.turn++;
		this.asking = false;
		this.finishing = true;
		const { size, data, stadium } = this;
		stadium.stop();
		try {
			if (!data.over) {
				const { teams } = this;
				const cards = teams.map(cardOf) as Pair<TeamCard>;
				const { game, log } = await ask(
					'game',
					{ size, cards, rules: this.rules, from: { game: { ...data, tape: [] }, log: this.log } },
					({ score }) => (this.score = score)
				).answer;
				const tape = game.tape.map((s) => ({
					...s,
					play: this.place(s.offense, 'O', cards[s.offense].offense[s.play].raw),
					defense: this.place(other(s.offense), 'D', cards[other(s.offense)].defense[s.defense])
				}));
				this.data = { ...game, tape: [...data.tape, ...tape] };
				this.log = log;
				this.score = game.score;
				this.touchdowns = game.touchdowns;
			}
		} catch (e) {
			console.error(e);
			this.broken = true;
			return;
		} finally {
			this.finishing = false;
		}
		this.end();
		stadium.jump();
	}

	/** The finished game, and the plays its tape points into. */
	get record(): { game: GameState; cards: Pair<Omit<TeamCard, 'offense'> & Raws> } {
		const cards = this.teams.map((team, i) => ({
			men: cardOf(team).men,
			offense: this.raws[i].O.map((raw) => ({ raw })),
			defense: this.raws[i].D
		})) as Pair<Omit<TeamCard, 'offense'> & Raws>;
		return { game: this.data, cards };
	}

	// ---------- on the grass

	/** The play whose routes are drawn: the one that's pointed at, or picked. */
	private get drawn(): PlayModel | null {
		if (!this.attacking || this.finishing) return null;
		if (this.phase === 'theirs') return this.offensePlay;
		if (this.phase !== 'pick' || this.hover === null) return null;
		return this.formation?.plays[this.hover]?.m ?? null;
	}

	private inkKey = $derived.by(() => {
		if (this.phase === 'line' && this.editor) return inkKeyOf(this.editor);
		return this.drawn ? `${this.phase} ${this.form} ${this.hover ?? this.play}` : '';
	});

	private paint(pen: Pen): void {
		if (this.rewatching) return;
		if (this.phase === 'line' && this.editor) paintEditor(pen, this.editor);
		else if (this.drawn) paintPlay(pen, linesOf(this.drawn));
	}
}

interface Raws {
	offense: { raw: RawPlay }[];
}

// ---------- Mack's practice drives

/** The player gets the ball until they score, and then has to stop Mack once. */
export class Lesson extends Match {
	protected returns = false;
	defending = $state(false);
	again = $state(false);

	constructor(
		size: TeamSize,
		team: MatchTeam,
		private ondone: () => void
	) {
		super({
			size,
			teams: [team, { ...team, name: 'Mack' }],
			mine: HOME,
			playClock: () => false
		});
		this.data.offense = HOME;
	}

	protected next(): void {
		const { summary, data } = this;
		if (summary!.driveOver) {
			const scored = summary!.points > 0;
			if (this.defending && !scored) return this.ondone();
			this.again = this.defending === scored;
			this.defending ||= scored;
			data.over = false;
			data.offense = this.defending ? AWAY : HOME;
			data.yardsToGo = START;
			data.down = 1;
		}
		super.next();
	}
}
