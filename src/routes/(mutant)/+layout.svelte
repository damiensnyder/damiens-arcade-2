<script lang="ts">
	import { onDestroy } from 'svelte';
	import '@fontsource-variable/archivo/standard.css';
	import '$lib/games/mutant-manager/ui/mutant.css';
	import { dropFields } from '$lib/games/mutant-manager/field/ready.js';
	import Stage from '$lib/games/mutant-manager/ui/Stage.svelte';

	let { children } = $props();

	onDestroy(() => void dropFields());
</script>

<svelte:head>
	<title>Mutant Manager</title>
</svelte:head>

<Stage>{@render children()}</Stage>
