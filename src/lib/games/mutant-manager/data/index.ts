// The plays the game comes with. Each number of players has its own, loaded when something first needs it.

import type { TeamSize } from '../parts.js';
import { fromRaw, type PlayModel, type Side } from '../plays/model.js';
import type { RawPlay } from '../sim/play.js';

/** A play teams may have in their playbook, and what is known about it. */
export interface LibraryPlay {
	/** What the rules for teams call it, where its name has changed since. */
	key?: string;
	name: string;
	/** Offense: in out draw qbrun option quick mid deep cross screen pa trick. Defense: any of man zone cover blitz run disguise. */
	kind: string;
	pass?: boolean;
	raw: RawPlay;
	/** What each man needs for it. */
	brains: number[];
	/** The same with fewer steps. */
	simple?: { raw: RawPlay; brains: number[] };
	/** The runner, or the first man the passer looks at. */
	star?: number;
	throws?: number;
	/** How well it does in each tier, in points a snap. */
	value: (number | null)[];
	/** The same as measured again since, for opponents. The player's own playbook still comes from `value`. */
	now?: number[];
}
export interface LibraryFormation {
	key?: string;
	name: string;
	/** Added after careers had begun, so the player's own team doesn't draw it. */
	later?: boolean;
	plays: LibraryPlay[];
}
export interface StoredFormation {
	key?: string;
	name: string;
	plays: StoredPlay[];
}
export interface StoredPlay {
	name: string;
	raw: RawPlay;
	/** How well it does in each tier, in points a snap. */
	now?: number[];
}
export interface StoredBook {
	offense: StoredFormation[];
	defense: StoredFormation[];
}
export interface Plays {
	/** What the playbooks of 9v9 teams are made from. The others don't have one. */
	library: { offense: LibraryFormation[]; defense: LibraryFormation[] } | null;
	/** Formations only opponents have, where there's no library. */
	later?: StoredBook;
	/** The playbooks the game comes with, in the order they are offered. */
	books: { id: string; name: string; book: StoredBook }[];
	/** The first play of the first one, which defenses are drawn up against. */
	opener: PlayModel;
}

const loaders: Record<TeamSize, () => Promise<Omit<Plays, 'opener'>>> = {
	7: async () => small(7, (await import('./playbooks-7.json')).default),
	9: async () => {
		const [library, books] = await Promise.all([
			import('./library-9.json'),
			import('./playbooks-9.json')
		]);
		const { main, squad, reworked, drawn, evolved, simple } = books.default as unknown as Record<
			string,
			StoredBook
		>;
		return {
			library: library.default as unknown as Plays['library'],
			books: [
				{ id: 'b1', name: 'Main playbook', book: main },
				{ id: 'sq', name: 'Squad playbook', book: squad },
				{ id: 'sq3', name: 'Reworked playbook', book: reworked },
				{ id: 'nd', name: 'New designs, drawn', book: drawn },
				{ id: 'nt', name: 'New designs, evolved', book: evolved },
				{ id: 'easy', name: 'Simple playbook', book: simple }
			]
		};
	},
	11: async () => small(11, (await import('./playbooks-11.json')).default)
};

function small(size: TeamSize, data: unknown): Omit<Plays, 'opener'> {
	const { main, more, later } = data as Record<string, StoredBook>;
	return {
		library: null,
		later,
		books: [
			{ id: 'm' + size, name: `${size}v${size} playbook`, book: main },
			{ id: 'x' + size, name: `More ${size}v${size} plays`, book: more }
		]
	};
}

const loaded = new Map<TeamSize, Plays>();

export async function loadPlays(size: TeamSize): Promise<void> {
	if (loaded.has(size)) return;
	const plays = await loaders[size]();
	const opener = fromRaw('O', plays.books[0].book.offense[0].plays[0].raw);
	if (!loaded.has(size)) loaded.set(size, { ...plays, opener });
}

/** Only after `loadPlays`. */
export function playsFor(size: TeamSize): Plays {
	const plays = loaded.get(size);
	if (!plays) throw new Error(`The plays for ${size} a side haven't been loaded`);
	return plays;
}

export const sideName = (side: Side) => (side === 'O' ? 'offense' : 'defense');
