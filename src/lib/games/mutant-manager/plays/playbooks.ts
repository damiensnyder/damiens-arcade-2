// Playbooks that don't belong to a career: the ones the game comes with, and copies and imports the player makes.

import { playsFor, type StoredFormation } from '../data/index.js';
import type { TeamSize } from '../parts.js';
import { clearSnap, fromRaw, toRaw, type Book, type Formation, type Side } from './model.js';

export interface Playbook extends Book {
	id: string;
	name: string;
	/** Which of the game's own this is, as long as nobody has changed it. Only that is saved then. */
	standard?: string;
}
export type SavedPlaybook = Playbook | { id: string; name: string; standard: string };

/** The first books were made when a formation held four plays, so theirs are split up. */
const SPLIT: Record<TeamSize, number> = { 7: 9, 9: 4, 11: 9 };

function formationsOf(side: Side, stored: StoredFormation[], most: number): Formation[] {
	return stored.flatMap((f) => {
		const parts: Formation[] = [];
		for (let i = 0; i < f.plays.length; i += most)
			parts.push({
				name: f.name + (i ? ` ${i / most + 1}` : ''),
				plays: f.plays.slice(i, i + most).map(({ name, raw }) => ({
					name,
					m: side === 'O' ? clearSnap(fromRaw(side, raw)) : fromRaw(side, raw)
				}))
			});
		return parts;
	});
}

const made = new Map<string, Playbook>();

/** The game's own playbooks. They are shared, so nobody may change them. */
export function standardPlaybooks(size: TeamSize): Playbook[] {
	return playsFor(size).books.map(({ id, name, book }) => {
		const key = size + id;
		let b = made.get(key);
		if (!b)
			made.set(
				key,
				(b = {
					id,
					name,
					standard: id,
					O: formationsOf('O', book.offense, SPLIT[size]),
					D: formationsOf('D', book.defense, SPLIT[size])
				})
			);
		return b;
	});
}

export function toSaved(book: Playbook): SavedPlaybook {
	const { id, name, standard } = book;
	return standard ? { id, name, standard } : book;
}

export function fromSaved(saved: SavedPlaybook, size: TeamSize): Playbook | null {
	if ('O' in saved) return saved;
	const own = standardPlaybooks(size).find((b) => b.id === saved.standard);
	return own ? { ...own, id: saved.id, name: saved.name } : null;
}

/** The same for two playbooks with the same formations and plays, whatever the playbooks are called. */
export function contentsOf(book: Book, size: TeamSize): string {
	const { opener } = playsFor(size);
	return JSON.stringify(
		(['O', 'D'] as const).map((side) =>
			book[side].map((f) => [
				f.name,
				f.w,
				f.plays.map((p) => [p.name, p.w, toRaw(side, p.m, side === 'D' ? opener : null)])
			])
		)
	);
}

/** A name nobody has yet: "Mine", "Mine 2", ... */
export function freeName(name: string, taken: readonly string[]): string {
	if (!taken.includes(name)) return name;
	let n = 2;
	while (taken.includes(`${name} ${n}`)) n++;
	return `${name} ${n}`;
}
