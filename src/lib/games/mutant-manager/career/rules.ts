// How a career goes on: a new one, the end of each week, the end of the season, and who moves up and down before the next.

import { PRICES, cents, payroll, swapCost, tenths, type Part, type TeamSize } from '../parts.js';
import { hash, randomFrom, shuffle, type Random } from '../random.js';
import {
	HOME_LEAGUE,
	LEAGUES,
	LEAGUE_IDS,
	PLANETS,
	capOf,
	feedersOf,
	type LeagueId
} from '../teams/leagues.js';
import { teamRoster } from '../teams/rosters.js';
import {
	careerCap,
	careerTier,
	finalOf,
	orderForPlayer,
	ownBook,
	seasonOf,
	semifinals,
	standings,
	toPast,
	winnerOf
} from './season.js';
import { teamLeaders } from './stats.js';
import type { Career, Fixture, NewsItem, PastSeason, SeasonSummary } from './types.js';

// ---------- a new career

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export interface NewCareer {
	city: string;
	league: LeagueId;
	size: TeamSize;
	isNew: boolean;
	seed?: number;
}

export function createCareer({ city, league, size, isNew, seed }: NewCareer): Career {
	seed ??= Math.floor(Math.random() * 1e9);
	const members = Object.fromEntries(
		LEAGUE_IDS.map((id) => [id, [...LEAGUES[id].teams]])
	) as Career['members'];
	const homes: Career['homes'] = { ...HOME_LEAGUE };
	for (const id of LEAGUE_IDS)
		if (!LEAGUES[id].tier) for (const team of members[id]) homes[team] = id;
	mixUp(members, homes, city, randomFrom(seed + 1));

	const form: Career['form'] = { [city]: 0.7 };
	for (const team of LEAGUE_IDS.flatMap((id) => members[id]))
		form[team] ??= 0.45 + randomFrom(hash(team + seed))() * 0.55;
	const { tier } = LEAGUES[league];
	const cap = capOf(tier, size);
	const mutants = teamRoster({ team: city, key: city + seed, size, tier, limit: cap * 0.95 });
	const now = Date.now();
	const career: Career = {
		id: newId(),
		name: null,
		openedAt: now,
		seed,
		city,
		size,
		league,
		year: 1,
		bank: tenths(cap * 0.2),
		mutants,
		startingBrains: mutants.map((m) => m.brains),
		members,
		homes,
		form,
		past: [],
		cups: 0,
		news: [],
		from: null,
		joiningBonus: 0,
		book: null,
		inUse: { O: null, D: null },
		matchup: null,
		isNew,
		...freshSeason()
	};
	return { ...career, order: orderForPlayer(career) };
}

/** Every career starts a little differently: some teams trade places with one from a league below. */
function mixUp(members: Career['members'], homes: Career['homes'], city: string, random: Random) {
	const pick = <T>(list: T[]): T | undefined => list[Math.floor(random() * list.length)];
	for (const id of LEAGUE_IDS) {
		if (LEAGUES[id].tier !== 1) continue;
		const feeder = pick(feedersOf(id))!;
		const down = pick(members[id].filter((t) => homes[t] === feeder && t !== city));
		const up = pick(members[feeder].filter((t) => t !== city));
		if (!down || !up || random() >= 0.7) continue;
		members[id][members[id].indexOf(down)] = up;
		members[feeder][members[feeder].indexOf(up)] = down;
	}
}

function freshSeason() {
	return {
		phase: 'season' as const,
		week: 0,
		order: [],
		games: {},
		plays: { O: [], D: [] },
		playoffs: null,
		finish: null,
		champion: null,
		runnerUp: null,
		cup: null,
		summary: null,
		byeSeen: null
	};
}

// ---------- the games of the week

export type KeyedFixture = Fixture & { key: string };

export function gamesNow(career: Career): KeyedFixture[] {
	const { phase, week, playoffs, cup, city } = career;
	if (phase === 'season')
		return (seasonOf(career).schedule[week] ?? []).map((g, i) => ({ ...g, key: `${week}-${i}` }));
	if (phase === 'playoffs') {
		const round = playoffs!.length - 1;
		return playoffs![round].map((g, i) => ({ ...g, key: `p${round}-${i}` }));
	}
	if (phase === 'cup')
		return [{ home: city, away: cup!.opponents[cup!.round], key: 'c' + cup!.round }];
	return [];
}

export function gameNow(career: Career): KeyedFixture | null {
	return gamesNow(career).find((g) => g.home === career.city || g.away === career.city) ?? null;
}

export function opponentNow(career: Career): string | null {
	const g = gameNow(career);
	return g && (g.home === career.city ? g.away : g.home);
}

/** Every game of the season up to now, the playoffs and the cup included. */
export function allGames(career: Career): KeyedFixture[] {
	const { schedule } = seasonOf(career);
	const weeks = career.phase === 'season' ? schedule.slice(0, career.week) : schedule;
	return [
		...weeks.flatMap((games, week) => games.map((g, i) => ({ ...g, key: `${week}-${i}` }))),
		...(career.playoffs ?? []).flatMap((games, round) =>
			games.map((g, i) => ({ ...g, key: `p${round}-${i}` }))
		),
		...(career.cup?.opponents ?? []).map((away, round) => ({
			home: career.city,
			away,
			key: 'c' + round
		}))
	];
}

