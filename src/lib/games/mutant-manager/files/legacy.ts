// Careers saved by the first version of the game, which was a page of its own, turned into what they are now.

import { z } from 'zod';
import { LEAGUES, LEAGUE_IDS, ALL_TEAMS, inLeague, type LeagueId } from '../teams/leagues.js';
import { hash, randomFrom } from '../random.js';
import type { Book, Side } from '../plays/model.js';
import type { RawPlay, RawStep, PlayerId } from '../sim/play.js';
import type { Pair, TapedSnap, Team } from '../sim/game.js';
import { packTape } from '../career/games.js';
import { rawOf } from '../match/team.js';
import { allGames } from '../career/rules.js';
import { firstBook } from '../career/season.js';
import type { Career, NewsItem, PlayedGame } from '../career/types.js';
import type { SavedCareer } from '../career/upgrade.js';
import { PARTS, TEAM_SIZES, type Mutant, type Part, type TeamSize } from '../parts.js';
import { formationsSchema } from './schema.js';

/** What five of the parts used to be called. */
const OLD_NAMES: Partial<Record<Part, string>> = {
	arms: 'accuracy',
	pecs: 'tackling',
	abs: 'strength',
	hips: 'evasion',
	legs: 'speed'
};

const team = z.string().refine((t) => ALL_TEAMS.includes(t));
const league = z.string().refine((id): id is LeagueId => id in LEAGUES);
const pair = <T extends z.ZodTypeAny>(of: T) => z.tuple([of, of]);
const number = z.number().finite();
const fixture = z.object({ h: team, a: team });
const teamIndex = z
	.number()
	.int()
	.min(0)
	.max(ALL_TEAMS.length - 1);
const leader = z.tuple([z.string(), team, number]).nullable();

const oldCareer = (size: TeamSize) =>
	z.object({
		v: z.number().max(6),
		seed: number,
		city: team,
		nm: z.string().max(24).optional(),
		n: z.literal(size),
		lg: league,
		yr: z.number().int().min(1).max(10000),
		ph: z.enum(['season', 'po', 'cup', 'end', 'new']),
		wk: z.number().int().min(0).max(99),
		bank: number,
		pl: z.array(z.object({ name: z.string().min(1).max(60) }).passthrough()).length(size),
		br0: z.array(z.number().int().min(1).max(9)).length(size),
		at: z.record(z.array(team)),
		homes: z.record(league),
		form: z.record(number),
		t: z.array(team),
		res: z.record(pair(number)),
		bx: z.record(pair(z.array(z.array(number)))),
		dr: z.record(pair(z.array(number))),
		tp: z.record(
			z
				.tuple([pair(z.string().regex(/^[1-9]+$/)), z.string().max(2e5)])
				.rest(z.number().int().min(0).max(2))
		),
		pool: z.object({ O: z.array(z.string().max(2e4)), D: z.array(z.string().max(2e4)) }),
		po: z.array(z.array(fixture)).nullish(),
		final: z.array(team).nullish(),
		champ: team.nullish(),
		ru: team.nullish(),
		cup: z
			.object({
				r: z.number().int().min(0).max(2),
				foes: z.array(team).length(3),
				won: z.boolean().optional()
			})
			.nullish(),
		cups: z.number().int().min(0).default(0),
		out: z
			.object({
				place: number,
				of: number,
				w: number,
				l: number,
				champ: z.boolean(),
				po: z.boolean(),
				down: z.boolean(),
				up: league.nullable(),
				no: z.array(team),
				money: z.array(z.tuple([z.string().max(60), number]))
			})
			.nullish(),
		arc: z.array(
			z.object({
				y: z.number().int(),
				lg: league,
				place: number,
				of: number,
				w: number,
				l: number,
				champ: z.boolean(),
				cup: z.enum(['won', 'lost']).nullable(),
				lgs: z.record(
					z.object({ t: z.array(teamIndex), r: z.string().max(5000), c: teamIndex, u: teamIndex })
				),
				top: z.array(leader),
				tm: z.record(z.array(leader))
			})
		),
		news: z.array(z.array(z.union([z.string(), number]))).default([]),
		from: league.nullish(),
		bonus: number.default(0),
		first: z.boolean().default(false),
		bye: number.nullish(),
		book: z.object({ O: formationsSchema('O', size), D: formationsSchema('D', size) }).nullish(),
		use: z.object({ O: z.string(), D: z.string() }).partial().nullish(),
		vs: z.object({ k: z.enum(['O', 'D']), q: z.string(), b: z.string(), t: z.number() }).nullish()
	});
