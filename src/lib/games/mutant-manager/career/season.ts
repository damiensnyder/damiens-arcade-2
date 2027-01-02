// A league's season: who plays whom, the standings, and the playoffs. The league you're in is played snap by snap. The
// others are settled drive by drive from how good each team is.

import { DRIVES, TOUCHDOWN, isOutOfReach, type Pair } from '../sim/game.js';
import { LEAGUE_IDS, PLANETS, capOf, type LeagueId, type Tier, LEAGUES } from '../teams/leagues.js';
import { hash, randomFrom, shuffle } from '../random.js';
import type { Mutant } from '../parts.js';
import type { Book } from '../plays/model.js';
import { plainBook, teamBook } from '../teams/playbooks.js';
import { opponentRoster, teamRoster } from '../teams/rosters.js';
import type { Career, Fixture, PastLeague, PastSeason } from './types.js';

export interface Season {
	league: LeagueId;
	teams: readonly string[];
	schedule: Fixture[][];
	scores: Record<string, Pair<number>>;
	playoffs: Fixture[][] | null;
	champion: string | null;
	runnerUp: string | null;
}

export interface Standing {
	team: string;
	wins: number;
	losses: number;
	pointsFor: number;
	pointsAgainst: number;
}

/**
 * What a career's number decides stays the same all season, so it is worked out once and kept with the season. `form` is
 * the part of a career that is replaced when a new season starts, and only then.
 */
const seasons = new WeakMap<object, Map<string, unknown>>();

function once<T>(career: Career, key: string, make: () => T): T {
	let kept = seasons.get(career.form);
	if (!kept) seasons.set(career.form, (kept = new Map()));
	if (!kept.has(key)) kept.set(key, make());
	return kept.get(key) as T;
}

// ---------- teams

export function leagueOf(career: Career, team: string): LeagueId | null {
	return LEAGUE_IDS.find((id) => career.members[id].includes(team)) ?? null;
}

/** Teams from other planets play like the top league. */
export function tierOf(career: Career, team: string): Tier {
	const id = leagueOf(career, team);
	return id ? LEAGUES[id].tier : 2;
}

export const careerTier = (career: Career): Tier => LEAGUES[career.league].tier;
export const careerCap = (career: Career) => capOf(careerTier(career), career.size);

export function squadOf(career: Career, team: string): Mutant[] {
	if (team === career.city) return career.mutants;
	return once(career, 'squad ' + team, () => {
		const { seed, size } = career;
		const ask = { team, size, tier: tierOf(career, team), limit: budgetOf(career, team) };
		return opponentRoster({ ...ask, seed, names: rosterKey(career, team) });
	});
}

const isPlanet = (team: string) => PLANETS.includes(team);

function budgetOf(career: Career, team: string): number {
	const cap = capOf(tierOf(career, team), career.size);
	return cap * (isPlanet(team) ? 1.12 : 0.86 + 0.135 * career.form[team]);
}

const rosterKey = ({ seed, keptFrom }: Career, team: string) =>
	team + seed + (isPlanet(team) ? '' : `y${keptFrom}`);

/** The playbook a team has of its own. The player's team keeps the one it started with. */
export function ownBook(career: Career, team: string): Book {
	return once(career, 'book ' + team, () =>
		team === career.city
			? plainBook(bookFor(career, team, career.startingBrains))
			: teamBook({
					...bookFor(career, team, brainsOf(squadOf(career, team))),
					year: career.year,
					men: squadOf(career, team)
				})
	);
}

/** What a team had back when careers came from the prototype, which their tapes point into. */
export const firstBook = (career: Career, team: string): Book =>
	team === career.city
		? ownBook(career, team)
		: plainBook(bookFor(career, team, brainsOf(firstSquad(career, team))));

function firstSquad(career: Career, team: string): Mutant[] {
	const { size } = career;
	const ask = { team, size, tier: tierOf(career, team), limit: budgetOf(career, team) };
	return teamRoster({ ...ask, key: rosterKey(career, team) });
}

const brainsOf = (team: readonly Mutant[]) => team.map((m) => m.brains);
const bookFor = (career: Career, team: string, brains: readonly number[]) => ({
	team,
	seed: career.seed,
	size: career.size,
	tier: tierOf(career, team),
	brains
});

// ---------- schedules

/**
 * Everyone plays everyone once, home one week and away the next as far as that goes, so nobody has more than one more game
 * at home than away. With an odd number of teams, one has the week off.
 */
export function roundRobin(teams: readonly string[]): Fixture[][] {
	// they move around the first one, which is the week off if there is one
	return pairUp(teams.length % 2 ? [null, ...teams] : teams, (week, i) => (i || week) % 2 === 1);
}

/** As it was at first, with some teams hardly ever at home. Seasons played that way are filed in its order. */
const unevenRoundRobin = (teams: readonly string[]): Fixture[][] =>
	pairUp(teams.length % 2 ? [...teams, null] : teams, (week, i) => (week + i) % 2 === 1);

