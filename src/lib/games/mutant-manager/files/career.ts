// Careers as files: writing one out, and reading one back in beside the ones already here. Nothing in a file is trusted.
// Every value has to look like something the game writes, or the whole file is turned down and nothing changes.

import { z } from 'zod';
import { loadPlays } from '../data/index.js';
import { PARTS, TEAM_SIZES, type TeamSize } from '../parts.js';
import { contentsOf, freeName, standardPlaybooks, type Playbook } from '../plays/playbooks.js';
import { parsePlay } from '../sim/play.js';
import { ALL_TEAMS, LEAGUES, LEAGUE_IDS, type LeagueId } from '../teams/leagues.js';
import { unpackTape } from '../career/games.js';
import { allGames, gameNow, gamesNow, newId } from '../career/rules.js';
import { upgradeCareer, type SavedCareer } from '../career/upgrade.js';
import { fromPast, seasonOf, squadOf, standings } from '../career/season.js';
import { seasonTotals } from '../career/stats.js';
import type { Career } from '../career/types.js';
import { convertOldCareer } from './legacy.js';
import { FileError, MESSAGES, openFile, playbookFile, readBook } from './playbook.js';
import { formationsSchema, label } from './schema.js';

const VERSION = 3;
export const MAX_NAME = 24;

/** A playbook that goes along with a career, because its team uses it. The game's own are only named. */
type Along = { id: string; std: true } | { id: string; book: unknown };

export function exportCareer(career: Career, shelf: readonly Playbook[]): string {
	const used = [career.inUse.O, career.inUse.D, career.matchup?.squadBook];
	const books = shelf
		.filter((b) => used.includes(b.id))
		.map((b): Along & { as?: string } =>
			b.standard
				? { id: b.id, std: true, as: b.standard }
				: { id: b.id, book: playbookFile(b, career.size) }
		);
	return JSON.stringify({ game: 'Mutant Manager', kind: 'save', v: VERSION, save: career, books });
}

// ---------- reading

const team = z.string().refine((t) => ALL_TEAMS.includes(t));
const league = z.string().refine((id): id is LeagueId => id in LEAGUES);
const number = z.number().finite();
const whole = z.number().int().min(0).max(1e6);
const pair = <T extends z.ZodTypeAny>(of: T) => z.tuple([of, of]);
const fixture = z.object({ home: team, away: team });
const leader = z.object({ name: z.string().max(60), team, value: number }).nullable();
const result = { place: whole, of: whole, wins: whole, losses: whole, champion: z.boolean() };
const everyLeague = <T extends z.ZodTypeAny>(of: T) =>
	z.object(Object.fromEntries(LEAGUE_IDS.map((id) => [id, of])) as Record<LeagueId, T>);
const level = z.number().int().min(1).max(9);

function careerSchema(size: TeamSize) {
	const mutant = z.object({
		name: label(60),
		...(Object.fromEntries(PARTS.map((part) => [part, level])) as Record<
			(typeof PARTS)[number],
			typeof level
		>)
	});
	const box = z.array(z.array(number).length(21)).length(size);
	const played = z.object({
		score: pair(whole),
		box: pair(box),
		drives: pair(z.array(number).max(200)),
		tape: z
			.string()
			.max(2e5)
			.regex(/^[\d.,;]*$/),
		levels: pair(
			z
				.string()
				.regex(/^[1-9]*$/)
				.max(size * PARTS.length)
		)
	});
	const plays = z.array(z.string().max(2e4)).max(2e4);
	return z.object({
		id: z.string().max(60),
		name: label(MAX_NAME).nullable(),
		openedAt: number,
		seed: number,
		city: team,
		size: z.literal(size),
		league,
		year: z.number().int().min(1).max(10000),
		phase: z.enum(['new', 'season', 'playoffs', 'cup', 'over']),
		week: whole,
		bank: number,
		accounts: z
			.array(
				z.object({
					key: z.string().regex(/^(start|end|\d{1,2}|[pc]\d)$/),
					league: number,
					game: number,
					service: number,
					prize: number,
					funds: number
				})
			)
			.max(100)
			.optional(),
		recent: z
			.string()
			.regex(/^[01]{0,10}$/)
			.optional(),
		mutants: z.array(mutant).length(size),
		startingBrains: z.array(level).length(size),
		members: everyLeague(z.array(team).min(4).max(60)),
		homes: z.record(league),
		form: z.record(number),
		evenFrom: whole.optional(),
		order: z.array(team).min(4).max(60),
		games: z.record(played),
		plays: z.object({ O: plays, D: plays }),
		playoffs: z.array(z.array(fixture).max(2)).max(2).nullable(),
		finish: z.array(team).min(4).max(60).nullable(),
		champion: team.nullable(),
		runnerUp: team.nullable(),
		cup: z
			.object({
				round: z.number().int().min(0).max(2),
				opponents: z.array(team).length(3),
				won: z.boolean()
			})
			.nullable(),
		summary: z
			.object({
				...result,
				playoffs: z.boolean(),
				relegated: z.boolean(),
				invitation: league.nullable(),
				declined: z.array(team),
				prizes: z.array(z.object({ name: label(60), amount: number }))
			})
			.nullable(),
		past: z
			.array(
				z.object({
					...result,
					year: whole,
					league,
					cup: z.enum(['won', 'lost']).nullable(),
					leagues: everyLeague(
						z.object({
							teams: z.array(team).min(4).max(60),
							results: z
								.string()
								.max(1e4)
								.regex(/^[\d,-]*$/),
							champion: team,
							runnerUp: team
						})
					),
					leaders: z.array(leader).max(20),
					teamLeaders: z.record(z.array(leader).max(20))
				})
			)
			.max(10000),
		cups: whole,
		news: z
			.array(z.object({ team, kind: z.enum(['up', 'down', 'declined', 'switched']), league }))
			.max(500),
		from: league.nullable(),
		joiningBonus: number,
		book: z.object({ O: formationsSchema('O', size), D: formationsSchema('D', size) }).nullable(),
		inUse: z.object({ O: z.string().nullable(), D: z.string().nullable() }),
		matchup: z
			.object({
				side: z.enum(['O', 'D']),
				squad: z.string().max(20),
				squadBook: z.string().nullable().default(null),
				tier: z.union([z.literal(0), z.literal(1), z.literal(2)])
			})
			.nullable(),
		isNew: z.boolean(),
		byeSeen: whole.nullable()
	});
}

