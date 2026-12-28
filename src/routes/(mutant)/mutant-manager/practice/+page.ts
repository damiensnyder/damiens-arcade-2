import { TEAM_SIZES, type TeamSize } from '$lib/games/mutant-manager/parts.js';
import { shelfFor } from '$lib/games/mutant-manager/shelf.svelte.js';
import { game } from '$lib/games/mutant-manager/state.svelte.js';

export async function load({ url }) {
	const asked = Number(url.searchParams.get('players')) as TeamSize;
	const size = TEAM_SIZES.includes(asked) ? asked : 9;
	const [shelf, careers] = await Promise.all([shelfFor(size), game.careersOf(size)]);
	return { shelf, careers };
}
