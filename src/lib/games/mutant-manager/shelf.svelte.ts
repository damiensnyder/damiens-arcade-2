// The player's own playbooks and practice teams, for one number of players a side.

import { loadPlays } from './data/index.js';
import type { TeamSize } from './parts.js';
import { fromSaved, standardPlaybooks, toSaved, type Playbook } from './plays/playbooks.js';
import type { Side } from './plays/model.js';
import { loadPractice, savePractice, type PracticeTeam } from './storage.js';

export class Shelf {
	books = $state.raw<Playbook[]>([]);
	teams = $state.raw<PracticeTeam[]>([]);
	/** The matchup practice opens with from the main menu. */
	team = $state<Record<Side, string>>({ O: 'q1', D: 'q1' });
	book = $state<Record<Side, string>>({ O: '', D: '' });
	yardsToGo = $state(20);
	/** The browser had no room for the last change. */
	full = $state(false);

	private constructor(readonly size: TeamSize) {}

	static async open(size: TeamSize): Promise<Shelf> {
		await loadPlays(size);
		const shelf = new Shelf(size);
		const usual = size === 9 ? 'sq' : 'm' + size;
		shelf.book = { O: usual, D: usual };
		const saved = await loadPractice(size);
		if (!saved) {
			shelf.books = standardPlaybooks(size);
			return shelf;
		}
		shelf.books = saved.books.flatMap((b) => fromSaved(b, size) ?? []);
		shelf.teams = saved.teams;
		shelf.team = saved.team;
		shelf.book = saved.book;
		shelf.yardsToGo = saved.yardsToGo;
		return shelf;
	}

	async save(): Promise<void> {
		const { size, books, teams, team, book, yardsToGo } = this;
		try {
			await savePractice({
				size,
				books: books.map(toSaved),
				teams,
				team: $state.snapshot(team),
				book: $state.snapshot(book),
				yardsToGo
			});
			this.full = false;
		} catch (e) {
			console.error(e);
			this.full = true;
			throw e;
		}
	}

	private saving = false;
	private unsaved = false;
	/** Writes it down without waiting. Changes made while that is under way go along with the next write. */
	saveSoon(): void {
		this.unsaved = true;
		if (this.saving) return;
		this.saving = true;
		void (async () => {
			while (this.unsaved) {
				this.unsaved = false;
				await this.save().catch(() => {});
			}
			this.saving = false;
		})();
	}

	/** Changes one playbook. It isn't one of the game's own any more then. */
	change(id: string, change: Partial<Playbook>): void {
		this.books = this.books.map((b) =>
			b.id === id
				? { ...b, ...change, ...('O' in change || 'D' in change ? { standard: undefined } : {}) }
				: b
		);
	}
}

const shelves = new Map<TeamSize, Promise<Shelf>>();

export function shelfFor(size: TeamSize): Promise<Shelf> {
	let shelf = shelves.get(size);
	if (!shelf) {
		shelves.set(size, (shelf = Shelf.open(size)));
		shelf.catch(() => shelves.delete(size));
	}
	return shelf;
}
