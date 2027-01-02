// Practice: any of your teams and playbooks against a practice squad or a team you made, one snap at a time, and the
// place where plays are drawn. In a career one side is always your team.

import { ownBook, careerTier } from '../career/season.js';
import { calendarYear, type Career, type Matchup } from '../career/types.js';
import { playsFor, sideName } from '../data/index.js';
import { Editor, moveMan, type EditorHost } from '../editor/editor.svelte.js';
import { inkKeyOf, paintEditor } from '../editor/ink.js';
import type { FieldLook, FieldPoint } from '../field/scene.js';
import { Stadium } from '../field/stadium.js';
import { exportPlaybook, importPlaybook } from '../files/playbook.js';
import { canRun, rawOf } from '../match/team.js';
import type { Mutant, TeamSize } from '../parts.js';
import { emptied, filledIn, numberOf, ordinaryLineup, same } from '../plays/edit.js';
import {
	brainsFor,
	canSnap,
	idsOf,
	mirror,
	type Formation,
	type NamedPlay,
	type PlayModel,
	type Side,
	type Spot,
	type Step
} from '../plays/model.js';
import { contentsOf, freeName, type Playbook } from '../plays/playbooks.js';
import type { Met } from '../sim/coordinator.js';
import { gainOf, newSeed, pickWeighted } from '../sim/game.js';
import type { PlayerId } from '../sim/play.js';
import type { SnapResult } from '../sim/result.js';
import type { Shelf } from '../shelf.svelte.js';
import { NoRoomError, game } from '../state.svelte.js';
import type { PracticeTeam } from '../storage.js';
import { LEAGUES, type Tier } from '../teams/leagues.js';
import { practiceSquad } from '../teams/squads.js';
import { kitsFor } from '../ui/colors.js';
import { download } from '../ui/download.js';
import { ask } from '../worker/client.svelte.js';
import type { SnapQuestion, Tested } from '../worker/protocol.js';

export const MOST = 9;
/** Snaps are shown this much faster than life. */
const PACE = 1.1;
/** How long the end of a snap stays up. */
const REST = 3;
const MEMORY = 60;
const TESTS = 100;

/** Who picks a side's play: the player, Mack, or chance, from everything or from one formation. */
export type How = 'pick' | 'mack' | 'any' | 'formation';
export type View =
	'setup' | 'team' | 'import' | 'book' | 'formation' | 'play' | 'scripts' | 'line' | 'test';

/** While these are open nobody lines up for another call. */
const OFF_FIELD: View[] = ['setup', 'team', 'import', 'line', 'test', 'scripts'];

export interface TeamChoice {
	id: string;
	name: string;
	label: string;
	mutants: Mutant[];
	career?: Career;
	squad?: Tier;
}
export interface BookChoice extends Playbook {
	career?: Career;
}
interface Place {
	formation: number;
	play: number;
}
interface Called extends Place {
	flipped?: boolean;
	/** For what Mack remembers. */
	met?: Pick<Met, 'formation' | 'defense' | 'flipped'>;
}
interface Moment {
	books: Playbook[];
	careers: Career[];
	book: Record<Side, string>;
	side: Side;
	at: Record<Side, Place>;
}

const HOW_KEY = 'mutant-manager-practice';
const loadHow = (): Record<Side, How> => {
	try {
		return { O: 'any', D: 'mack', ...JSON.parse(localStorage.getItem(HOW_KEY) ?? '{}') };
	} catch {
		return { O: 'any', D: 'mack' };
	}
};
const other = (side: Side): Side => (side === 'O' ? 'D' : 'O');
const own = ({ id }: Career) => 'k:' + id;
const usual = (side: Side): How => (side === 'O' ? 'any' : 'mack');

export class Practice {
	readonly size: TeamSize;
	readonly stadium: Stadium;
	readonly editor: Editor;
	/** Those with this many players. In a career it's the only one. */
	private careers = $state.raw<Career[]>([]);

	view = $state<View>('setup');
	side = $state<Side>('O');
	team = $state<Record<Side, string>>({ O: 'q1', D: 'q1' });
	book = $state<Record<Side, string>>({ O: '', D: '' });
	how = $state(loadHow());
	at = $state<Record<Side, Place>>({
		O: { formation: 0, play: 0 },
		D: { formation: 0, play: 0 }
	});
	private called = $state.raw<Record<Side, Called | null>>({ O: null, D: null });
	/** The defense that's picked runs the other way round. */
	private turned = $state(false);
	yardsToGo = $state(20);

	result = $state.raw<SnapResult | null>(null);
	playing = $state(false);
	/** Seconds into the snap that's shown. */
	time = $state(0);
	busy = $state(false);
	message = $state('');
	/** The play as it's being changed at the line, and as it was called. */
	private line = $state.raw<{ called: PlayModel; now: PlayModel } | null>(null);
	/** Which side the import is for, or whose team is being changed. */
	for = $state<Side>('O');

	test = $state.raw<{ against: 'mack' | 'picked'; results: Tested[]; failed: boolean } | null>(
		null
	);
	private stopTest: (() => void) | null = null;

	private past = $state.raw<Moment[]>([]);
	private future = $state.raw<Moment[]>([]);

	private rolled: Record<Side, boolean> = { O: false, D: false };
	/** What Mack last called against, and whether he's thinking. */
	private seen = '';
	private thinking = false;
	private turn = 0;
	private wants: 'snap' | 'adjust' | null = null;
	private met: Met[] = [];
	private metKey = '';
	private rested = 0;

