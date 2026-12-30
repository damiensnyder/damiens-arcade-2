// A team's money: what it earns and what its parts cost. All of it is in millions.

import { PRICES, payroll, swapCost, tenths, type Part } from '../parts.js';
import { careerCap, seasonOf } from './season.js';
import type { Career, Fixture } from './types.js';

/** Of the league's cap. */
export const STARTING_FUNDS = 0.1;
export const TITLE_PRIZE = 0.5;
export const JOINING_BONUS = 0.1;

// ---------- what the team costs

export const weeksOf = (career: Career) => seasonOf(career).schedule.length;
export const payOf = (career: Career) => payroll(career.mutants);
export const overCap = (career: Career) => Math.max(0, payOf(career) - careerCap(career));

const gamesOf = (career: Career) => career.order.length - 1;
/** A year of service is paid in equal parts, one with each game of the season. */
export const gameCost = (career: Career) => payOf(career) / gamesOf(career);

/** Why a man can't have a part, or null if he can. Going down a level is always fine. */
export function swapProblem(career: Career, man: number, part: Part, level: number): string | null {
	const now = career.mutants[man][part];
	if (level < now) return null;
	if (overCap(swapPart(career, man, part, level))) return 'Over the service cap';
	// what looks affordable is, even if the funds end up a little below nothing
	return tenths(swapCost(now, level)) > tenths(career.bank) ? 'Not enough money' : null;
}

/** Swaps one part for another, for money now and more or less to pay each week. */
export function swapPart(career: Career, man: number, part: Part, level: number): Career {
	const mutants = career.mutants.map((m, i) => (i === man ? { ...m, [part]: level } : m));
	const cost = swapCost(career.mutants[man][part], level);
	return { ...career, mutants, bank: career.bank - cost };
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
export const weeklyShare = (career: Career) => careerCap(career) / weeksOf(career) / 2;

/** What the team is paid for a game, more after winning and most of all at home. The cup pays like the playoffs. */
export function gamePay(career: Career, game: Fixture): number {
	const cap = careerCap(career);
	const base = career.phase === 'season' ? cap / gamesOf(career) / 2 : cap / 5;
	return base * (1 + winRate(career) * (game.home === career.city ? 1 : 0.5));
}

/** Pays for a week of the season, or a game after it. `game` is the team's own, if it has one. */
export function settleUp(career: Career, game: Fixture | null, won: boolean): Career {
	const season = career.phase === 'season';
	const week = season ? weeklyShare(career) : 0;
	if (!game) return { ...career, bank: career.bank + week };
	const pay = gamePay(career, game);
	const cost = season ? gameCost(career) : 0;
	return {
		...career,
		bank: career.bank + week + pay - cost,
		playoffPay: career.playoffPay + (season ? 0 : pay),
		recent: withResult(career.recent, won)
	};
}