function pairUp(
	teams: readonly (string | null)[],
	atHome: (week: number, i: number) => boolean
): Fixture[][] {
	const t = [...teams];
	const n = t.length;
	const weeks: Fixture[][] = [];
	for (let week = 0; week < n - 1; week++) {
		const games: Fixture[] = [];
		for (let i = 0; i < n / 2; i++) {
			const a = t[i];
			const b = t[n - 1 - i];
			if (a && b) games.push(atHome(week, i) ? { home: a, away: b } : { home: b, away: a });
		}
		weeks.push(games);
		t.splice(1, 0, t.pop()!);
	}
	return weeks;
}

const scheduleFor = ({ evenFrom }: Career, year: number, teams: readonly string[]) =>
	(year < evenFrom ? unevenRoundRobin : roundRobin)(teams);

function orderOf(career: Career, id: LeagueId): string[] {
	const { seed, year, members } = career;
	return shuffle(members[id], randomFrom(hash(`${id}${seed}o${year}`)));
}

/** A season never opens with the player's week off. */
export function orderForPlayer(career: Career): string[] {
	const t = orderOf(career, career.league);
	const last = t.length - 1;
	if (t.length % 2 && t[last] === career.city) [t[last - 1], t[last]] = [t[last], t[last - 1]];
	return t;
}

// ---------- standings

const wonBy = ([home, away]: Pair<number>, g: Fixture) => (home > away ? g.home : g.away);
export { wonBy as winnerOf };

export function standings(season: Season, weeks = Infinity): Standing[] {
	const rows = new Map(
		season.teams.map((team): [string, Standing] => [
			team,
			{ team, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 }
		])
	);
	const beat = new Set<string>();
	season.schedule.slice(0, weeks).forEach((games, week) =>
		games.forEach((g, i) => {
			const score = season.scores[`${week}-${i}`];
			if (!score) return;
			const home = rows.get(g.home)!;
			const away = rows.get(g.away)!;
			home.pointsFor += score[0];
			home.pointsAgainst += score[1];
			away.pointsFor += score[1];
			away.pointsAgainst += score[0];
			const [winner, loser] = score[0] > score[1] ? [home, away] : [away, home];
			winner.wins++;
			loser.losses++;
			beat.add(`${winner.team}>${loser.team}`);
		})
	);
	const met = (a: Standing, b: Standing) => (beat.has(`${a.team}>${b.team}`) ? 1 : 0);
	return [...rows.values()].sort(
		(a, b) =>
			b.wins - b.losses - (a.wins - a.losses) ||
			b.wins - a.wins ||
			b.pointsFor - b.pointsAgainst - (a.pointsFor - a.pointsAgainst) ||
			met(b, a) - met(a, b) ||
			b.pointsFor - a.pointsFor ||
			(a.team < b.team ? -1 : 1)
	);
}

export const semifinals = (order: readonly string[]): Fixture[] => [
	{ home: order[0], away: order[3] },
	{ home: order[1], away: order[2] }
];

/** The team that finished higher is at home. */
export function finalOf(winners: readonly string[], order: readonly string[]): Fixture {
	const [home, away] = [...winners].sort((a, b) => order.indexOf(a) - order.indexOf(b));
	return { home, away };
}

export interface ScheduleRow {
	key: string;
	label: string;
	/** Null in a week off. */
	game: Fixture | null;
	score: Pair<number> | null;
}

/** One team's season, game by game. */
export function scheduleOf(season: Season, team: string): ScheduleRow[] {
	const rows: ScheduleRow[] = [];
	const add = (games: Fixture[], prefix: string, label: string, off: boolean) => {
		const i = games.findIndex((g) => g.home === team || g.away === team);
		if (i < 0 && !off) return;
		const key = `${prefix}-${i}`;
		rows.push({ key, label, game: games[i] ?? null, score: season.scores[key] ?? null });
	};
	season.schedule.forEach((games, week) => add(games, `${week}`, `Week ${week + 1}`, true));
	season.playoffs?.forEach((games, round) =>
		add(games, `p${round}`, round ? 'Final' : 'Semifinal', false)
	);
	return rows;
}

const CUP_ROUNDS = ['Cup, first round', 'Cup, second round', 'Cup final'];

/** The games for the Solar System Cup, up to the one that's next. */
export function cupSchedule({ cup, city, games }: Career): ScheduleRow[] {
	if (!cup) return [];
	return cup.opponents.slice(0, cup.round + 1).map((away, round) => ({
		key: 'c' + round,
		label: CUP_ROUNDS[round],
		game: { home: city, away },
		score: games['c' + round]?.score ?? null
	}));
}

/** How many weeks count for the standings. */
export function weeksDone({ phase, week }: Career): number {
	return phase === 'season' ? week : phase === 'new' ? 0 : Infinity;
}

/** What a team has played and has coming up this season, in its own league. */
export function gamesOf(career: Career, team: string): ScheduleRow[] {
	const season = seasonOf(career, leagueOf(career, team) ?? career.league);
	const running = career.phase === 'season' || career.phase === 'new';
	const rows = scheduleOf(running ? { ...season, playoffs: null } : season, team);
	return team === career.city ? [...rows, ...cupSchedule(career)] : rows;
}