	constructor(
		readonly shelf: Shelf,
		careers: Career[],
		/** Practice inside a career. */
		readonly career: Career | null = null
	) {
		this.size = shelf.size;
		this.careers = careers;
		this.yardsToGo = shelf.yardsToGo;
		if (career) {
			this.side = career.matchup?.side ?? 'O';
			this.matchUp(this.side);
			for (const side of ['O', 'D'] as const)
				if (this.how[side] === 'pick' || this.how[side] === 'formation')
					this.how[side] = usual(side);
			this.view = 'book';
		} else {
			this.team = { ...shelf.team };
			this.book = { ...shelf.book };
		}
		this.stadium = new Stadium(this.size);
		this.stadium.quick = true;
		this.stadium.ontick = (seconds) => this.tick(seconds);
		this.stadium.onink = (pen) => this.drawing && paintEditor(pen, this.editor);
		this.editor = new Editor(this.host());
		this.lineUp();
		this.arrange();
		this.stadium.jump();
	}

	// ---------- teams and playbooks

	private squads = $derived.by((): TeamChoice[] =>
		([2, 1, 0] as const).map((tier) => {
			const name = `Practice Squad (Tier ${['III', 'II', 'I'][tier]})`;
			return {
				id: 'q' + tier,
				name,
				label: name,
				mutants: practiceSquad(this.size, tier),
				squad: tier
			};
		})
	);

	private mine = $derived.by((): TeamChoice[] => {
		const title = (c: Career) => `${c.city}, ${LEAGUES[c.league].name} ${calendarYear(c.year)}`;
		return this.careers.map((c) => {
			const same = this.careers.filter((d) => d.city === c.city);
			const twins = same.filter((d) => title(d) === title(c));
			let label = c.name ?? (same.length < 2 ? c.city : title(c));
			if (!c.name && twins.length > 1) label += `, save ${twins.indexOf(c) + 1}`;
			return { id: own(c), name: c.city, label, mutants: c.mutants, career: c };
		});
	});

	teamGroups = $derived.by((): [string, TeamChoice[]][] => {
		const made = this.shelf.teams.map((t) => ({ ...t, label: t.name }));
		const groups: [string, TeamChoice[]][] = [
			[this.career ? 'Your team' : 'Your careers', this.mine],
			['Practice squads', this.squads],
			['Your practice teams', this.career ? [] : made]
		];
		return groups.filter(([, list]) => list.length);
	});

	private careerBooks = $derived(
		this.careers.map((career): BookChoice => {
			const { O, D } = career.book ?? ownBook(career, career.city);
			return { id: own(career), name: career.city, O, D, career };
		})
	);

	bookGroups = $derived.by((): [string, { id: string; name: string }[]][] => {
		// careers whose playbooks are the same show it once
		const seen = new Set<string>();
		const used = Object.values(this.book);
		const named = this.careerBooks
			.map((book, i) => ({ book, name: this.mine[i].label }))
			.sort((a, b) => +used.includes(b.book.id) - +used.includes(a.book.id))
			.filter(({ book }) => {
				const contents = contentsOf(book, this.size);
				if (seen.has(contents) && !used.includes(book.id)) return false;
				seen.add(contents);
				return true;
			})
			.map(({ book, name }) => ({ id: book.id, name }));
		const groups: [string, { id: string; name: string }[]][] = [
			[this.career ? 'Your team' : 'Your careers', named],
			['Your playbooks', this.shelf.books]
		];
		return groups.filter(([, list]) => list.length);
	});

	private teamsNow = $derived.by((): Record<Side, TeamChoice> => {
		const all = this.teamGroups.flatMap(([, list]) => list);
		const find = (id: string) =>
			all.find((t) => t.id === id) ?? this.squads.find((t) => t.squad === 1)!;
		return { O: find(this.team.O), D: find(this.team.D) };
	});
	teamOf = (side: Side) => this.teamsNow[side];

	private booksNow = $derived.by((): Record<Side, BookChoice> => {
		const find = (id: string) =>
			this.careerBooks.find((b) => b.id === id) ??
			this.shelf.books.find((b) => b.id === id) ??
			(this.career ? this.careerBooks[0] : this.shelf.books[0]);
		return { O: find(this.book.O), D: find(this.book.D) };
	});
	bookOf = (side: Side) => this.booksNow[side];
	formationsOf = (side: Side): Formation[] => this.booksNow[side][side];

	private inUse(career: Career, side: Side): string {
		const id = career.inUse[side];
		return id && this.shelf.books.some((b) => b.id === id) ? id : own(career);
	}

	/**
	 * In a career: the player's team on this side of the ball, and a practice squad on the other. The squad runs the
	 * team's own playbook too, until another one is picked for it.
	 */
	private matchUp(side: Side, squad?: string): void {
		const career = this.careers[0];
		const tier = careerTier(career);
		const last: Matchup | null = career.matchup?.tier === tier ? career.matchup : null;
		const is = (id?: string) => this.squads.some((s) => s.id === id);
		const picked = is(squad) ? squad! : is(last?.squad) ? last!.squad : 'q' + tier;
		const known = last?.squad === picked && this.shelf.books.some((b) => b.id === last.squadBook);
		const theirs = known ? last.squadBook! : own(career);
		const [team, book] = [
			{ [side]: own(career), [other(side)]: picked },
			{ [side]: this.inUse(career, side), [other(side)]: theirs }
		];
		this.team = team as Record<Side, string>;
		this.book = book as Record<Side, string>;
	}

