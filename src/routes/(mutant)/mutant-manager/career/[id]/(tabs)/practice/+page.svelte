<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Practice } from '$lib/games/mutant-manager/practice/practice.svelte.js';
	import PracticeScreen from '$lib/games/mutant-manager/practice/PracticeScreen.svelte';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import MackBand from '$lib/games/mutant-manager/ui/parts/MackBand.svelte';

	const career = game.career!;
	const practice = new Practice(game.shelf!, [career], career);
	/** The first time, as part of Mack's lesson. */
	const isLesson = $derived(page.url.searchParams.has('intro'));
</script>

<PracticeScreen {practice} field={game.settings.field} />
{#if isLesson && practice.view !== 'setup'}
	<MackBand
		top={64}
		text="Nice job! Now let’s get into play design. Each player has a “script” on each play. That script is made up of steps like passing, taking a handoff, blocking, or running a route. If you select any of our team’s existing plays, you can click on a player to see their current script. Or if you’re feeling bold, you can try designing some new plays for the team."
		ondone={() =>
			goto(`/mutant-manager/career/${career.id}/lesson?season`, { replaceState: true })}
	/>
{/if}
