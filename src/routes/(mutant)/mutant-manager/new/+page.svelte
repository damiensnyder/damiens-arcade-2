<script lang="ts">
	import { goto } from '$app/navigation';
	import { TEAM_SIZES, type TeamSize } from '$lib/games/mutant-manager/parts.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import type { LeagueId } from '$lib/games/mutant-manager/teams/leagues.js';
	import { teamStyle } from '$lib/games/mutant-manager/ui/colors.js';
	import TeamWall from '$lib/games/mutant-manager/ui/parts/TeamWall.svelte';
	import TopBar from '$lib/games/mutant-manager/ui/parts/TopBar.svelte';

	let city = $state('Seattle');
	let league = $state<LeagueId>('fro');
	let size = $state<TeamSize>(9);
	let starting = $state(false);
	let failed = $state(false);

	async function start() {
		starting = true;
		failed = false;
		try {
			const { id } = await game.create({ city, league, size });
			await goto(game.pathFor((await game.open(id))!));
		} catch (e) {
			console.error(e);
			failed = true;
			starting = false;
		}
	}
</script>

<TopBar title="New career" back="/mutant-manager" />

<TeamWall
	{size}
	current={city}
	top={64}
	height={634}
	onteam={(team, id) => {
		city = team;
		league = id;
	}}
/>

<footer style={teamStyle(city)}>
	<h2 class="wide">{city}</h2>
	{#if failed}
		<p role="alert">This browser has no room left. Delete a career and try again.</p>
	{/if}
	{#each TEAM_SIZES as n (n)}
		<button class="size" class:on={n === size} aria-pressed={n === size} onclick={() => (size = n)}>
			{n}v{n}
		</button>
	{/each}
	<button class="start" disabled={starting} onclick={start}>Start</button>
</footer>

<style>
	footer {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		align-items: stretch;
		height: 112px;
		background: var(--main);
		color: var(--on-main);
		box-shadow: inset 24px 0 0 var(--second);
	}

	h2 {
		flex: 1;
		align-self: center;
		padding-left: 50px;
		font-size: 56px;
		line-height: 1.05;
		white-space: nowrap;
	}

	p {
		align-self: center;
		margin-right: 24px;
		font-weight: 700;
	}

	button {
		text-align: center;
	}

	.size {
		width: 112px;
		background: #00000030;
		font-size: 27px;
		font-weight: 900;
	}

	.size:hover {
		background: #00000055;
	}

	.size.on {
		background: #fff;
		color: var(--ink);
	}

	.start {
		width: 260px;
		background: var(--second);
		color: var(--on-second);
		font-size: 40px;
		font-weight: 900;
	}

	.start:hover {
		filter: brightness(1.12);
	}
</style>
