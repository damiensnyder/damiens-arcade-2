// Season totals and league leaders, from the box scores.

import { blankBox, statOf, type Box, type Stat } from '../sim/box.js';
import { tenths } from '../parts.js';
import { allGames } from './rules.js';
import { squadOf } from './season.js';
import type { Career, Leader } from './types.js';

/** Past seasons keep their leaders in this order. */
export const LEADERS: readonly { stat: Stat; name: string }[] = [
	{ stat: 'passYards', name: 'Passing yards' },
	{ stat: 'catchYards', name: 'Receiving yards' },
	{ stat: 'runYards', name: 'Rushing yards' },
	{ stat: 'tackles', name: 'Tackles' },
	{ stat: 'points', name: 'Points' }
];

/** But rushing is shown before receiving. These are places in LEADERS. */
export const LEADERS_SHOWN = [0, 2, 1, 3, 4];

export interface TeamTotals {
	games: number;
	box: Box;
}

const totals = new WeakMap<Career['games'], { at: string; teams: Map<string, TeamTotals> }>();

/** What every man in the league has done this season, by team. Counts the finished weeks. */
export function seasonTotals(career: Career): Map<string, TeamTotals> {
	const at = career.phase + career.week;
	const kept = totals.get(career.games);
	if (kept?.at === at) return kept.teams;
	const teams = new Map<string, TeamTotals>();
	for (const g of allGames(career)) {
		const played = career.games[g.key];
		if (!played) continue;
		[g.home, g.away].forEach((team, i) => {
			let t = teams.get(team);
			if (!t) teams.set(team, (t = { games: 0, box: blankBox(career.size) }));
			t.games++;
			played.box[i].forEach((line, man) =>
				line.forEach((v, stat) => {
					t.box[man][stat] += v;
				})
			);
		});
	}
	totals.set(career.games, { at, teams });
	return teams;
}

/** The best of some teams at each of LEADERS. */
export function teamLeaders(career: Career, teams: readonly string[]): Leader[] {
	const all = seasonTotals(career);
	return LEADERS.map(({ stat }) => {
		let best: { team: string; man: number; value: number } | null = null;
		for (const team of teams)
			for (const [man, line] of all.get(team)?.box.entries() ?? []) {
				const value = tenths(statOf(line, stat));
				if (value > (best?.value ?? 0)) best = { team, man, value };
			}
		if (!best) return null;
		const { team, man, value } = best;
		return { name: squadOf(career, team)[man].name, team, value };
	});
}
