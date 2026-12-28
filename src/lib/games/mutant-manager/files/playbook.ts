// Playbooks as files. The format is the one the first version of the game wrote.

import { z } from 'zod';
import { TEAM_SIZES, type TeamSize } from '../parts.js';
import type { Book } from '../plays/model.js';
import { formationsSchema, label } from './schema.js';

/** Something wrong with a file, in words for the player. */
export class FileError extends Error {}

export const MESSAGES = {
	notPlaybook: 'That isn’t a playbook, or part of it is missing or damaged.',
	notCareer: 'That isn’t a saved career, or part of it is missing or damaged.',
	newer: 'That file is from a newer version of the game.'
};

export type NamedBook = Book & { name: string };

export function playbookFile({ name, O, D }: NamedBook, size: TeamSize) {
	return {
		game: 'Mutant Manager',
		kind: 'playbook',
		v: 1,
		players: size,
		name,
		offense: O,
		defense: D
	};
}

export const exportPlaybook = (book: NamedBook, size: TeamSize) =>
	JSON.stringify(playbookFile(book, size));

/** What any file of the game starts with. */
const header = z.object({ kind: z.string(), v: z.number().default(1) });

export function openFile(
	text: string,
	otherwise: string
): { kind: string; v: number; file: unknown } {
	let file: unknown;
	try {
		file = JSON.parse(text);
	} catch {
		throw new FileError(otherwise);
	}
	const read = header.safeParse(file);
	if (!read.success) throw new FileError(otherwise);
	return { ...read.data, file };
}

export function readBook(file: unknown, size: TeamSize): NamedBook | null {
	const read = z
		.object({
			players: z.literal(size),
			name: label(60),
			offense: formationsSchema('O', size),
			defense: formationsSchema('D', size)
		})
		.safeParse(file);
	if (!read.success) return null;
	const { name, offense, defense } = read.data;
	return { name, O: offense, D: defense };
}

export function importPlaybook(text: string, size: TeamSize): NamedBook {
	const { kind, v, file } = openFile(text, MESSAGES.notPlaybook);
	if (kind === 'save')
		throw new FileError(
			'That is a saved career. You can import it from Load career on the main menu.'
		);
	const { players } = file as { players?: TeamSize };
	if (kind !== 'playbook' || !players || !TEAM_SIZES.includes(players))
		throw new FileError(MESSAGES.notPlaybook);
	if (v > 1) throw new FileError(MESSAGES.newer);
	if (players !== size)
		throw new FileError(`That is a ${players}v${players} playbook, and you’re in ${size}v${size}.`);
	const book = readBook(file, size);
	if (!book) throw new FileError(MESSAGES.notPlaybook);
	return book;
}
