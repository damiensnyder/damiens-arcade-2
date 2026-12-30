<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { canReplay } from '$lib/games/mutant-manager/career/games.js';
	import { allGames, gamesNow } from '$lib/games/mutant-manager/career/rules.js';
	import { Replay } from '$lib/games/mutant-manager/match/replay.svelte.js';
	import ReplayScreen from '$lib/games/mutant-manager/match/ReplayScreen.svelte';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';

	const career = game.career!;
	const key = page.params.game!;
	const back = `/mutant-manager/career/${career.id}/schedule?game=${key}`;
	const fixture = [...allGames(career), ...gamesNow(career)].find((g) => g.key === key);
	const replay = fixture && canReplay(career.games[key]) ? new Replay(career, fixture) : null;

	if (!replay) void goto(back, { replaceState: true });
	$effect(() => () => replay?.stop());
</script>

{#if replay}
	<ReplayScreen {replay} view={game.settings.field} {back} onback={() => goto(back)} />
{/if}
