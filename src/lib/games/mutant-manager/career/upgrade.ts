// Careers saved by earlier versions of the game.

import { gameNow } from './rules.js';
import { withResult } from './finances.js';
import { cupSchedule, fromPast, orderForPlayer, scheduleOf, seasonOf } from './season.js';
import type { Career } from './types.js';

type Added = 'evenFrom' | 'threesFrom' | 'reachFrom' | 'keptFrom' | 'recent' | 'playoffPay';
export type SavedCareer = Omit<Career, Added> & Partial<Pick<Career, Added>>;

/** Adds what a career didn't have yet when it was saved. Its money stays as it was. */
export function upgradeCareer(saved: SavedCareer): Career {
	const {
		evenFrom,
		threesFrom,
		reachFrom,
		keptFrom,
		recent,
		playoffPay,
		phase,
		week,
		games,
		year
	} = saved;
	const begun =
		phase !== 'new' && (phase !== 'season' || week > 0 || Object.keys(games).length > 0);
	/** Whatever isn't written down was another way until now. A season goes on as it began. */
	const next = begun ? year + 1 : year;
	const career: Career = {
		...saved,
		evenFrom: evenFrom ?? next,
		threesFrom: threesFrom ?? next,
		reachFrom: reachFrom ?? next,
		keptFrom: keptFrom ?? year,
		recent: recent ?? '',
		playoffPay: playoffPay ?? 0
	};
	if (evenFrom === undefined && !begun) career.order = orderForPlayer(career);
	return recent === undefined ? { ...career, recent: recentOf(career) } : career;
}

/** The last results, from the seasons as they were filed. */
function recentOf(career: Career): string {
	const { city, past } = career;
	let recent = '';
	const add = (season: ReturnType<typeof seasonOf>, skip?: string) => {
		for (const { key, game, score } of scheduleOf(season, city))
			if (game && score && key !== skip)
				recent = withResult(
					recent,
					score[game.home === city ? 0 : 1] > score[game.home === city ? 1 : 0]
				);
	};
	for (const season of past.slice(-2)) {
		// this season has been filed already once it's over
		if (career.phase === 'over' && season === past.at(-1)) continue;
		add(fromPast(career, season, season.league));
		// which games of a cup were won isn't filed, only how it ended
		if (season.cup) recent = withResult(recent, season.cup === 'won');
	}
	const now = career.phase === 'over' ? undefined : gameNow(career)?.key;
	add(seasonOf(career), now);
	for (const { key, score } of cupSchedule(career))
		if (score && key !== now) recent = withResult(recent, score[0] > score[1]);
	return recent;
}
