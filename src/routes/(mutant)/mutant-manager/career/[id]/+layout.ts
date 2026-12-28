import { redirect } from '@sveltejs/kit';
import { game } from '$lib/games/mutant-manager/state.svelte.js';

export async function load({ params }) {
	if (!(await game.open(params.id))) redirect(307, '/mutant-manager/load');
}
