// The game as a whole: the saves, the career that is open, and the league games that are played in the background while
// the player looks around. The rules themselves are in career/, and never touch this.

import {
	createCareer,
	finishRound,
	gameNow,
	gamesNow,
	newSeason,
	startSeason,
	type KeyedFixture,
	type NewCareer
} from './career/rules.js';
import { swapPart } from './career/finances.js';
import { recordGame, teamFor } from './career/games.js';
import { seasonOf, standings } from './career/season.js';
import type { Career } from './career/types.js';
import { Match } from './match/match.svelte.js';
import { cardOf, type MatchTeam, type TeamCard } from './match/team.js';
import { loadPlays } from './data/index.js';
import { importCareer } from './files/career.js';
import type { Part, TeamSize } from './parts.js';
import type { Side } from './plays/model.js';
import { AWAY, HOME, type Pair, type Rules } from './sim/game.js';
import { shelfFor, type Shelf } from './shelf.svelte.js';
import * as storage from './storage.js';
import type { CareerEntry, FieldView, Settings } from './storage.js';
import { ask } from './worker/client.svelte.js';
import type { Progress } from './worker/protocol.js';

class MutantManager {
	settings = $state<Settings>(storage.loadSettings());
	/** The saves, the last one opened first. */
	entries = $state.raw<CareerEntry[]>([]);
	/** The browser had no room for the last save. */
	full = $state(false);

	/** Replaced whenever it changes. */
	career = $state.raw<Career | null>(null);
	shelf = $state.raw<Shelf | null>(null);
	/** This week's games as they are being played, by key. */
	live = $state<Record<string, Progress>>({});
	/** The player's own game, while it's played without them. */
	simulating = $state<string | null>(null);

	/** The player's own game, from the first snap until it's over. It's gone when the page is closed. */
	session = $state.raw<{ key: string; match: Match } | null>(null);

	/** The simulator couldn't be loaded. */
	broken = $state(false);

	private stopGame: (() => void) | null = null;
	private busy = false;

	// ---------- settings

	setField(field: FieldView) {
		this.settings.field = field;
		storage.saveSettings($state.snapshot(this.settings));
	}

	setPlayClock(on: boolean) {
		this.settings.playClock = on;
		storage.saveSettings($state.snapshot(this.settings));
	}

	setMercyRule(on: boolean) {
		this.settings.mercyRule = on;
		storage.saveSettings($state.snapshot(this.settings));
	}

	private get rules(): Rules {
		return { mercyRule: this.settings.mercyRule };
	}

	// ---------- saves

	async refresh(): Promise<void> {
		this.entries = await storage.listCareers();
	}

	/** The open career, from memory if it's the same one. */
	async open(id: string): Promise<Career | null> {
		if (this.career?.id === id) return this.career;
		const career = await storage.loadCareer(id);
		if (!career) return null;
		await loadPlays(career.size);
		this.close();
		this.shelf = await shelfFor(career.size);
		this.career = { ...career, openedAt: Date.now() };
		this.save();
		void this.work();
		return this.career;
	}

	close(): void {
		this.stopGame?.();
		this.stopGame = null;
		this.busy = false;
		this.simulating = null;
		this.session = null;
		this.live = {};
		this.career = null;
		this.shelf = null;
	}

	async create(options: Omit<NewCareer, 'isNew'>): Promise<Career> {
		await loadPlays(options.size);
		await this.refresh();
		const career = createCareer({ ...options, isNew: !this.entries.length });
		await storage.saveCareer(career, entryOf(career));
		return career;
	}

	/** Where to go on with a career. */
	pathFor({ id, isNew, phase }: Career): string {
		const base = `/mutant-manager/career/${id}`;
		return base + (isNew ? '/intro' : phase === 'over' ? '/end' : phase === 'new' ? '/next' : '');
	}

	async delete(id: string): Promise<void> {
		if (this.career?.id === id) this.close();
		await storage.deleteCareer(id);
		this.full = false;
		await this.refresh();
	}

	/** Brings a career in from a file, along with any playbooks it uses that aren't here yet. */
	async import(text: string): Promise<void> {
		const names = this.entries.flatMap((e) => e.name ?? []);
		const { career, books } = await importCareer(
			text,
			names,
			async (size) => (await shelfFor(size)).books
		);
		const shelf = await shelfFor(career.size);
		const before = shelf.books;
		try {
			if (books.length) {
				shelf.books = [...before, ...books];
				await shelf.save();
			}
			await storage.saveCareer(career, entryOf(career));
		} catch (e) {
			console.error(e);
			if (books.length) {
				shelf.books = before;
				await shelf.save().catch(() => {});
			}
			throw new NoRoomError();
		}
		await this.refresh();
	}

	/** Writes the open career down. Changes made while that is under way go along with the next write. */
	private saving: Promise<void> | null = null;
	private unsaved = false;
	save(): void {
		this.unsaved = true;
		this.saving ??= (async () => {
			while (this.unsaved && this.career) {
				this.unsaved = false;
				try {
					await storage.saveCareer(this.career, entryOf(this.career));
					this.full = false;
				} catch (e) {
					console.error(e);
					this.full = true;
				}
			}
			this.saving = null;
		})();
	}

	/** Changes the open career, and writes it down. */
	update(change: (career: Career) => Career): void {
		if (!this.career) return;
		this.career = change(this.career);
		this.save();
	}

	/** Every career with this many players a side, the last one opened first. */
	async careersOf(size: TeamSize): Promise<Career[]> {
		await this.refresh();
		const list = await Promise.all(
			this.entries
				.filter((e) => e.size === size)
				.map(({ id }) => (id === this.career?.id ? this.career : storage.loadCareer(id)))
		);
		return list.filter((c) => !!c);
	}

