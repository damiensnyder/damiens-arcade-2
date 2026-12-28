<script lang="ts">
	import { goto } from '$app/navigation';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import CareerBar from '$lib/games/mutant-manager/ui/parts/CareerBar.svelte';

	let { children } = $props();

	// the last games can finish while the player looks at something else
	let phase = game.career?.phase;
	$effect(() => {
		const { career } = game;
		if (career?.phase === 'over' && phase !== 'over') void goto(game.pathFor(career));
		phase = career?.phase;
	});
</script>

{#if game.career}
	<CareerBar career={game.career} />
	{@render children()}
{/if}
