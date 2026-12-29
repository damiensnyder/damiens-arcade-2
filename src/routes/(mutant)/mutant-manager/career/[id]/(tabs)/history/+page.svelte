<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		fromPast,
		leagueOf,
		scheduleOf,
		standings,
		type Season
	} from '$lib/games/mutant-manager/career/season.js';
	import { calendarYear, type PastSeason } from '$lib/games/mutant-manager/career/types.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import {
		LEAGUES,
		LEAGUE_IDS,
		type LeagueId
	} from '$lib/games/mutant-manager/teams/leagues.js';
	import { colorsOf, mix } from '$lib/games/mutant-manager/ui/colors.js';
	import GameTiles from '$lib/games/mutant-manager/ui/parts/GameTiles.svelte';
	import LeaderList from '$lib/games/mutant-manager/ui/parts/LeaderList.svelte';
	import TeamHeader from '$lib/games/mutant-manager/ui/parts/TeamHeader.svelte';
	import TeamRow from '$lib/games/mutant-manager/ui/parts/TeamRow.svelte';
	import TeamTag from '$lib/games/mutant-manager/ui/parts/TeamTag.svelte';
	import TeamWall from '$lib/games/mutant-manager/ui/parts/TeamWall.svelte';
	import { useStage } from '$lib/games/mutant-manager/ui/stage.svelte.js';
	import { ordinal, score } from '$lib/games/mutant-manager/ui/text.js';

	const career = $derived(game.career!);
	const askedLeague = $derived(page.url.searchParams.get('league'));
	const askedTeam = $derived(page.url.searchParams.get('team'));
	const team = $derived(
		askedLeague && askedLeague in LEAGUES
			? null
			: askedTeam && leagueOf(career, askedTeam)
				? askedTeam
				: career.city
	);

	const rows = $derived(
		career.past.toReversed().flatMap((past) => {
			const id = team
				? LEAGUE_IDS.find((id) => past.leagues[id].teams.includes(team))
				: (askedLeague as LeagueId);
			if (!id) return [];
			const season = fromPast(career, past, id);
			return { past, id, season, table: standings(season) };
		})
	);

	const stage = useStage();
	let picking = $state(false);
	let open = $state<number | null>(null);
	const big = $derived(Math.min(430, stage.height - 120 - Math.min(rows.length - 1, 6) * 44));

	function pick(what: 'league' | 'team', value: string) {
		picking = false;
		open = null;
		void goto(`?${what}=${encodeURIComponent(value)}`, { replaceState: true });
	}

	/** How a team's season ended, and where it went next. */
	function fate(past: PastSeason, id: LeagueId, season: Season, team: string): string {
		const inSemis = season.playoffs![0].some((g) => g.home === team || g.away === team);
		const ending =
			team === career.city && past.cup === 'won'
				? 'Solar System champions'
				: season.champion === team
					? 'Champions'
					: season.runnerUp === team
						? 'Lost the final'
						: inSemis
							? 'Lost a semifinal'
							: 'Missed the playoffs';
		const after = career.past.find((p) => p.year === past.year + 1);
		const next = after
			? LEAGUE_IDS.find((k) => after.leagues[k].teams.includes(team))
			: career.year > past.year
				? leagueOf(career, team)
				: id;
		const change = next ? LEAGUES[next].tier - LEAGUES[id].tier : 0;
		return ending + (change > 0 ? ', moved up' : change < 0 ? ', went down' : '');
	}

	function finalScore({ scores }: Season): string {
		const final = scores['p1-0'];
		return score(Math.max(...final), Math.min(...final));
	}
</script>

{#if picking}
	<TeamHeader label="Choose a team or a league" open onpick={() => (picking = false)} />
	<TeamWall
		size={career.size}
		members={career.members}
		top={120}
		onteam={(t) => pick('team', t)}
		onleague={(id) => pick('league', id)}
	/>
{:else}
	<TeamHeader
		label={team ?? LEAGUES[askedLeague as LeagueId].name}
		{team}
		onpick={() => (picking = true)}
	/>
	<div class="years scrolls">
		{#each rows as { past, id, season, table } (past.year)}
			{@const place = table.findIndex((s) => s.team === team)}
			{@const shown = team ?? season.champion!}
			{@const isOpen = open === past.year}
			<TeamRow
				team={shown}
				label={String(calendarYear(past.year))}
				color={team && past.year % 2 ? mix(colorsOf(team)[0], '#0d1417', 0.12) : undefined}
				open={isOpen}
				size={big}
				head={64}
				onpick={() => (open = isOpen ? null : past.year)}
			>
				<b class="when">{calendarYear(past.year)}</b>
				{#if team}
					<b class="name league">{LEAGUES[id].name}</b>
					<b class="record">{score(table[place].wins, table[place].losses)}</b>
					<i class="second">{ordinal(place + 1)}</i>
					<i class="end">{fate(past, id, season, team)}</i>
				{:else}
					<b class="name wide">{season.champion}</b>
					<i class="end">beat {season.runnerUp} {finalScore(season)}</i>
				{/if}
				{#snippet inside()}
					{@const leaders = team ? past.teamLeaders[team] : past.leaders}
					<div class="year">
						{#if team}
							<div class="games">
								<GameTiles {team} games={scheduleOf(season, team).filter((r) => r.game)} compact />
							</div>
						{:else}
							<ol>
								{#each table as row, i (row.team)}
									<li>
										<span>{i + 1}</span>
										<TeamTag team={row.team} width={14} height={20} />
										<b>{row.team}</b>
										<span>{score(row.wins, row.losses)}</span>
									</li>
								{/each}
							</ol>
						{/if}
						{#if id === past.league && leaders}
							<div class="leaders"><LeaderList {leaders} teams={!team} /></div>
						{/if}
					</div>
				{/snippet}
			</TeamRow>
		{:else}
			<p>No finished seasons yet.</p>
		{/each}
	</div>
{/if}

<style>
	.years {
		position: absolute;
		inset: 120px 0 0;
		display: flex;
		flex-direction: column;
	}

	.years > :global(.row) {
		min-height: 44px;
	}

	.years > :global(.row:not(:has(.inside))) {
		max-height: 84px;
	}

	.league {
		font-size: 27px !important;
	}

	.years > p {
		margin: auto;
		font-size: 30px;
		font-weight: 700;
		color: var(--muted);
	}

	.year {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 12px 24px;
		background: var(--black);
		color: #fff;
	}

	.games {
		flex: 1;
		min-height: 0;
	}

	ol {
		display: grid;
		flex: 1;
		grid-template-rows: repeat(6, 36px);
		grid-auto-flow: column;
		grid-auto-columns: 1fr;
		gap: 0 50px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 21px;
		font-weight: 700;
	}

	li {
		display: grid;
		grid-template-columns: 40px auto 1fr auto;
		align-items: center;
		border-bottom: 1px solid var(--slate);
	}

	li b {
		padding-left: 12px;
		font-weight: 700;
	}

	.leaders {
		display: grid;
		flex: none;
		grid-template-columns: repeat(5, 1fr);
		gap: 20px;
		padding: 12px 0 2px;
	}

	.leaders :global(.leader) {
		display: grid;
		grid-template-columns: 1fr auto;
		font-size: 18px;
	}

	.leaders :global(:is(span, i)) {
		grid-column: 1 / 3;
		font-size: 16px;
		color: var(--muted);
	}

	.leaders :global(b) {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.leaders :global(em) {
		margin-left: 8px;
		font-size: 22px;
		font-weight: 900;
		line-height: 1.1;
	}
</style>