	/** Remembers what is picked. In a career, that's also what the team takes into its games. */
	private keep(): void {
		if (!this.career) {
			Object.assign(this.shelf, { team: { ...this.team }, book: { ...this.book } });
			this.shelf.yardsToGo = this.yardsToGo;
			this.shelf.saveSoon();
			return;
		}
		const id = own(this.career);
		const side: Side = this.team.O === id ? 'O' : 'D';
		const theirs = other(side);
		this.changeCareer(this.careers[0], (c) => ({
			...c,
			inUse: { ...c.inUse, [side]: this.book[side] === id ? null : this.bookOf(side).id },
			matchup: {
				side,
				squad: this.teamOf(theirs).id,
				squadBook: this.book[theirs] === id ? null : this.bookOf(theirs).id,
				tier: careerTier(c)
			}
		}));
	}

	private changeCareer(career: Career, change: (c: Career) => Career): void {
		const changed = game.change(career, change);
		this.careers = this.careers.map((c) => (c.id === career.id ? changed : c));
	}

	private picked(...sides: Side[]): void {
		for (const side of sides) {
			this.at[side] = { formation: 0, play: 0 };
			if (this.how[side] === 'pick') this.setHow(side, usual(side));
		}
		this.past = this.future = [];
		this.refresh();
		this.keep();
	}

	pickTeam(side: Side, id: string): void {
		if (this.career) {
			const isMine = id === own(this.career);
			this.matchUp(isMine ? side : other(side), isMine ? undefined : id);
			return this.picked('O', 'D');
		}
		this.team[side] = id;
		const { career } = this.teamOf(side);
		if (career) {
			this.book[side] = this.inUse(career, side);
			this.picked(side);
		} else this.keep();
	}

	pickBook(side: Side, id: string): void {
		this.book[side] = id;
		this.picked(side);
	}

	swapSides(): void {
		if (!this.career || this.busy) return;
		const side: Side = this.team.O === own(this.career) ? 'D' : 'O';
		this.stop();
		this.editor.pick(null);
		this.matchUp(side);
		this.picked('O', 'D');
		if (['setup', 'import'].includes(this.view)) return;
		this.side = side;
		this.view = 'book';
	}

	/** Puts a playbook on the shelf and takes it for this side. */
	private addBook(side: Side, book: Omit<Playbook, 'id'>): void {
		const id = 'b' + Date.now().toString(36);
		const name = freeName(
			book.name,
			this.shelf.books.map((b) => b.name)
		);
		this.shelf.books = [...this.shelf.books, { ...book, id, name }];
		this.book[side] = id;
	}

	newBook(side: Side): void {
		this.addBook(side, { name: 'New playbook', O: [], D: [] });
		this.shelf.saveSoon();
		this.picked(side);
	}

	exportBook(side: Side): void {
		const book = this.bookOf(side);
		const { size } = this;
		const title = book.name.replace(/ playbook$/i, '');
		download(`${title} playbook ${size}v${size}`, exportPlaybook(book, size));
	}

	/** Throws what's wrong with it. The playbooks that are here already are never replaced. */
	async importBook(text: string): Promise<void> {
		const { shelf } = this;
		const before = shelf.books;
		const picked = this.book[this.for];
		this.addBook(this.for, importPlaybook(text, this.size));
		try {
			await shelf.save();
		} catch {
			shelf.books = before;
			this.book[this.for] = picked;
			throw new NoRoomError('playbook');
		}
		this.picked(this.for);
		this.go('setup');
	}

	duplicateBook(): void {
		this.remember();
		const { name, O, D } = this.bookOf(this.side);
		this.addBook(this.side, { name: name.slice(0, 19) + ' copy', O, D });
		this.shelf.saveSoon();
		this.keep();
	}

	deleteBook(): void {
		const { id, career } = this.bookOf(this.side);
		if (career || this.shelf.books.length < 2) return;
		this.remember();
		this.shelf.books = this.shelf.books.filter((b) => b.id !== id);
		for (const side of ['O', 'D'] as const)
			if (this.book[side] === id) {
				this.book[side] = this.career ? own(this.career) : this.shelf.books[0].id;
				this.at[side] = { formation: 0, play: 0 };
			}
		this.shelf.saveSoon();
		this.refresh();
		this.keep();
	}

	// ---------- teams the player makes

	get edited(): PracticeTeam | null {
		return this.shelf.teams.find((t) => t.id === this.team[this.for]) ?? null;
	}

	newTeam(side: Side): void {
		const { teams } = this.shelf;
		const name = freeName(
			'New team',
			teams.map((t) => t.name)
		);
		const id = 't' + Date.now().toString(36);
		this.shelf.teams = [
			...teams,
			{ id, name, mutants: structuredClone(this.teamOf(side).mutants) }
		];
		this.team[side] = id;
		this.keep();
		this.editTeam(side);
	}

	editTeam(side: Side): void {
		this.for = side;
		this.go('team');
	}

	changeTeam(change: Partial<PracticeTeam>): void {
		const { edited, shelf } = this;
		shelf.teams = shelf.teams.map((t) => (t === edited ? { ...t, ...change } : t));
		shelf.saveSoon();
	}

	changeMutant(man: number, change: Partial<Mutant>): void {
		const { mutants } = this.edited!;
		this.changeTeam({ mutants: mutants.map((m, i) => (i === man ? { ...m, ...change } : m)) });
	}

