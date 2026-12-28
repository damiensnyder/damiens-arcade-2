<script lang="ts">
	import { goto } from '$app/navigation';
	import { calendarYear } from '$lib/games/mutant-manager/career/types.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { LEAGUES } from '$lib/games/mutant-manager/teams/leagues.js';
	import { teamStyle } from '$lib/games/mutant-manager/ui/colors.js';
	import TopBar from '$lib/games/mutant-manager/ui/parts/TopBar.svelte';
	import { ordinal, score, whenText } from '$lib/games/mutant-manager/ui/text.js';

	/** The one whose Delete has been pressed once. */
	let sure = $state<string | null>(null);

	async function open(id: string) {
		const career = await game.open(id);
		if (career) await goto(game.pathFor(career));
	}

	async function remove(id: string) {
		if (sure !== id) {
			sure = id;
			return;
		}
		sure = null;
		await game.delete(id);
		if (!game.entries.length) await goto('/mutant-manager');
	}
</script>

<TopBar title="Load career" back="/mutant-manager">
	<a class="import" href="/mutant-manager/load/import">Import</a>
</TopBar>

<ul class="scrolls">
	{#each game.entries as save (save.id)}
		<li style={teamStyle(save.city)}>
			<button class="hit" onclick={() => open(save.id)} aria-label={save.name ?? save.city}></button>
			<b class="wide" class:long={(save.name ?? '').length > 13}>{save.name ?? save.city}</b>
			<span>
				{save.name ? save.city + ', ' : ''}{LEAGUES[save.league].name}<br />
				{calendarYear(save.year)}, {whenText(save)}
			</span>
			<span>
				{#if save.record}
					{score(save.record.wins, save.record.losses)}, {ordinal(save.record.place)}
				{/if}
				<br />{save.size}v{save.size}
			</span>
			<button class="delete" onclick={() => remove(save.id)}>
				{sure === save.id ? 'Delete it for good' : 'Delete'}
			</button>
		</li>
	{:else}
		<p>No saved careers in this browser</p>
	{/each}
</ul>

<style>
	.import {
		margin-left: auto;
	}

	ul {
		position: absolute;
		inset: 64px 0 0;
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		position: relative;
		display: flex;
		flex: 0 1 150px;
		align-items: center;
		gap: 40px;
		min-height: 78px;
		padding: 0 40px 0 60px;
		background: var(--main);
		color: var(--on-main);
		box-shadow: inset 24px 0 0 var(--second);
		font-size: 21px;
		font-weight: 600;
	}

	.hit {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 100%;
	}

	.hit:hover {
		background: #ffffff1c;
	}

	b {
		width: 560px;
		font-size: 52px;
		line-height: 1;
	}

	b.long {
		font-size: 34px;
	}

	span {
		width: 270px;
	}

	.delete {
		z-index: 2;
		margin-left: auto;
		padding: 0 20px;
		height: 52px;
		background: var(--black);
		color: #fff;
		font-size: 19px;
		font-weight: 700;
		white-space: nowrap;
	}

	p {
		margin-top: 236px;
		text-align: center;
		font-size: 28px;
		font-weight: 700;
		color: var(--muted);
	}
</style>