/** Where a team stands at the moment. */
export function placeOf(career: Career, team: string): (Standing & { place: number }) | null {
	const id = leagueOf(career, team);
	if (!id) return null;
	const table = standings(seasonOf(career, id), weeksDone(career));
	const i = table.findIndex((s) => s.team === team);
	return { ...table[i], place: i + 1 };
}

// ---------- the leagues you aren't in

/** How likely a touchdown is somebody's first, second, ... of the game when it's scored. */
const SCORERS = [0.08, 0.4, 0.68, 0.84, 0.96, 1];

/** It was a lead of nine at first, however long there was to go. */
const OLD_MERCY = 9;

function settle(career: Career, id: LeagueId): Season {
	const { seed, year, form, threesFrom, reachFrom } = career;
	const random = randomFrom(hash(`${id}${seed}q${year}`));
	const threes = year >= threesFrom;
	const reach = year >= reachFrom;
	const first = threes ? TOUCHDOWN : 1;
	const play = (g: Fixture): Pair<number> => {
		const score: Pair<number> = [0, 0];
		const touchdowns: Pair<number[]> = [SCORERS.map(() => 0), SCORERS.map(() => 0)];
		for (let drive = 0; drive < DRIVES || score[0] === score[1]; drive++)
			for (const i of [1, 0] as const) {
				if (threes && !reach && !i && drive >= DRIVES - 1 && score[0] > score[1]) return score;
				const better = form[i ? g.away : g.home] - form[i ? g.home : g.away];
				const chance = 0.5 + better * 0.38 + (i ? 0 : 0.02);
				if (random() < Math.min(0.8, Math.max(0.1, chance))) {
					const u = random();
					const who = SCORERS.findIndex((v) => u < v);
					const before = touchdowns[i][who];
					score[i] += first + before;
					touchdowns[i][who] = before + 1;
				}
				if (reach) {
					const had: Pair<number> = [drive + 1 - i, drive + 1];
					if (isOutOfReach({ score, touchdowns, touchdown: first }, had)) return score;
				} else if (!i && Math.abs(score[0] - score[1]) >= OLD_MERCY) return score;
			}
		return score;
	};
	const teams = orderOf(career, id);
	const schedule = scheduleFor(career, year, teams);
	const scores: Season['scores'] = {};
	schedule.forEach((games, week) =>
		games.forEach((g, i) => {
			scores[`${week}-${i}`] = play(g);
		})
	);
	const season: Season = {
		league: id,
		teams,
		schedule,
		scores,
		playoffs: null,
		champion: null,
		runnerUp: null
	};
	const order = standings(season).map((s) => s.team);
	const semis = semifinals(order);
	const winners = semis.map((g, i) => wonBy((scores[`p0-${i}`] = play(g)), g));
	const final = finalOf(winners, order);
	season.playoffs = [semis, [final]];
	season.champion = wonBy((scores['p1-0'] = play(final)), final);
	season.runnerUp = season.champion === final.home ? final.away : final.home;
	return season;
}

export function seasonOf(career: Career, id: LeagueId = career.league): Season {
	if (id !== career.league) return once(career, 'season ' + id, () => settle(career, id));
	const { order, year, games, playoffs, champion, runnerUp } = career;
	return {
		league: id,
		teams: order,
		schedule: once(career, 'schedule ' + order.join(), () => scheduleFor(career, year, order)),
		scores: Object.fromEntries(Object.entries(games).map(([key, g]) => [key, g.score])),
		playoffs,
		champion,
		runnerUp
	};
}

// ---------- past seasons

const PLAYOFF_KEYS = ['p0-0', 'p0-1', 'p1-0'];
const keysOf = (schedule: Fixture[][]) => [
	...schedule.flatMap((games, week) => games.map((_, i) => `${week}-${i}`)),
	...PLAYOFF_KEYS
];

export function toPast(season: Season): PastLeague {
	const results = keysOf(season.schedule).map((key) => (season.scores[key] ?? []).join('-'));
	return {
		teams: [...season.teams],
		results: results.join(','),
		champion: season.champion!,
		runnerUp: season.runnerUp!
	};
}

export function fromPast(career: Career, past: PastSeason, id: LeagueId): Season {
	const { teams, results, champion, runnerUp } = past.leagues[id];
	const schedule = scheduleFor(career, past.year, teams);
	const keys = keysOf(schedule);
	const scores: Season['scores'] = {};
	results.split(',').forEach((score, i) => {
		if (score) scores[keys[i]] = score.split('-').map(Number) as Pair<number>;
	});
	const season: Season = {
		league: id,
		teams,
		schedule,
		scores,
		playoffs: null,
		champion,
		runnerUp
	};
	const order = standings(season).map((s) => s.team);
	season.playoffs = [semifinals(order), [finalOf([champion, runnerUp], order)]];
	return season;
}