// ---------- money

export const weeksOf = (career: Career) => seasonOf(career).schedule.length;
export const payOf = (career: Career) => payroll(career.mutants);
/** What the league pays each week, and what the team costs. */
export const weeklyShare = (career: Career) => cents(careerCap(career) / weeksOf(career));
export const weeklyCost = (career: Career) => cents(payOf(career) / weeksOf(career));
export const overCap = (career: Career) => Math.max(0, cents(payOf(career) - careerCap(career)));
const WIN_BONUS = 0.04;

/** Why a man can't have a part, or null if he can. Going down a level is always fine. */
export function swapProblem(career: Career, man: number, part: Part, level: number): string | null {
	const now = career.mutants[man][part];
	if (level < now) return null;
	const pay = cents(payOf(career) + PRICES[level] - PRICES[now]);
	if (pay > careerCap(career)) return 'Over the service cap';
	return swapCost(now, level) > career.bank ? 'Not enough money' : null;
}

/** Swaps one part for another, for money now and more or less to pay each week. */
export function swapPart(career: Career, man: number, part: Part, level: number): Career {
	const mutants = career.mutants.map((m, i) => (i === man ? { ...m, [part]: level } : m));
	const cost = swapCost(career.mutants[man][part], level);
	return { ...career, mutants, bank: cents(career.bank - cost) };
}

// ---------- once every game of the week is in

export function finishRound(career: Career): Career {
	const cap = careerCap(career);
	const mine = gameNow(career);
	const played = mine && career.games[mine.key];
	const won = !!played && winnerOf(played.score, mine) === career.city;

	if (career.phase === 'season') {
		const bank = cents(
			career.bank + weeklyShare(career) - weeklyCost(career) + (won ? cap * WIN_BONUS : 0)
		);
		const next = { ...career, bank, week: career.week + 1 };
		if (next.week < weeksOf(career)) return next;
		const finish = standings(seasonOf(career)).map((s) => s.team);
		return { ...next, phase: 'playoffs', finish, playoffs: [semifinals(finish)] };
	}

	if (career.phase === 'playoffs') {
		const games = gamesNow(career);
		const winners = games.map((g) => winnerOf(career.games[g.key].score, g));
		if (games.length > 1) {
			const final = finalOf(winners, career.finish!);
			return { ...career, playoffs: [...career.playoffs!, [final]] };
		}
		const [champion] = winners;
		const runnerUp = champion === games[0].home ? games[0].away : games[0].home;
		const next = { ...career, champion, runnerUp };
		if (LEAGUES[career.league].above || champion !== career.city) return closeSeason(next);
		const random = randomFrom(career.seed + career.year);
		const opponents = shuffle(PLANETS, random).slice(0, 3);
		return { ...next, phase: 'cup', cup: { round: 0, opponents, won: false } };
	}

	if (career.phase === 'cup') {
		const cup = career.cup!;
		if (!won) return closeSeason(career);
		if (cup.round < cup.opponents.length - 1)
			return { ...career, cup: { ...cup, round: cup.round + 1 } };
		return closeSeason({ ...career, cups: career.cups + 1, cup: { ...cup, won: true } });
	}
	return career;
}

// ---------- the end of a season

/** Teams sometimes turn an invitation down, and Beijing always does. */
const PLAYOFF_TEAMS = 4;
const CUP_PRIZE = 1000;

function closeSeason(career: Career): Career {
	const { city, league, seed, year, champion, cup, size } = career;
	const season = seasonOf(career);
	const table = standings(season);
	const index = table.findIndex((s) => s.team === city);
	const cap = careerCap(career);
	const isChampion = champion === city;
	const playoffs = index < PLAYOFF_TEAMS;
	const relegated = feedersOf(league).length;

	const prizes: SeasonSummary['prizes'] = [];
	if (playoffs) prizes.push({ name: 'Playoffs', amount: tenths(cap * 0.1) });
	if (isChampion) prizes.push({ name: 'Champions', amount: tenths(cap * 0.25) });
	if (cup?.won) prizes.push({ name: 'Solar System Cup', amount: tenths((CUP_PRIZE * size) / 9) });

	// the champion is asked first, and then the next one, until somebody wants to move up
	const { above } = LEAGUES[league];
	const declined: string[] = [];
	let invitation: LeagueId | null = null;
	if (above && playoffs) {
		const random = randomFrom(seed + year * 31);
		for (const team of championFirst(
			champion!,
			table.map((s) => s.team)
		).slice(0, PLAYOFF_TEAMS)) {
			if (team === city) {
				invitation = above;
				break;
			}
			if (random() >= (team === 'Beijing' ? 1 : 0.35)) break;
			declined.push(team);
		}
	}
	const result = {
		place: index + 1,
		of: table.length,
		wins: table[index].wins,
		losses: table[index].losses,
		champion: isChampion
	};
	const summary: SeasonSummary = {
		...result,
		playoffs,
		relegated: relegated > 0 && index >= table.length - relegated && !isChampion,
		invitation,
		declined,
		prizes
	};
	const past: PastSeason = {
		...result,
		year,
		league,
		cup: cup && (cup.won ? 'won' : 'lost'),
		leagues: Object.fromEntries(
			LEAGUE_IDS.map((id) => [id, toPast(seasonOf(career, id))])
		) as PastSeason['leagues'],
		leaders: teamLeaders(career, season.teams),
		teamLeaders: Object.fromEntries(season.teams.map((t) => [t, teamLeaders(career, [t])]))
	};
	return {
		...career,
		phase: 'over',
		bank: cents(career.bank + prizes.reduce((sum, p) => sum + p.amount, 0)),
		summary,
		past: [...career.past, past]
	};
}