	deleteTeam(): void {
		const { id } = this.edited!;
		this.shelf.teams = this.shelf.teams.filter((t) => t.id !== id);
		for (const side of ['O', 'D'] as const) if (this.team[side] === id) this.team[side] = 'q1';
		this.keep();
		this.go('setup');
	}

	// ---------- changing a playbook

	private get moment(): Moment {
		const { careers, side } = this;
		return {
			books: this.shelf.books,
			careers,
			book: { ...this.book },
			side,
			at: { O: { ...this.at.O }, D: { ...this.at.D } }
		};
	}
	remember = (): void => {
		if (this.view === 'line') return;
		this.past = [...this.past.slice(-49), this.moment];
		this.future = [];
	};
	get canUndo(): boolean {
		return this.past.length > 0;
	}
	get canRedo(): boolean {
		return this.future.length > 0;
	}

	undo(): void {
		const to = this.past.at(-1);
		if (!to) return;
		this.future = [...this.future, this.moment];
		this.past = this.past.slice(0, -1);
		this.restore(to);
	}
	redo(): void {
		const to = this.future.at(-1);
		if (!to) return;
		this.past = [...this.past, this.moment];
		this.future = this.future.slice(0, -1);
		this.restore(to);
	}
	private restore({ books, careers, book, side, at }: Moment): void {
		this.stop();
		this.shelf.books = books;
		this.shelf.saveSoon();
		// only the playbook of a career is ever changed here
		for (const career of this.careers) {
			const then = careers.find((c) => c.id === career.id)!;
			if (then.book !== career.book) this.changeCareer(career, (c) => ({ ...c, book: then.book }));
		}
		Object.assign(this, { book: { ...book }, side, at: { O: { ...at.O }, D: { ...at.D } } });
		this.editor.path = null;
		if (!['play', 'formation', 'book'].includes(this.view)) this.view = 'play';
		if (this.view === 'play' && !this.play) this.view = this.formation ? 'formation' : 'book';
		this.keep();
		this.refresh('O');
	}

	private changeFormations(change: (list: Formation[]) => Formation[], side = this.side): void {
		const book = this.bookOf(side);
		const formations = change(book[side]);
		if (book.career) {
			const { O, D } = book;
			const changed = { O, D, [side]: formations };
			this.changeCareer(book.career, (c) => ({ ...c, book: changed }));
		} else {
			this.shelf.change(book.id, { [side]: formations });
			this.shelf.saveSoon();
		}
	}
	private changeFormation(change: (f: Formation) => Formation): void {
		const { formation } = this.at[this.side];
		this.changeFormations((list) => list.map((f, i) => (i === formation ? change(f) : f)));
	}
	private changePlay(change: (p: NamedPlay) => NamedPlay): void {
		const { play } = this.at[this.side];
		this.changeFormation((f) => ({
			...f,
			plays: f.plays.map((p, i) => (i === play ? change(p) : p))
		}));
	}

	/** What the name at the top belongs to, and whether it can be changed. */
	get titled(): { name: string; rename: ((name: string) => void) | null } {
		if (this.view === 'book') {
			const { id, name, career } = this.bookOf(this.side);
			return { name, rename: career ? null : (to) => this.shelf.change(id, { name: to }) };
		}
		if (this.view === 'formation')
			return {
				name: this.formation?.name ?? '',
				rename: (name) => this.changeFormation((f) => ({ ...f, name }))
			};
		return {
			name: this.play?.name ?? '',
			rename: (name) => this.changePlay((p) => ({ ...p, name }))
		};
	}
	rename(name: string): void {
		this.titled.rename?.(name);
		this.shelf.saveSoon();
	}

	newFormation(): void {
		const { side } = this;
		const list = this.formationsOf(side);
		if (list.length >= MOST) return;
		this.remember();
		const m = ordinaryLineup(side, this.teamOf(side).mutants);
		this.changeFormations((l) => [
			...l,
			{ name: 'New formation', plays: [{ name: 'New play', m, fresh: newSeed() }] }
		]);
		this.at[side] = { formation: list.length, play: 0 };
		this.opened();
	}

	newPlay(): void {
		const { side, formation } = this;
		if (!formation || formation.plays.length >= MOST) return;
		this.remember();
		// everybody lines up as in the formation's first play
		const first = formation.plays[0];
		const m = first ? emptied(first.m) : ordinaryLineup(side, this.teamOf(side).mutants);
		const count = formation.plays.length;
		this.changeFormation((f) => ({
			...f,
			plays: [...f.plays, { name: 'New play', m, fresh: newSeed() }]
		}));
		this.at[side].play = count;
		this.opened();
	}

	private opened(): void {
		this.setHow(this.side, 'pick');
		this.editor.pick(null);
		if (this.side === 'O') this.refresh('D');
		this.go('play');
	}

	get canDuplicate(): boolean {
		const { formation } = this;
		return (
			!!formation && (formation.plays.length < MOST || this.formationsOf(this.side).length < MOST)
		);
	}
	duplicatePlay(): void {
		const { side, play, formation } = this;
		if (!play || !formation || !this.canDuplicate) return;
		this.remember();
		const copy: NamedPlay = { ...play, name: play.name + ' 2' };
		if (copy.fresh) copy.fresh = newSeed();
		const at = this.at[side];
		if (formation.plays.length < MOST) {
			this.changeFormation((f) => ({ ...f, plays: f.plays.toSpliced(at.play + 1, 0, copy) }));
			at.play++;
			return;
		}
		// the formation is full, so it goes on in another one
		const names = this.formationsOf(side).map((f) => f.name);
		const name = freeName(formation.name.slice(0, 21), names);
		this.changeFormations((l) => l.toSpliced(at.formation + 1, 0, { name, plays: [copy] }));
		this.at[side] = { formation: at.formation + 1, play: 0 };
	}

