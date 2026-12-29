<script lang="ts">
	import { goto } from '$app/navigation';
	import { overCap } from '$lib/games/mutant-manager/career/finances.js';
	import { calendarYear, type NewsItem } from '$lib/games/mutant-manager/career/types.js';
	import { money } from '$lib/games/mutant-manager/parts.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { LEAGUES, inLeague } from '$lib/games/mutant-manager/teams/leagues.js';
	import { teamStyle } from '$lib/games/mutant-manager/ui/colors.js';
	import { useStage } from '$lib/games/mutant-manager/ui/stage.svelte.js';

	const career = $derived(game.career!);
	const lists = $derived([
		{ title: 'Going up', news: career.news.filter((n) => n.kind === 'up') },
		{ title: 'Going down', news: career.news.filter((n) => n.kind === 'down') }
	]);
	const stage = useStage();
	const row = $derived(Math.min(60, (stage.height - 250) / Math.max(1, ...lists.map((l) => l.news.length))));
	const moved = $derived(career.from !== career.league);
	const over = $derived(overCap(career));
	const move = $derived(career.joiningBonus ? 'moves up to' : moved ? 'drops to' : 'stays in');

	$effect(() => {
		if (career.phase !== 'new' && career.phase !== 'over')
			void goto(`/mutant-manager/career/${career.id}`, { replaceState: true });
	});
</script>

{#snippet item({ team, league }: NewsItem)}
	<li style="{teamStyle(team)};height:{row}px">
		<b class="wide">{team}</b>
		<span>{LEAGUES[league].name}</span>
	</li>
{/snippet}

<header style={teamStyle(career.city)}>
	<h1 class="wide">{calendarYear(career.year)}</h1>
	<p>
		{career.city}
		{move}
		{inLeague(career.league)}.
		{#if career.joiningBonus}{money(career.joiningBonus)} for joining.{/if}
		{#if over}
			You’re {money(over)} over the service cap{moved ? ' there' : ''}, so some parts have to go before
			week 1.
		{/if}
	</p>
</header>

{#each lists as { title, news } (title)}
	<section>
		<h2>{title}</h2>
		<ul>{#each news as n (n.team)}{@render item(n)}{/each}</ul>
	</section>
{/each}

<style>
	header {
		position: absolute;
		inset: 64px 0 auto;
		display: flex;
		align-items: center;
		gap: 40px;
		height: 126px;
		padding: 10px 36px;
		background: var(--main);
		color: var(--on-main);
		font-size: 26px;
		font-weight: 700;
		line-height: 1.3;
	}

	h1 {
		flex: none;
		font-size: 92px;
		line-height: 1;
	}

	section {
		position: absolute;
		inset: 190px 50% 0 0;
	}

	section + section {
		inset: 190px 0 0 50%;
	}

	h2 {
		padding: 0 36px;
		font-size: 24px;
		font-weight: 800;
		line-height: 52px;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 28px 0 36px;
		background: var(--main);
		color: var(--on-main);
		box-shadow: inset 12px 0 0 var(--second);
	}

	li b {
		font-size: 28px;
	}

	li span {
		font-size: 19px;
		font-weight: 600;
	}
</style>
