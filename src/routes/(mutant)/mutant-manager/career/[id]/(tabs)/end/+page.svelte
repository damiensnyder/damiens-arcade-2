<script lang="ts">
	import { goto } from '$app/navigation';
	import { JOINING_BONUS } from '$lib/games/mutant-manager/career/finances.js';
	import { calendarYear } from '$lib/games/mutant-manager/career/types.js';
	import { capOf, inLeague, LEAGUES } from '$lib/games/mutant-manager/teams/leagues.js';
	import { funds, money } from '$lib/games/mutant-manager/parts.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { teamStyle } from '$lib/games/mutant-manager/ui/colors.js';
	import LeaderList from '$lib/games/mutant-manager/ui/parts/LeaderList.svelte';
	import { capitalize, ordinal, score } from '$lib/games/mutant-manager/ui/text.js';

	const career = $derived(game.career!);
	const base = $derived(`/mutant-manager/career/${career.id}`);
	const summary = $derived(career.summary);
	const cup = $derived(career.cup);
	const past = $derived(career.past.at(-1));

	const result = $derived(
		!summary
			? ''
			: cup?.won
				? 'Solar System champions'
				: summary.champion
					? 'Champions'
					: `${ordinal(summary.place)} of ${summary.of}`
	);
	/** Where the team goes if it was relegated. */
	const below = $derived.by(() => {
		if (!summary?.relegated) return null;
		const home = career.homes[career.city];
		return LEAGUES[career.league].tier === 2 ? LEAGUES[home].above! : home;
	});
	const ending = $derived(
		!summary
			? ''
			: below
				? `You go down to ${inLeague(below)}.`
				: !summary.playoffs
					? 'You missed the playoffs.'
					: cup
						? cup.won
							? 'You won it all.'
							: 'You lost in the Solar System Cup.'
						: summary.champion
							? 'No invitation this year.'
							: 'You lost in the playoffs.'
	);
	/** What the games after the season paid, and the prizes. */
	const earned = $derived.by(() => {
		const games = career.accounts
			.filter((a) => /^[pc]/.test(a.key))
			.reduce((sum, a) => sum + a.game, 0);
		const name = cup ? 'Playoff and Cup games' : 'Playoff games';
		return [...(games ? [{ name, amount: games }] : []), ...(summary?.prizes ?? [])];
	});
	const capIn = (id: keyof typeof LEAGUES) => capOf(LEAGUES[id].tier, career.size);

	// once the next season has been set up, this one is history
	$effect(() => {
		if (!summary) void goto(base, { replaceState: true });
	});

	async function goOn(accepts: boolean) {
		await goto(base + '/next', { replaceState: true });
		game.newSeason(accepts);
	}
</script>

{#if summary && past}
	<header style={teamStyle(career.city)}>
		<p>{LEAGUES[career.league].name}, {calendarYear(career.year)}</p>
		<h1 class="wide" class:long={result.length > 14}>{result}</h1>
		<p>
			{score(summary.wins, summary.losses)}{#if !summary.champion}. {career.champion} won the league.{/if}
			{#if cup && !cup.won}
				Knocked out of the Solar System Cup by {cup.opponents[cup.round]}.
			{/if}
		</p>
	</header>

	<div class="facts">
		<LeaderList leaders={past.teamLeaders[career.city]} />
		{#each earned as { name, amount } (name)}
			<div class="leader"><span>{name}</span><b></b><em>+{money(amount)}</em></div>
		{/each}
		<div class="leader"><span>Funds available</span><b></b><em>{funds(career.bank)}</em></div>
	</div>

	{#if summary.invitation}
		{@const cap = capIn(summary.invitation)}
		<div class="news">
			<h2>{capitalize(inLeague(summary.invitation))} wants you.</h2>
			<p>
				The service cap there is {money(cap)}, and joining pays {money(cap * JOINING_BONUS)}.
				{#if summary.declined.length}{summary.declined.join(' and ')} said no.{/if}
			</p>
		</div>
		<div class="choice">
			<button class="yes" onclick={() => goOn(true)}>Join</button>
			<button class="no" onclick={() => goOn(false)}>Stay in {inLeague(career.league)}</button>
		</div>
	{:else}
		<div class="news" class:bad={below}>
			<h2>{ending}</h2>
			{#if below}<p>The service cap there is {money(capIn(below))}.</p>{/if}
		</div>
		<div class="choice">
			<button class="yes" onclick={() => goOn(false)}>On to {calendarYear(career.year) + 1}</button>
		</div>
	{/if}
{/if}

<style>
	header {
		position: absolute;
		inset: 64px 0 auto;
		height: 286px;
		padding: 36px 60px;
		background: var(--main);
		color: var(--on-main);
		box-shadow: inset 24px 0 0 var(--second);
		font-size: 27px;
		font-weight: 700;
	}

	h1 {
		margin: 4px 0;
		font-size: 112px;
		line-height: 1.05;
	}

	h1.long {
		font-size: 86px;
		line-height: 1.35;
	}

	.facts {
		position: absolute;
		inset: 350px 0 auto;
		display: flex;
		gap: 26px;
		height: 128px;
		padding: 20px 60px;
		background: var(--black);
	}

	.facts :global(.leader) {
		display: grid;
		flex: 1;
		align-content: start;
		min-width: 0;
	}

	.facts :global(span) {
		font-size: 17px;
		white-space: nowrap;
		color: var(--muted);
	}

	.facts :global(b) {
		min-height: 22px;
		overflow: hidden;
		text-overflow: ellipsis;
		font-size: 18px;
		white-space: nowrap;
	}

	.facts :global(em) {
		font-size: 32px;
		font-weight: 900;
		white-space: nowrap;
	}

	.news {
		position: absolute;
		inset: 478px 0 120px;
		padding: 36px 60px;
		background: var(--paper);
		color: #1b2327;
		font-size: 26px;
		font-weight: 600;
	}

	.news.bad {
		background: var(--red);
		color: #fff;
	}

	h2 {
		margin-bottom: 8px;
		font-size: 54px;
		font-weight: 900;
		line-height: 1.05;
		letter-spacing: -0.02em;
	}
</style>