	deletePlay(): void {
		this.remember();
		const { play } = this.at[this.side];
		this.changeFormation((f) => ({ ...f, plays: f.plays.toSpliced(play, 1) }));
		this.at[this.side].play = 0;
		this.setHow(this.side, usual(this.side));
		this.editor.pick(null);
		this.refresh();
		this.go('formation');
	}

	deleteFormation(): void {
		this.remember();
		const { formation } = this.at[this.side];
		this.changeFormations((l) => l.toSpliced(formation, 1));
		this.at[this.side] = { formation: 0, play: 0 };
		this.setHow(this.side, usual(this.side));
		this.refresh();
		this.go('book');
	}

	/** Every different thing the man who is picked does somewhere in this playbook. */
	get scripts(): { name: string; play: PlayModel; steps: Step[]; from: Spot }[] {
		const { man } = this.editor;
		if (!man || !this.play) return [];
		const formations = this.formationsOf(this.side);
		const first = this.formation;
		const plays = [first!, ...formations.filter((f) => f !== first)].flatMap((f) => f.plays);
		const to = this.play.m.players[man].align;
		const key = (play: PlayModel) => {
			const alone = structuredClone(play);
			if (this.side === 'O') moveMan(alone, man, to, 'O');
			return JSON.stringify(alone.players[man].steps);
		};
		const seen = new Set([key(this.facing(this.side, this.play.m))]);
		return plays.flatMap(({ name, m: drawn }) => {
			const m = this.facing(this.side, drawn);
			const { steps, align } = m.players[man];
			if (!steps.length || seen.has(key(m))) return [];
			seen.add(key(m));
			return [{ name, play: m, steps, from: align }];
		});
	}

	// ---------- who picks what

	private setHow(side: Side, how: How): void {
		if (this.how[side] === how) return;
		this.how[side] = how;
		try {
			localStorage.setItem(HOW_KEY, JSON.stringify($state.snapshot(this.how)));
		} catch {
			// it lasts until the page is closed
		}
	}

	pickHow(side: Side, how: How): void {
		const before = this.how[side];
		const called = this.called[side];
		if (how === 'pick' && before !== 'pick' && called)
			this.at[side] = { formation: called.formation, play: called.play };
		if (how === 'formation' && before !== 'pick' && called) {
			const open = this.view === 'formation' && this.side === side;
			this.at[side] = { formation: open ? this.at[side].formation : called.formation, play: 0 };
		}
		this.setHow(side, how);
		this.refresh();
		this.editor.pick(null);
		if (how === 'pick' || how === 'formation') this.side = side;
		if (this.side !== side) return this.stop();
		this.go(
			how === 'formation' || (how === 'pick' && before === 'formation') ? 'formation' : 'book'
		);
	}

	/** A side that isn't on a play the player picked lines up for its next call. */
	private refresh(...sides: Side[]): void {
		for (const side of sides.length ? sides : (['O', 'D'] as const)) this.rolled[side] = false;
		this.turn++;
		this.thinking = false;
		this.seen = '';
	}

	canRun = (side: Side, play: NamedPlay) => canRun(side, play, this.teamOf(side).mutants);
	private runnable(side: Side, only: number | null = null): (Place & { weight: number })[] {
		const all = this.formationsOf(side).flatMap((f, formation) =>
			only !== null && formation !== only
				? []
				: f.plays.map((p, play) => ({
						formation,
						play,
						able: this.canRun(side, p),
						weight: (only === null ? f.w || 1 : 1) * (p.w || 1)
					}))
		);
		const able = all.filter((p) => p.able);
		return able.length ? able : all;
	}
	private roll(side: Side): void {
		const only = this.how[side] === 'formation' ? this.at[side].formation : null;
		const plays = this.runnable(side, only);
		const picked = plays[pickWeighted(plays.map((p) => p.weight))];
		this.called = { ...this.called, [side]: picked ?? null };
	}

	/** Mack turns his own calls around. */
	get canFlip(): boolean {
		return this.how.D !== 'mack';
	}
	get flipped(): boolean {
		return this.turned && this.canFlip;
	}
	flip(): void {
		if (!this.canFlip || this.busy) return;
		if (this.result) this.stop();
		this.turned = !this.turned;
		if (!this.line || this.side !== 'D') return;
		const { called, now } = this.line;
		this.line = { called: mirror(called), now: mirror(now) };
	}
	/** A play as it's shown and drawn. */
	facing(side: Side, play: PlayModel): PlayModel {
		return side === 'D' && this.flipped ? mirror(play) : play;
	}

