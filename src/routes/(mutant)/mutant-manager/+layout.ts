import { game } from '$lib/games/mutant-manager/state.svelte.js';

export async function load() {
	await game.refresh();
}
