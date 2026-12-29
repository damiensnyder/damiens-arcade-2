// A team's money: what it earns, what its parts cost, and the accounts of the season. All of it is in millions.

import { PRICES, payroll, swapCost, tenths, dollars, type Part } from '../parts.js';
import { careerCap, seasonOf } from './season.js';
import type { Account, Career, Fixture } from './types.js';

/** Of the league's cap. */
export const STARTING_FUNDS = 0.1;
export const TITLE_PRIZE = 0.5;
export const JOINING_BONUS = 0.1;

// ---------- what the team costs

export const weeksOf = (career: Career) => seasonOf(career).schedule.length;
export const payOf = (career: Career) => payroll(career.mutants);
/** One of `n` equal parts of an amount, counted from 0. All of them together come to exactly that amount. */
const share = (total: number, i: number, n: number) =>
	dollars(dollars((total * (i + 1)) / n) - dollars((total * i) / n));

const gamesOf = (career: Career) => career.order.length - 1;
/** A year of service is paid in equal parts, one with each game of the season. */
export function gameCost(career: Career): number {
	const { city, week } = career;
	const weeks = seasonOf(career).schedule.slice(0, week);
	const played = weeks.filter((games) => games.some((g) => g.home === city || g.away === city));
	return share(payOf(career), played.length, gamesOf(career));
}
export const overCap = (career: Career) => Math.max(0, dollars(payOf(career) - careerCap(career)));

/** Why a man can't have a part, or null if he can. Going down a level is always fine. */
export function swapProblem(career: Career, man: number, part: Part, level: number): string | null {
	const now = career.mutants[man][part];
	if (level < now) return null;
	const pay = dollars(payOf(career) + PRICES[level] - PRICES[now]);
	if (pay > careerCap(career)) return 'Over the service cap';
	// judged by what's on the screen, so a part is never out of reach at a price that looks the same as the funds
	return tenths(swapCost(now, level)) > tenths(career.bank) ? 'Not enough money' : null;
}

/** Swaps one part for another, for money now and more or less to pay each week. */
export function swapPart(career: Career, man: number, part: Part, level: number): Career {
	const mutants = career.mutants.map((m, i) => (i === man ? { ...m, [part]: level } : m));
	const cost = swapCost(career.mutants[man][part], level);
	return { ...career, mutants, bank: dollars(career.bank - cost) };
}

// ---------- what it earns

const RECENT = 10;
/** A game that a new team hasn't played yet counts as this much of a win. */
const UNPLAYED = 0.3;

/** How many of its last ten games the team won, from 0 to 1. */
export function winRate({ recent }: Career): number {
	const wins = [...recent].filter((r) => r === '1').length;
	return (wins + (RECENT - recent.length) * UNPLAYED) / RECENT;
}

export const withResult = (recent: string, won: boolean) => (recent + +won).slice(-RECENT);

/** Half of the cap comes in evenly over the weeks of the season. */
export const weeklyShare = (career: Career) =>
	share(careerCap(career) / 2, career.week, weeksOf(career));

/** What the team is paid for a game, more after winning and most of all at home. The cup pays like the playoffs. */
export function gamePay(career: Career, game: Fixture): number {
	const cap = careerCap(career);
	const base = career.phase === 'season' ? cap / gamesOf(career) / 2 : cap / 5;
	return dollars(base * (1 + winRate(career) * (game.home === career.city ? 1 : 0.5)));
}

// ---------- the accounts

/** The first line of a season, with what the team starts it with. */
export const openAccounts = (bank: number, bonus = 0): Account[] => [
	{ key: 'start', league: 0, game: 0, service: 0, prize: bonus, funds: bank }
];

type Entry = Pick<Account, 'key'> & Partial<Omit<Account, 'funds'>>;

export function enter(career: Career, entry: Entry): Career {
	const line = { league: 0, game: 0, service: 0, prize: 0, ...entry };
	const bank = dollars(career.bank + line.league + line.game + line.prize - line.service);
	return { ...career, bank, accounts: [...career.accounts, { ...line, funds: bank }] };
}

/** Pays for a week of the season, or a game after it. `game` is the team's own, if it has one. */
export function settleUp(career: Career, key: string, game: Fixture | null, won: boolean): Career {
	const season = career.phase === 'season';
	if (!season && !game) return career;
	const next = enter(career, {
		key,
		league: season ? weeklyShare(career) : 0,
		service: season && game ? gameCost(career) : 0,
		game: game ? gamePay(career, game) : 0
	});
	return game ? { ...next, recent: withResult(career.recent, won) } : next;
}

/** What went into parts, or came out of them, before each line of the accounts, and since the last one. */
export function partsBought({ accounts, bank }: Career): number[] {
	const before = accounts.map((a, i) =>
		i ? dollars(accounts[i - 1].funds + a.league + a.game + a.prize - a.service - a.funds) : 0
	);
	return [...before, dollars((accounts.at(-1)?.funds ?? bank) - bank)];
}
