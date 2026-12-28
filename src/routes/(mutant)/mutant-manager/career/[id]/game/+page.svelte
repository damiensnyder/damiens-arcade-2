<script lang="ts">
	import { goto } from '$app/navigation';
	import MatchScreen from '$lib/games/mutant-manager/match/MatchScreen.svelte';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';

	const base = `/mutant-manager/career/${game.career!.id}`;
	const match = game.play();
	const key = game.session?.key;

	// nothing to play: a week off, or the game is over
	if (!match) void goto(base, { replaceState: true });
</script>

{#if match}
	<MatchScreen
		{match}
		view={game.settings.field}
		oncontinue={() => goto(game.afterGame(key!), { replaceState: true })}
	>
		{#snippet actions()}
			{#if match.phase !== 'final'}
				{#if !match.finishing}
					<button onclick={() => match.finish()}>Let Mack coach the rest</button>
				{/if}
				<a href="{base}/week">Leave for now</a>
			{/if}
		{/snippet}
	</MatchScreen>
{/if}
