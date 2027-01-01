<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		gamesOf,
		leagueOf,
		placeOf,
		weeksDone,
		type ScheduleRow
	} from '$lib/games/mutant-manager/career/season.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { inLeague } from '$lib/games/mutant-manager/teams/leagues.js';
	import BoxScore from '$lib/games/mutant-manager/ui/parts/BoxScore.svelte';
	import TeamHeader from '$lib/games/mutant-manager/ui/parts/TeamHeader.svelte';
	import TeamRow from '$lib/games/mutant-manager/ui/parts/TeamRow.svelte';
	import TeamWall from '$lib/games/mutant-manager/ui/parts/TeamWall.svelte';
	import { ordinal, score } from '$lib/games/mutant-manager/ui/text.js';

	const career = $derived(game.career!);
	const asked = $derived(page.url.searchParams.get('team'));
	const team = $derived(asked && leagueOf(career, asked) ? asked : career.city);
	const open = $derived(page.url.searchParams.get('game'));
	const own = $derived(leagueOf(career, team) === career.league);
	const rows = $derived(gamesOf(career, team));
	const place = $derived(placeOf(career, team));

	let picking = $state(false);

	const linkTo = (key: string | null) =>
		`?team=${encodeURIComponent(team)}` + (key ? `&game=${key}` : '');

	/** The scores of a week come out together, except for the player's own game. */
	function resultOf(row: ScheduleRow) {
		const { score, game: g, key } = row;
		if (!g || !score) return null;
		const week = parseInt(key);
		const mine = g.home === career.city || g.away === career.city;
		return isNaN(week) || week < weeksDone(career) || mine ? score : null;
	}

	function recordOf(opponent: string): string {
		const p = placeOf(career, opponent);
		return p ? score(p.wins, p.losses) : '';
	}
</script>

{#if picking}
	<TeamHeader label="Choose a team" open onpick={() => (picking = false)} />
	<TeamWall
		size={career.size}
		members={career.members}
		top={120}
		onteam={(t) => {
			picking = false;
			void goto('?team=' + encodeURIComponent(t), { replaceState: true });
		}}
	/>
{:else}
	<TeamHeader label={team} {team} onpick={() => (picking = true)}>
		{#if place}
			<p>
				{score(place.wins, place.losses)}, {ordinal(place.place)} in {inLeague(
					leagueOf(career, team)!
				)}
			</p>
		{/if}
	</TeamHeader>

	<div class="games">
		{#each rows as row (row.label)}
			{@const { game: g, key, label } = row}
			{@const home = g?.home === team}
			{@const opponent = g && (home ? g.away : g.home)}
			{@const [us, them] = home ? [0, 1] : [1, 0]}
			{@const result = resultOf(row)}
			{@const isOpen = !!g && key === open}
			<TeamRow
				team={opponent}
				label="{label}, {opponent ?? 'bye'}"
				open={isOpen}
				size={316}
				head={62}
				href={g ? linkTo(isOpen ? null : key) : undefined}
			>
				<b
					class="when"
					class:now={career.phase === 'season' && parseInt(key) === career.week}
					class:playoff={key.startsWith('p')}
				>
					{label}
				</b>
				<b class="name wide" class:big={isOpen}>
					{#if opponent}{#if !home}<small>at</small>{/if} {opponent}{:else}Bye{/if}
				</b>
				<i class="second">{opponent ? recordOf(opponent) : ''}</i>
				{#if result}
					{@const won = result[us] > result[them]}
					<b class="end result" class:lost={!won}>
						{won ? 'Won' : 'Lost'}
						{score(result[us], result[them])}
					</b>
				{/if}
				{#snippet inside()}
					{#if !g}{:else if own && result && career.games[key]}
						<BoxScore {career} id={key} fixture={g} played={career.games[key]} />
					{:else}
						<p class="none">
							{#if result}
								{g.away}
								{result[1]}, {g.home}
								{result[0]}. Box scores are kept for your own league.
							{:else}
								Not played yet.
							{/if}
						</p>
					{/if}
				{/snippet}
			</TeamRow>
		{/each}
	</div>
{/if}

<style>
	p {
		margin: 0 34px 0 auto;
		font-size: 18px;
		font-weight: 600;
		color: var(--muted);
	}

	.games {
		position: absolute;
		inset: 120px 0 0;
		display: flex;
		flex-direction: column;
	}

	/* a short season doesn't have to fill the screen */
	.games > :global(.row) {
		max-height: 316px;
	}

	.games > :global(.row:not(:has(.inside))) {
		max-height: calc(74px + var(--taller) / 10);
	}

	.now {
		text-decoration: underline 4px;
		text-underline-offset: 6px;
	}

	.playoff {
		left: 22px !important;
		display: flex;
		align-items: center;
		width: 200px;
		height: 100%;
		padding-left: 24px;
		border-right: 4px solid var(--ink);
		background: var(--yellow);
		color: var(--ink);
	}

	.big {
		font-size: 46px !important;
	}

	small {
		font-size: 0.62em;
		font-weight: 700;
		letter-spacing: 0;
	}

	.second {
		left: calc(830px + var(--wider) / 2) !important;
	}

	.result {
		font-size: 28px !important;
		font-weight: 900 !important;
	}

	.lost {
		opacity: 0.75;
	}

	.none {
		height: 100%;
		margin: 0;
		padding: 14px 26px;
		background: var(--black);
		font-size: 21px;
	}
</style>