/** And it has to run: standings, this week, every squad, every past season and every play on a tape. */
function works(career: Career): boolean {
	const { city, phase, size } = career;
	if (!career.members[career.league].includes(city) || !career.order.includes(city)) return false;
	if (!career.order.every((t) => career.members[career.league].includes(t))) return false;
	standings(seasonOf(career));
	gameNow(career);
	seasonTotals(career);
	for (const t of career.order) squadOf(career, t);
	for (const side of ['O', 'D'] as const)
		for (const text of career.plays[side]) parsePlay(JSON.parse(text), side, size);
	for (const { tape } of Object.values(career.games))
		for (const s of unpackTape(tape))
			if (!career.plays.O[s.play] || !career.plays.D[s.defense]) return false;
	for (const g of allGames(career)) if (!career.games[g.key] && phase === 'season') return false;
	for (const season of career.past)
		for (const id of LEAGUE_IDS) standings(fromPast(career, season, id));
	const playing = phase === 'season' || phase === 'playoffs' || phase === 'cup';
	return (!playing || gamesNow(career).length > 0) && (phase !== 'over' || !!career.summary);
}

const saveFile = z.object({
	save: z.record(z.unknown()),
	books: z
		.array(
			z.union([
				z.object({ id: z.string().max(60), std: z.literal(true), as: z.string().optional() }),
				z.object({ id: z.string().max(60), book: z.unknown() })
			])
		)
		.max(10)
		.default([])
});

export interface ImportedCareer {
	career: Career;
	/** Playbooks it brings that aren't here yet. */
	books: Playbook[];
}

/**
 * Reads a career and gives it a number of its own. A playbook that is already on the shelf is used as it is, whatever it
 * is called there, so importing never piles up copies.
 */
export async function importCareer(
	text: string,
	names: readonly string[],
	shelfOf: (size: TeamSize) => Promise<readonly Playbook[]>
): Promise<ImportedCareer> {
	const damaged = new FileError(MESSAGES.notCareer);
	const { kind, v, file } = openFile(text, MESSAGES.notCareer);
	if (kind === 'playbook')
		throw new FileError('That is a playbook. You can import it from Practice.');
	const read = saveFile.safeParse(file);
	if (kind !== 'save' || !read.success) throw damaged;
	const { save, books } = read.data;
	if (v > VERSION || (v === 1 && Number(save.v) > 6)) throw new FileError(MESSAGES.newer);
	const size = (v === 1 ? save.n : save.size) as TeamSize;
	if (!TEAM_SIZES.includes(size)) throw damaged;
	await loadPlays(size);

	let career: Career;
	try {
		const converted = v === 1 ? await convertOldCareer(save) : save;
		career = upgradeCareer(careerSchema(size).parse(converted) as SavedCareer);
		if (!works(career)) throw damaged;
	} catch {
		throw damaged;
	}

	const shelf = await shelfOf(size);
	const added: Playbook[] = [];
	const ids = new Map<string, string>();
	for (const b of books) {
		let book: Playbook | null = null;
		if ('std' in b) book = standardPlaybooks(size).find((s) => s.id === (b.as ?? b.id)) ?? null;
		else {
			const own = readBook(b.book, size);
			if (own) book = { ...own, id: newId() };
		}
		if (!book) throw damaged;
		const contents = contentsOf(book, size);
		const here = [...shelf, ...added].find((s) => contentsOf(s, size) === contents);
		if (here) {
			ids.set(b.id, here.id);
			continue;
		}
		const taken = [...shelf, ...added].map((s) => s.name);
		const copy = { ...book, id: newId(), name: freeName(book.name, taken) };
		added.push(copy);
		ids.set(b.id, copy.id);
	}
	const here = (id: string | null | undefined) => (id && ids.get(id)) || null;
	const { inUse, matchup, name } = career;
	return {
		career: {
			...career,
			id: newId(),
			openedAt: Date.now(),
			name: name && freeName(name.slice(0, MAX_NAME - 3), names),
			inUse: { O: here(inUse.O), D: here(inUse.D) },
			matchup: matchup && { ...matchup, squadBook: here(matchup.squadBook) }
		},
		books: added
	};
}