	/** Changes a career whether or not it's the open one. */
	change(career: Career, change: (career: Career) => Career): Career {
		if (career.id === this.career?.id) {
			this.update(change);
			return this.career;
		}
		const changed = change(career);
		storage.saveCareer(changed, entryOf(changed)).then(
			() => (this.full = false),
			(e) => {
				console.error(e);
				this.full = true;
			}
		);
		return changed;
	}

	// ---------- a career going on

	rename(name: string) {
		this.update((c) => ({ ...c, name: name.trim() || null }));
	}

	renameMutant(man: number, name: string) {
		if (!name.trim()) return;
		this.update((c) => ({
			...c,
			mutants: c.mutants.map((m, i) => (i === man ? { ...m, name: name.trim() } : m))
		}));
	}

	swapPart(man: number, part: Part, level: number) {
		this.update((c) => swapPart(c, man, part, level));
	}

	skipIntro() {
		this.update((c) => ({ ...c, isNew: false }));
	}

	newSeason(accepts: boolean) {
		this.update((c) => newSeason(c, accepts));
	}

	startSeason() {
		this.update(startSeason);
		void this.work();
	}

	skipWeekOff() {
		this.update((c) => ({ ...c, byeSeen: c.week }));
		void this.work();
	}

	/** Picks the playbook for one side of the ball, or the team's own. */
	useBook(side: Side, id: string | null) {
		if (this.session?.match.begun) return;
		this.session = null;
		this.update((c) => ({ ...c, inUse: { ...c.inUse, [side]: id } }));
	}

	/** The player's own game, played by Mack while they wait. */
	async simulateMine(): Promise<void> {
		const mine = this.career && gameNow(this.career);
		if (!mine || this.simulating) return;
		this.session = null;
		this.simulating = mine.key;
		this.live[mine.key] = { score: [0, 0], drive: 0 };
		try {
			await this.playInBackground(mine);
		} finally {
			this.simulating = null;
		}
		void this.work();
	}

	/** The player's game this week, begun if it hasn't been yet. */
	play(): Match | null {
		const { career, shelf } = this;
		const fixture = career && gameNow(career);
		if (!fixture || career.games[fixture.key]) return null;
		if (this.session?.key === fixture.key) return this.session.match;
		const match = new Match({
			size: career.size,
			teams: [fixture.home, fixture.away].map((team) =>
				teamFor(career, team, shelf!.books)
			) as Pair<MatchTeam>,
			mine: fixture.home === career.city ? HOME : AWAY,
			playClock: () => this.settings.playClock,
			rules: () => this.rules,
			onfinish: ({ record }) => {
				this.session = null;
				if (this.career?.id !== career.id) return;
				this.update((c) => recordGame(c, fixture, record.game, record.cards));
				void this.work();
			}
		});
		this.session = { key: fixture.key, match };
		return match.begin();
	}

	/** Mack plays the rest of a game that the player has left. */
	async finishSession(): Promise<void> {
		const { session } = this;
		if (!session) return;
		this.simulating = session.key;
		try {
			await session.match.finish();
		} finally {
			this.simulating = null;
		}
	}

	/** Where to look at a game that has just been finished. */
	afterGame(key: string): string {
		const { id, phase } = this.career!;
		const base = `/mutant-manager/career/${id}`;
		return phase === 'over' ? `${base}/end` : `${base}/schedule?game=${key}`;
	}

	private async playInBackground(fixture: KeyedFixture, track = false): Promise<void> {
		const career = this.career!;
		const books = this.shelf!.books;
		const cards = [fixture.home, fixture.away].map((team) =>
			cardOf(teamFor(career, team, books))
		) as Pair<TeamCard>;
		const job = ask(
			'game',
			{ size: career.size, cards, rules: this.rules },
			(p) => (this.live[fixture.key] = p)
		);
		if (track) this.stopGame = job.stop;
		const { game } = await job.answer;
		if (this.career?.id !== career.id) return;
		this.update((c) => recordGame(c, fixture, game, cards));
	}

	/**
	 * Plays the rest of the week while the player looks around. Once their own game is in too, the week moves on by itself.
	 */
	private async work(): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		const id = this.career?.id;
		try {
			for (;;) {
				const c = this.career;
				if (!c || c.id !== id || !['season', 'playoffs', 'cup'].includes(c.phase)) return;
				const mine = gameNow(c);
				const next = gamesNow(c).find((g) => !c.games[g.key] && g.key !== mine?.key);
				if (next) {
					await this.playInBackground(next, true);
					continue;
				}
				const free = mine ? c.games[mine.key] : c.phase !== 'season' || c.byeSeen === c.week;
				if (!free) return;
				this.live = {};
				this.update(finishRound);
			}
		} catch (e) {
			console.error(e);
			this.broken = true;
		} finally {
			if (this.career?.id === id) {
				this.busy = false;
				this.stopGame = null;
			}
		}
	}
}

export class NoRoomError extends Error {
	constructor(what = 'career') {
		super(`This browser has no room left for another ${what}. Delete one and try again.`);
	}
}

export function entryOf(career: Career): CareerEntry {
	const { id, name, openedAt, city, league, size, year, phase, week, playoffs } = career;
	let record: CareerEntry['record'] = null;
	if (phase !== 'new') {
		const table = standings(seasonOf(career), phase === 'season' ? week : undefined);
		const i = table.findIndex((s) => s.team === city);
		record = { wins: table[i].wins, losses: table[i].losses, place: i + 1 };
	}
	const playoffRound = playoffs?.length ?? 0;
	return { id, name, openedAt, city, league, size, year, phase, week, playoffRound, record };
}

export const game = new MutantManager();
