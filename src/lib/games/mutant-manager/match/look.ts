import type { FieldLook } from '../field/scene.js';
import type { Levels } from '../parts.js';
import { HOME, other, type Pair, type Team } from '../sim/game.js';
import { kitsFor } from '../ui/colors.js';

/** What a game looks like. The home team is the first of the two, and `first` is the one whose men come first. */
export function gameLook(
	teams: Pair<{ name: string; mutants: readonly Levels[] }>,
	first: Team = HOME,
	away = teams[1].name
): FieldLook {
	const kits = kitsFor(teams[0].name, away);
	const looks = [
		{ kit: kits.home, men: teams[0].mutants },
		{ kit: kits.away, men: teams[1].mutants }
	] as const;
	return {
		teams: [looks[first], looks[other(first)]],
		place: teams[0].name,
		endZone: kits.home.endZone
	};
}