type OldCareer = z.infer<ReturnType<typeof oldCareer>>;

const PHASES = { season: 'season', po: 'playoffs', cup: 'cup', end: 'over', new: 'new' } as const;

/** Reads one, or throws. The plays for its number of players have to be loaded. */
export async function convertOldCareer(file: unknown): Promise<SavedCareer> {
	const { n: size, id } = z.object({ n: z.number(), id: z.string() }).parse(file) as {
		n: TeamSize;
		id: string;
	};
	if (!TEAM_SIZES.includes(size)) throw new Error('No such number of players');
	const S = oldCareer(size).parse(file);
	// a playbook of the team's own was "k:" and the career's id
	const bookId = (b: string | undefined) => (!b || b === 'k:' + id ? null : b);
	const { default: oldRoutes } = await import('../data/old-routes.json');

	const members = Object.fromEntries(LEAGUE_IDS.map((k) => [k, S.at[k]])) as Career['members'];
	const career: SavedCareer = {
		id,
		name: S.nm?.trim() || null,
		openedAt: Date.now(),
		seed: S.seed,
		city: S.city,
		size,
		league: S.lg,
		year: S.yr,
		phase: PHASES[S.ph],
		week: S.wk,
		bank: S.bank,
		mutants: S.pl.map(mutantFrom),
		startingBrains: S.br0,
		members,
		homes: S.homes,
		form: { ...S.form },
		order: S.t,
		games: {},
		plays: { O: [], D: [] },
		playoffs: S.po?.map((round) => round.map(({ h, a }) => ({ home: h, away: a }))) ?? null,
		finish: S.final ?? null,
		champion: S.champ ?? null,
		runnerUp: S.ru ?? null,
		cup: S.cup ? { round: S.cup.r, opponents: S.cup.foes, won: !!S.cup.won } : null,
		summary: S.out
			? {
					place: S.out.place,
					of: S.out.of,
					wins: S.out.w,
					losses: S.out.l,
					champion: S.out.champ,
					playoffs: S.out.po,
					relegated: S.out.down,
					invitation: S.out.up,
					declined: S.out.no,
					prizes: S.out.money.map(([name, amount]) => ({ name, amount }))
				}
			: null,
		past: S.arc.map(pastFrom),
		cups: S.cups,
		news: S.news.flatMap(newsFrom),
		from: S.from ?? null,
		joiningBonus: S.bonus,
		book: S.book ?? null,
		inUse: { O: bookId(S.use?.O), D: bookId(S.use?.D) },
		matchup: !S.vs
			? null
			: {
					side: S.vs.k,
					squad: S.vs.q,
					squadBook: null,
					tier: S.vs.t === 2 ? 2 : S.vs.t === 1 ? 1 : 0
				},
		isNew: S.first,
		byeSeen: S.bye ?? null
	};
	// how good a team is used to be worked out only once something asked for it
	for (const t of LEAGUE_IDS.flatMap((k) => members[k]))
		career.form[t] ??= 0.45 + randomFrom(hash(t + S.seed))() * 0.55;
	const whole: Career = {
		...career,
		evenFrom: S.yr + 1,
		threesFrom: S.yr + 1,
		reachFrom: S.yr + 1,
		keptFrom: S.yr,
		recent: '',
		playoffPay: 0
	};
	return { ...career, ...gamesFrom(whole, S, oldRoutes as unknown as OldRoutes) };
}

function mutantFrom(old: Record<string, unknown>): Mutant {
	const level = z.number().int().min(1).max(9);
	const levels = PARTS.map((part) => [part, level.parse(old[OLD_NAMES[part] ?? part])]);
	return { name: String(old.name), ...Object.fromEntries(levels) } as Mutant;
}

