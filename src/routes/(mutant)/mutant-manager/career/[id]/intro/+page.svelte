<script lang="ts">
	import { goto } from '$app/navigation';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import MackSays from '$lib/games/mutant-manager/ui/parts/MackSays.svelte';
	import MutantLane from '$lib/games/mutant-manager/ui/parts/MutantLane.svelte';
	import TopBar from '$lib/games/mutant-manager/ui/parts/TopBar.svelte';

	const career = $derived(game.career!);
	const base = $derived(`/mutant-manager/career/${career.id}`);

	async function go(to: string) {
		game.skipIntro();
		await goto(base + to);
	}
</script>

<TopBar back="/mutant-manager" />
<MutantLane team={career.city} mutants={career.mutants} top={64} height={400} />
<MackSays top={464} height={226}>
	<p>
		Hey Coach. I’m Mack, your assistant. I’ll be helping you run the day-to-day of this team. It
		looks like this is your first season of mutant football. Do you want me to show you the ropes?
	</p>
</MackSays>
<div class="choice">
	<button class="yes" onclick={() => go('/lesson')}>Sure</button>
	<button class="no" onclick={() => go('')}>Nah, I got this</button>
</div>