	/** The play that a side is lined up for. */
	private lined = $derived.by((): Record<Side, NamedPlay | null> => {
		const find = (side: Side): NamedPlay | null => {
			const at: Called | null = this.how[side] === 'pick' ? this.at[side] : this.called[side];
			const play = at && this.formationsOf(side)[at.formation]?.plays[at.play];
			if (!play) return null;
			const flipped = at.flipped || (side === 'D' && this.flipped);
			return flipped ? { name: play.name + ', flipped', m: mirror(play.m) } : play;
		};
		return { O: find('O'), D: find('D') };
	});
	playOf = (side: Side) => this.lined[side];
	get formation(): Formation | null {
		return this.formationsOf(this.side)[this.at[this.side].formation] ?? null;
	}
	/** The play that's open. */
	get play(): NamedPlay | null {
		return this.formation?.plays[this.at[this.side].play] ?? null;
	}
	/** What a side runs, or something to stand in for it. */
	private model(side: Side): PlayModel {
		if (this.line && side === this.side) return this.line.now;
		const lined = this.lined[side]?.m;
		if (lined) return lined;
		const any = this.formationsOf(side).find((f) => f.plays.length)?.plays[0].m;
		if (any) return any;
		const { opener } = playsFor(this.size);
		return side === 'O' ? opener : ordinaryLineup('D', this.teamOf('D').mutants);
	}
	offense = $derived.by(() => this.model('O'));
	defense = $derived.by(() => this.model('D'));

	/** What Mack sees before he calls. */
	private look = $derived(
		JSON.stringify([
			idsOf(this.offense).map((id) => this.offense.players[id].align),
			this.yardsToGo,
			this.team,
			this.book
		])
	);
	private get remembered(): Met[] {
		const key = [this.team.O, this.team.D, this.book.O, this.book.D].join();
		if (key !== this.metKey) this.met = [];
		this.metKey = key;
		return this.met;
	}

	/** What Mack calls against this offense. */
	private async mack(count: number): Promise<Called[]> {
		const { size, offense, yardsToGo } = this;
		const plays = this.runnable('D');
		if (!plays.length) return [];
		const formations = this.formationsOf('D');
		const models = plays.map((p) => formations[p.formation].plays[p.play].m);
		const { calls, formation, keys } = await ask('call', {
			size,
			offense: this.teamOf('O').mutants,
			defense: this.teamOf('D').mutants,
			offensePlay: rawOf('O', offense, size),
			defenses: models.map((m) => rawOf('D', m, size)),
			yardsToGo,
			met: this.remembered,
			practice: true,
			count
		}).answer;
		return calls.map(({ index, flipped }) => ({
			...plays[index],
			flipped,
			met: { formation, defense: keys[index], flipped }
		}));
	}

	private lineUp(): void {
		if (this.result || this.busy || OFF_FIELD.includes(this.view)) return;
		for (const side of ['O', 'D'] as const) {
			if (this.rolled[side] || !['any', 'formation'].includes(this.how[side])) continue;
			this.rolled[side] = true;
			this.roll(side);
		}
		if (this.how.D !== 'mack' || this.thinking || this.editor.held) return;
		if (this.look === this.seen || !this.lined.O || !canSnap(this.offense)) return;
		void this.askMack();
	}

	private async askMack(): Promise<void> {
		const { look } = this;
		const turn = ++this.turn;
		this.thinking = true;
		let called: Called | null = null;
		try {
			[called = null] = await this.mack(1);
		} catch (e) {
			console.error(e);
		}
		if (turn !== this.turn) return;
		this.thinking = false;
		this.seen = look;
		if (called) this.called = { ...this.called, D: called };
		else this.roll('D');
		const { wants } = this;
		this.wants = null;
		if (wants === 'snap') this.snap();
		else if (wants === 'adjust') this.adjust();
	}

	/** Whether Mack still has to call against what the offense shows now. */
	private get waiting(): boolean {
		return this.how.D === 'mack' && !!this.lined.O && this.look !== this.seen;
	}

	// ---------- moving around

	go(view: View): void {
		if (view !== 'test') this.endTest();
		this.stop();
		this.view = view;
	}
	private viewFor(side: Side): View {
		if (this.how[side] === 'formation') return 'formation';
		return this.how[side] === 'pick' && this.play ? 'play' : 'book';
	}
	start(): void {
		this.editor.pick(null);
		this.go(this.viewFor(this.side));
	}
	pickSide(side: Side): void {
		if (side !== this.side) this.editor.pick(null);
		this.side = side;
		this.go(this.viewFor(side));
	}
	openFormation(formation: number): void {
		const { side } = this;
		const at = this.at[side];
		if (this.how[side] === 'pick' && at.formation !== formation) this.setHow(side, 'formation');
		this.at[side] = { formation, play: this.how[side] === 'pick' ? at.play : 0 };
		if (this.how[side] === 'formation') this.refresh();
		this.go('formation');
	}
	openPlay(play: number): void {
		this.at[this.side].play = play;
		this.opened();
	}
	useScript(i: number): void {
		const script = this.scripts[i];
		if (script) this.editor.useScript(script.steps, script.from);
		this.go('play');
	}

	setYardsToGo(yards: number): void {
		this.yardsToGo = Math.min(39, Math.max(1, Math.round(yards) || 1));
		this.stop();
		this.keep();
	}

	// ---------- drawing

	private host(): EditorHost {
		const practice = this;
		return {
			get side() {
				return practice.side;
			},
			get play() {
				return practice.side === 'O' ? practice.offense : practice.defense;
			},
			get other() {
				return practice.side === 'O' ? practice.defense : practice.offense;
			},
			get brains() {
				return practice.teamOf(practice.side).mutants.map((m) => m.brains);
			},
			get yardsToGo() {
				return practice.yardsToGo;
			},
			get team() {
				return practice.side === 'O' ? 0 : 1;
			},
			get called() {
				return practice.line?.called;
			},
			remember: () => practice.remember(),
			forget: () => (practice.past = practice.past.slice(0, -1)),
			save(play, moved) {
				if (practice.line) {
					practice.line = { ...practice.line, now: play };
					return;
				}
				practice.stop();
				if (moved && practice.side === 'O') practice.moveInFormation(play, moved);
				else practice.changePlay((p) => ({ ...p, m: practice.facing(practice.side, play) }));
			}
		};
	}