function pastFrom(a: OldCareer['arc'][number]): Career['past'][number] {
	const leaders = (list: z.infer<typeof leader>[]) =>
		list.map((x) => x && { name: x[0], team: x[1], value: x[2] });
	return {
		year: a.y - 2100,
		league: a.lg,
		place: a.place,
		of: a.of,
		wins: a.w,
		losses: a.l,
		champion: a.champ,
		cup: a.cup,
		leagues: Object.fromEntries(
			LEAGUE_IDS.map((id) => {
				const { t, r, c, u } = a.lgs[id];
				const past = {
					teams: t.map((i) => ALL_TEAMS[i]),
					results: r,
					champion: ALL_TEAMS[c],
					runnerUp: ALL_TEAMS[u]
				};
				return [id, past];
			})
		) as Career['past'][number]['leagues'],
		leaders: leaders(a.top),
		teamLeaders: Object.fromEntries(Object.entries(a.tm).map(([t, list]) => [t, leaders(list)]))
	};
}

/** News was a team, which way it moved, and either a league or a few words. */
function newsFrom([team, way, words, id]: (string | number)[]): NewsItem[] {
	const league = LEAGUE_IDS.find((k) => k === id || `turns down ${inLeague(k)}` === words);
	if (!league) return [];
	const kind = way === 1 ? 'up' : way === -1 ? 'down' : id ? 'switched' : 'declined';
	return [{ team: String(team), kind, league }];
}

// ---------- tapes

/** By play: how its routes ran up to Dec 26, 2026, and up to Dec 28 where that's different. */
type OldRoutes = Record<string, [first: Steps | null, second?: Steps]>;
type Steps = Record<PlayerId, RawStep[]>;

/**
 * A tape used to point to the player's plays by their place in a list, as now, but to other teams' by their place in the
 * team's playbook. All of them go into the list.
 */
function gamesFrom(career: Career, S: OldCareer, routes: OldRoutes) {
	const plays: Record<Side, string[]> = { O: [], D: [] };
	const places = { O: new Map<string, number>(), D: new Map<string, number>() };
	const place = (side: Side, raw: RawPlay) => {
		const text = JSON.stringify(raw);
		let i = places[side].get(text);
		if (i === undefined) places[side].set(text, (i = plays[side].push(text) - 1));
		return i;
	};
	const books = new Map<string, Record<Side, RawPlay[]>>();
	const bookOf = (t: string) => {
		let b = books.get(t);
		if (!b) {
			const own: Book = firstBook(career, t);
			const list = (side: Side) =>
				own[side].flatMap((f) => f.plays.map((p) => rawOf(side, p.m, career.size)));
			books.set(t, (b = { O: list('O'), D: list('D') }));
		}
		return b;
	};
	const playOf = (t: string, side: Side, i: number, age: number): RawPlay => {
		if (t !== career.city) {
			const raw = bookOf(t)[side][i];
			return side === 'O' && age < 2 ? asItRan(raw, age, routes) : raw;
		}
		const { v, ball, players } = JSON.parse(S.pool[side][i]);
		return ball ? { v, players, ball } : { v, players };
	};

	const games: Career['games'] = {};
	for (const g of allGames({ ...career, phase: 'over' })) {
		const score = S.res[g.key];
		if (!score) continue;
		const [levels, text = '', age = 0] = S.tp[g.key] ?? [['', ''], ''];
		const tape = !text
			? []
			: text.split(';').map((line): TapedSnap => {
					const [home, play, defense, yardsToGo, down, seed] = line.split(',').map(Number);
					const [offense, other] = home ? [g.home, g.away] : [g.away, g.home];
					return {
						offense: (home ? 0 : 1) as Team,
						play: place('O', playOf(offense, 'O', play, age)),
						defense: place('D', playOf(other, 'D', defense >> 1, 2)),
						flipped: defense % 2 === 1,
						yardsToGo,
						down,
						seed
					};
				});
		games[g.key] = {
			score,
			box: S.bx[g.key] as PlayedGame['box'],
			drives: S.dr[g.key] as Pair<number[]>,
			tape: packTape(tape),
			levels
		};
	}
	return { games, plays };
}

function asItRan(raw: RawPlay, age: number, routes: OldRoutes): RawPlay {
	const ids = Object.keys(raw.players) as PlayerId[];
	const key = hash(JSON.stringify(ids.map((id) => [raw.players[id].align, raw.players[id].steps])));
	const [first, second] = routes[key] ?? [];
	const old = age ? second : first;
	if (!old) return raw;
	const players = { ...raw.players };
	for (const id of ids) if (old[id]) players[id] = { ...players[id], steps: old[id] };
	return { ...raw, players };
}