const championFirst = (champion: string, order: readonly string[]) => [
	champion,
	...order.filter((t) => t !== champion)
];

// ---------- who goes up and who goes down, everywhere

/** No league may have fewer teams than this. It borrows one from the biggest league beside it. */
const SMALLEST = 8;

export function newSeason(career: Career, accepts: boolean): Career {
	const { city, league, summary, seed, year } = career;
	const random = randomFrom(seed + year * 97);
	const members = Object.fromEntries(
		LEAGUE_IDS.map((id) => [id, [...career.members[id]]])
	) as Career['members'];
	const homes = { ...career.homes };
	const form = { ...career.form };
	const news: NewsItem[] = [];
	const order = Object.fromEntries(
		LEAGUE_IDS.map((id) => {
			const season = seasonOf(career, id);
			const teams = standings(season).map((s) => s.team);
			return [id, championFirst(season.champion!, teams)];
		})
	) as Record<LeagueId, string[]>;

	const moves: { team: string; from: LeagueId; to: LeagueId }[] = [];
	for (const id of LEAGUE_IDS) {
		const goingUp: typeof moves = [];
		for (const feeder of feedersOf(id)) {
			const team = order[feeder].find((team) => {
				const invited = summary!.invitation === id;
				if (team === city) {
					if (invited && accepts) return true;
					if (invited) news.push({ team, kind: 'declined', league: id });
					return false;
				}
				if (feeder === league && invited && accepts) return false;
				const declines =
					(feeder === league && summary!.declined.includes(team)) ||
					team === 'Beijing' ||
					(feeder !== league && random() < 0.3);
				if (declines) news.push({ team, kind: 'declined', league: id });
				return !declines;
			});
			if (team) goingUp.push({ team, from: feeder, to: id });
		}
		moves.push(...goingUp);
		for (const team of goingUp.length ? order[id].slice(-goingUp.length) : []) {
			const home = homes[team];
			const to = LEAGUES[id].above ? home : LEAGUES[home].above!;
			moves.push({ team, from: id, to });
		}
	}

	let playerLeague = league;
	const move = (team: string, from: LeagueId, to: LeagueId) => {
		members[from] = members[from].filter((t) => t !== team);
		members[to].push(team);
	};
	for (const { team, from, to } of moves) {
		if (members[from].includes(team)) move(team, from, to);
		const up = LEAGUES[to].tier > LEAGUES[from].tier;
		news.push({ team, kind: up ? 'up' : 'down', league: to });
		form[team] = up ? Math.max(0.45, form[team] - 0.3) : Math.min(1, form[team] + 0.2);
		if (team === city) playerLeague = to;
	}
	for (const id of LEAGUE_IDS) {
		const { tier, above } = LEAGUES[id];
		const beside = LEAGUE_IDS.filter(
			(k) => k !== id && LEAGUES[k].tier === tier && LEAGUES[k].above === above
		);
		while (members[id].length < SMALLEST) {
			const biggest = beside.sort((a, b) => members[b].length - members[a].length)[0];
			if (!biggest || members[biggest].length <= SMALLEST) break;
			const others = members[biggest].filter((t) => t !== city);
			const team = others[Math.floor(random() * others.length)];
			move(team, biggest, id);
			if (!tier) homes[team] = id;
			news.push({ team, kind: 'switched', league: id });
		}
	}
	for (const team in form)
		form[team] = Math.max(0.2, Math.min(1, form[team] + (random() - 0.5) * 0.3));

	const next: Career = {
		...career,
		...freshSeason(),
		phase: 'new',
		year: year + 1,
		league: playerLeague,
		members,
		homes,
		form,
		news,
		from: league,
		matchup: career.matchup && { ...career.matchup, squadBook: null }
	};
	const movedUp = careerTier(next) > careerTier(career);
	next.joiningBonus = movedUp ? tenths(careerCap(next) * 0.6) : 0;
	next.bank = cents(next.bank + next.joiningBonus);
	// a team's own playbook is made for its league. Yours comes along as it is
	if (careerTier(next) !== careerTier(career)) next.book ??= ownBook(career, city);
	next.order = orderForPlayer(next);
	return next;
}

export const startSeason = (career: Career): Career => ({ ...career, phase: 'season' });