	/** An offense lines up the same way in every play of a formation, so that nobody can tell them apart. */
	private moveInFormation(play: PlayModel, { id, to }: { id: PlayerId; to: Spot }): void {
		const open = this.at.O.play;
		this.changeFormation((f) => ({
			...f,
			plays: f.plays.map((p, i) => {
				if (i === open) return { ...p, m: play };
				const m = structuredClone(p.m);
				moveMan(m, id, to, 'O');
				return { ...p, m };
			})
		}));
	}

	get drawing(): boolean {
		return !this.result && (this.view === 'line' || (this.view === 'play' && !!this.play));
	}
	private inkKey = $derived.by(() => (this.drawing ? inkKeyOf(this.editor) : ''));

	press = (at: FieldPoint): boolean => {
		if (this.result) {
			this.toggle();
			return false;
		}
		return this.drawing && !this.busy && this.editor.press(at);
	};

	private arrange(): void {
		const { stadium, editor } = this;
		stadium.line = -this.yardsToGo;
		stadium.set = true;
		stadium.arrange(this.offense, this.defense);
		const { held } = editor;
		stadium.held = held && stadium.team(this.side === 'O' ? 0 : 1)[numberOf(held) - 1];
	}

	// ---------- snaps

	/** Whose script is more than he can remember. Practice squads aren't held to it. */
	private get overloaded(): PlayerId | null {
		const { mutants, squad } = this.teamOf(this.side);
		if (squad !== undefined) return null;
		const { players } = this.side === 'O' ? this.offense : this.defense;
		return (
			(Object.keys(players) as PlayerId[]).find(
				(id) => brainsFor(players[id].steps) > mutants[numberOf(id) - 1].brains
			) ?? null
		);
	}

	private get problem(): string {
		if (this.formationsOf(this.side).every((f) => !f.plays.length))
			return `This playbook has no ${sideName(this.side)} yet.`;
		if (!canSnap(this.offense))
			return 'Someone has to line up over the ball, with a man right behind him, 1 to 5 yards back.';
		return '';
	}

	/** Whether everything is there for a snap. */
	private isReady(then: 'snap' | 'adjust'): boolean {
		this.message = this.problem;
		if (this.message) return false;
		if (this.how[this.side] === 'pick') {
			const { overloaded } = this;
			if (overloaded) {
				if (this.view !== 'play') this.go('play');
				this.editor.pick(overloaded);
				this.message = `#${numberOf(overloaded)} doesn’t have the Brains for all of this.`;
				return false;
			}
		}
		this.lineUp();
		if (this.waiting) {
			this.wants = then;
			return false;
		}
		return true;
	}

	snap(): void {
		if (this.busy) return;
		if (this.view === 'line') return void this.run();
		this.stop();
		if (!this.isReady('snap')) return;
		this.fillIn();
		void this.run();
	}

	/** New plays that have been run. Undoing that doesn't make them new again. */
	private filled = new Set<number>();
	/** The first time a new play is run, whoever has no script yet gets something to do. */
	private fillIn(): void {
		for (const side of ['O', 'D'] as const) {
			const at: Place | null = this.how[side] === 'pick' ? this.at[side] : this.called[side];
			const play = at && this.formationsOf(side)[at.formation]?.plays[at.play];
			if (!at || !play?.fresh) continue;
			const { fresh, ...rest } = play;
			const isNew = !this.filled.has(fresh);
			const m = isNew ? filledIn(side, play.m) : play.m;
			if (!same(m, play.m)) this.remember();
			this.filled.add(fresh);
			this.changeFormations(
				(list) =>
					list.map((f, i) =>
						i === at.formation
							? { ...f, plays: f.plays.map((p, j) => (j === at.play ? { ...rest, m } : p)) }
							: f
					),
				side
			);
		}
	}

	private question(offense: PlayModel, defense: PlayModel): SnapQuestion {
		const { size, yardsToGo } = this;
		return {
			size,
			offense: this.teamOf('O').mutants,
			defense: this.teamOf('D').mutants,
			offensePlay: rawOf('O', offense, size),
			defensePlay: rawOf('D', defense, size),
			yardsToGo,
			seed: newSeed()
		};
	}

	private async run(): Promise<void> {
		const { offense, defense, yardsToGo, how } = this;
		this.busy = true;
		const met = how.D === 'mack' ? this.called.D?.met : undefined;
		const memory = this.remembered;
		try {
			const result = await ask('snap', this.question(offense, defense)).answer;
			if (met) {
				const { outcome } = result;
				memory.push({ ...met, yards: gainOf(result), outcome, yardsToGo });
				if (memory.length > MEMORY) memory.shift();
			}
			if (this.view === 'line') {
				this.view = 'play';
				this.editor.path = null;
			}
			this.line = null;
			this.result = result;
			this.time = this.rested = 0;
			this.playing = true;
			this.stadium.show(result);
		} catch (e) {
			console.error(e);
			this.message = 'The simulator couldn’t run this.';
		} finally {
			this.busy = false;
		}
	}

	/** Back to before the snap. The next one gets new calls. */
	stop(): void {
		this.message = '';
		this.wants = null;
		this.line = null;
		if (!this.result) return;
		this.result = null;
		this.playing = false;
		this.stadium.stop();
		this.refresh();
	}

