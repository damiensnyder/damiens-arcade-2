// The game as a whole: the saves, the career that is open, and the league games that are played in the background while
// the player looks around. The rules themselves are in career/, and never touch this.

import {
	createCareer,
	finishRound,
	gameNow,
	gamesNow,
	newSeason,
	startSeason,
	swapPart,
	type KeyedFixture,
	type NewCareer
} from './career/rules.js';
import { recordGame, teamCard } from './career/games.js';
import { seasonOf, standings } from './career/season.js';
import type { Career } from './career/types.js';
import { loadPlays } from './data/index.js';
import { importCareer } from './files/career.js';
import type { Part } from './parts.js';
import type { Pair } from './sim/game.js';
import { shelfFor, type Shelf } from './shelf.svelte.js';
import * as storage from './storage.js';
import type { CareerEntry, FieldView, Settings } from './storage.js';
import { ask } from './worker/client.svelte.js';
import type { FinishedGame, Progress } from './worker/protocol.js';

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

	/** The player's own game, played by Mack while they wait. */
	async simulateMine(): Promise<void> {
		const mine = this.career && gameNow(this.career);
		if (!mine || this.simulating) return;
		this.simulating = mine.key;
		this.live[mine.key] = { score: [0, 0], drive: 0 };
		try {
			await this.playInBackground(mine);
		} finally {
			this.simulating = null;
		}
		void this.work();
	}

	/** Files a game the player has just finished. */
	finishMine(fixture: KeyedFixture, game: FinishedGame, cards: Parameters<typeof recordGame>[3]) {
		this.update((c) => recordGame(c, fixture, game, cards));
		void this.work();
	}

	private async playInBackground(fixture: KeyedFixture, track = false): Promise<void> {
		const career = this.career!;
		const books = this.shelf!.books;
		const cards = [fixture.home, fixture.away].map((team) => teamCard(career, team, books)) as Pair<
			ReturnType<typeof teamCard>
		>;
		const job = ask('game', { size: career.size, cards }, (p) => (this.live[fixture.key] = p));
		if (track) this.stopGame = job.stop;
		const game = await job.answer;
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
	constructor() {
		super('This browser has no room left for another career. Delete one and try again.');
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
