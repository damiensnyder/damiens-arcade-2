// A career: one city's team, season after season. It is plain data, saved and exported as it stands. Whatever its number
// already decides (the other teams' players and playbooks, the other leagues' seasons) is worked out again when needed.
// The rules never change a career. They hand back a new one, sharing what stayed the same.

import type { Mutant, TeamSize } from '../parts.js';
import type { Book, Side } from '../plays/model.js';
import type { Box } from '../sim/box.js';
import type { Pair } from '../sim/game.js';
import type { LeagueId, Tier } from '../teams/leagues.js';

export interface Fixture {
	home: string;
	away: string;
}

/** `new` is before the first week, while changes to the leagues are shown, and `over` is after the last game. */
export type Phase = 'new' | 'season' | 'playoffs' | 'cup' | 'over';

export interface PlayedGame {
	score: Pair<number>;
	box: Pair<Box>;
	/** Points each drive came to. */
	drives: Pair<number[]>;
	/** Every snap, for the replay (career/tape.ts). */
	tape: string;
	/** Which version of the simulator it was played with (ENGINE). The first one didn't write it down. */
	engine?: number;
	/** Both teams' levels at the time, as digits. */
	levels: Pair<string>;
}

export type Leader = { name: string; team: string; value: number } | null;

/** A finished season of one league. The standings and playoffs follow from the results. */
export interface PastLeague {
	teams: string[];
	/** Scores in the order the games were scheduled, as "home-away". */
	results: string;
	champion: string;
	runnerUp: string;
}

export interface PastSeason {
	year: number;
	league: LeagueId;
	place: number;
	of: number;
	wins: number;
	losses: number;
	champion: boolean;
	cup: 'won' | 'lost' | null;
	leagues: Record<LeagueId, PastLeague>;
	/** The best in the league, and on each team in it, in the order of LEADERS. */
	leaders: Leader[];
	teamLeaders: Record<string, Leader[]>;
}

export interface SeasonSummary {
	place: number;
	of: number;
	wins: number;
	losses: number;
	champion: boolean;
	playoffs: boolean;
	relegated: boolean;
	/** The league that asked the team to join. */
	invitation: LeagueId | null;
	/** Who turned it down first. */
	declined: string[];
	prizes: { name: string; amount: number }[];
}

export interface NewsItem {
	team: string;
	kind: 'up' | 'down' | 'declined' | 'switched';
	league: LeagueId;
}

export interface Cup {
	/** From 0. */
	round: number;
	opponents: string[];
	won: boolean;
}

/** The last matchup set up in practice, which it opens with again. */
export interface Matchup {
	/** The side of the ball your team was on. */
	side: Side;
	squad: string;
	/** The playbook the squad ran, if it wasn't your team's own. */
	squadBook: string | null;
	tier: Tier;
}

export interface Career {
	id: string;
	/** What the player calls the save. */
	name: string | null;
	openedAt: number;
	seed: number;
	city: string;
	size: TeamSize;
	league: LeagueId;
	/** From 1. */
	year: number;
	phase: Phase;
	/** From 0. */
	week: number;
	/** Millions. */
	bank: number;
	/** The last ten results, the latest at the end: 1 for a win, 0 for a loss. */
	recent: string;
	mutants: Mutant[];
	/** What the team's own playbook was made for. */
	startingBrains: number[];
	/** Who is in each league, and where each team drops back to. */
	members: Record<LeagueId, string[]>;
	homes: Record<string, LeagueId>;
	/** How good each team is at the moment, from 0 to 1. */
	form: Record<string, number>;

	/** The first year whose schedules have everybody at home as often as away. Before, they were made another way. */
	evenFrom: number;
	/** The first year whose touchdowns start at 3 points in the leagues that are settled without playing. */
	threesFrom: number;
	/** And the first in which those leagues go by the mercy rule as it is now. */
	reachFrom: number;
	/** The year whose mutants the other teams still have. Before, they had new ones every year. */
	keptFrom: number;
	/** The league's teams in the order the schedule is made from. */
	order: string[];
	/** This season's games: "week-number", "p<round>-number" in the playoffs, "c<round>" in the cup. */
	games: Record<string, PlayedGame>;
	/** The plays the tapes point to, as text. */
	plays: Record<Side, string[]>;
	playoffs: Fixture[][] | null;
	/** What this season's games in the playoffs and the cup have paid, in millions. */
	playoffPay: number;
	/** The standings after the last week, best first. */
	finish: string[] | null;
	champion: string | null;
	runnerUp: string | null;
	cup: Cup | null;
	summary: SeasonSummary | null;

	past: PastSeason[];
	cups: number;
	news: NewsItem[];
	/** The league it was in last season. */
	from: LeagueId | null;
	joiningBonus: number;

	/** The team's own playbook, once it's been changed. */
	book: Book | null;
	/** The playbook used on each side of the ball, if it isn't the team's own. */
	inUse: Record<Side, string | null>;
	matchup: Matchup | null;

	/** Hasn't been past the introduction. */
	isNew: boolean;
	/** The last week off that the player moved on from. */
	byeSeen: number | null;
}

export const calendarYear = (year: number) => 2100 + year;
