<script lang="ts">
	import { TEAM_SIZES } from '$lib/games/mutant-manager/parts.js';
	import { Practice } from '$lib/games/mutant-manager/practice/practice.svelte.js';
	import PracticeScreen from '$lib/games/mutant-manager/practice/PracticeScreen.svelte';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';

	let { data } = $props();

	const practice = $derived(new Practice(data.shelf, data.careers));
</script>

<nav class="bar">
	<a href="/mutant-manager">Main menu</a>
	<button class:on={practice.view === 'setup'} onclick={() => practice.go('setup')}>
		Teams and playbooks
	</button>
	<div>
		{#each TEAM_SIZES as size (size)}
			<a
				href="?players={size}"
				class:on={size === practice.size}
				aria-current={size === practice.size ? 'page' : undefined}
				data-sveltekit-replacestate
			>
				{size}v{size}
			</a>
		{/each}
	</div>
</nav>
{#key practice}
	<PracticeScreen {practice} field={game.settings.field} />
{/key}

<style>
	div {
		display: flex;
		margin-left: auto;
	}

	nav .on {
		background: #fff;
		color: var(--ink);
	}
</style>
