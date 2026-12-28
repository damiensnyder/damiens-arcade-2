<script lang="ts">
	import '@fontsource-variable/archivo/standard.css';
	import '$lib/games/mutant-manager/ui/mutant.css';
	import Stage from '$lib/games/mutant-manager/ui/Stage.svelte';

	let { children } = $props();
</script>

<svelte:head>
	<title>Mutant Manager</title>
</svelte:head>

<Stage>{@render children()}</Stage>