	get duration(): number {
		return ((this.result?.frames.length ?? 1) - 1) / 10;
	}
	get over(): boolean {
		return !!this.result && this.time >= this.duration;
	}
	toggle(): void {
		if (!this.over) this.playing = !this.playing;
	}
	scrub(time: number): void {
		this.playing = false;
		this.rested = 0;
		this.time = time;
		this.stadium.playback?.jump(time);
	}

	private tick(seconds: number): number {
		const { stadium } = this;
		const { playback } = stadium;
		stadium.inkKey = this.inkKey;
		if (!playback) {
			this.lineUp();
			this.arrange();
			return 1;
		}
		if (this.time !== playback.time) this.time = playback.time;
		if (playback.over) {
			this.playing = false;
			this.rested += seconds;
			if (this.rested > REST) this.stop();
			// a scorer still runs out
			return 1;
		}
		return this.playing ? PACE : 0;
	}

	// ---------- changes at the line

	adjust(): void {
		if (this.busy || this.view !== 'play') return;
		this.stop();
		if (!this.isReady('adjust')) return;
		this.fillIn();
		const called = this.side === 'O' ? this.offense : this.defense;
		this.line = { called, now: called };
		this.view = 'line';
		const first = idsOf(called).find((id) => this.editor.changesFor(id));
		this.editor.pick(first ?? null);
	}

	// ---------- many snaps at once

	/** The defensive play that's picked, whether or not it's being used. */
	get pickedDefense(): NamedPlay | null {
		const { formation, play } = this.at.D;
		const picked = this.formationsOf('D')[formation]?.plays[play];
		return picked ? { ...picked, m: this.facing('D', picked.m) } : null;
	}

	async runTest(against?: 'mack' | 'picked'): Promise<void> {
		this.stop();
		if (this.problem) return void (this.message = this.problem);
		const { overloaded } = this;
		if (overloaded) return void this.isReady('snap');
		this.fillIn();
		this.endTest();
		this.view = 'test';
		const picked = this.pickedDefense;
		against ??= this.how.D === 'pick' ? 'picked' : 'mack';
		if (!picked) against = 'mack';
		const test = (this.test = { against, results: [] as Tested[], failed: false });
		try {
			const snaps = await this.testSnaps(against);
			if (this.test !== test) return;
			const job = ask('test', { snaps }, ({ results }) => {
				if (this.test?.against === against)
					this.test = { ...this.test, results: [...this.test.results, ...results] };
			});
			this.stopTest = job.stop;
			await job.answer;
		} catch (e) {
			console.error(e);
			if (this.test) this.test = { ...this.test, failed: true };
		}
	}

	private async testSnaps(against: 'mack' | 'picked'): Promise<SnapQuestion[]> {
		const { offense, defense, side } = this;
		const many = <T>(make: () => T) => Array.from({ length: TESTS }, make);
		if (side === 'O') {
			if (against === 'picked') {
				const { m } = this.pickedDefense!;
				return many(() => this.question(offense, m));
			}
			const formations = this.formationsOf('D');
			const mirrored = new Map<PlayModel, PlayModel>();
			return (await this.mack(TESTS)).map(({ formation, play, flipped }) => {
				let { m } = formations[formation].plays[play];
				if (flipped) {
					const other = mirrored.get(m) ?? mirror(m);
					mirrored.set(m, other);
					m = other;
				}
				return this.question(offense, m);
			});
		}
		if (this.how.O === 'pick') return many(() => this.question(offense, defense));
		const formations = this.formationsOf('O');
		const from = this.how.O === 'formation' ? [formations[this.at.O.formation]] : formations;
		const plays = from.flatMap((f) => f?.plays ?? []).filter((p) => canSnap(p.m));
		return many(() =>
			this.question(plays[Math.floor(Math.random() * plays.length)]?.m ?? offense, defense)
		);
	}

	endTest(): void {
		this.stopTest?.();
		this.stopTest = null;
		this.test = null;
	}

	// ---------- what it looks like

	/** Whose colors a side wears: the team's, or those of whose playbook it runs. */
	private cityOf(side: Side): string {
		const team = this.teamOf(side);
		// a squad is in gray, unless both are squads, and then only the defense is
		if (team.squad !== undefined && (side === 'D' || this.teamOf('D').squad === undefined))
			return team.name;
		const city = team.career?.city ?? this.bookOf(side).career?.city;
		return city ?? (side === 'O' ? 'Seattle' : 'Portland');
	}
	kits = $derived.by(() => {
		const [O, D] = [this.cityOf('O'), this.cityOf('D')];
		const away = !!this.teamOf('D').career && !this.teamOf('O').career;
		const { home, away: visitors } = away ? kitsFor(D, O) : kitsFor(O, D);
		return {
			O: away ? visitors : home,
			D: away ? home : visitors,
			place: this.career?.city ?? (away ? D : O),
			endZone: home.endZone
		};
	});
	fieldLook = $derived.by((): FieldLook => {
		const { O, D, place, endZone } = this.kits;
		return {
			teams: [
				{ kit: O, men: this.teamOf('O').mutants },
				{ kit: D, men: this.teamOf('D').mutants }
			],
			place: place.startsWith('Practice') ? 'Practice' : place,
			endZone
		};
	});

	/** Leaves nothing running. */
	dispose(): void {
		this.endTest();
		this.turn++;
	}
}
