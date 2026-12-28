<script lang="ts">
	import { goto } from '$app/navigation';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import ImportPage from '$lib/games/mutant-manager/ui/parts/ImportPage.svelte';
	import TopBar from '$lib/games/mutant-manager/ui/parts/TopBar.svelte';

	async function add(text: string) {
		await game.import(text);
		await goto('/mutant-manager/load', { replaceState: true });
	}
</script>

<TopBar title="Import a career" back="/mutant-manager/load" />
<ImportPage what="career" onimport={add} />
