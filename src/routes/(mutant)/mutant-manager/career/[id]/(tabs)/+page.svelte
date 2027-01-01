<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		gamesOf,
		seasonOf,
		standings,
		weeksDone,
		type ScheduleRow
	} from '$lib/games/mutant-manager/career/season.js';
	import type { Fixture } from '$lib/games/mutant-manager/career/types.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import {
		LEAGUES,
		feedersOf,
		type LeagueId
	} from '$lib/games/mutant-manager/teams/leagues.js';
	import { teamStyle } from '$lib/games/mutant-manager/ui/colors.js';
	import GameTiles from '$lib/games/mutant-manager/ui/parts/GameTiles.svelte';
	import TeamHeader from '$lib/games/mutant-manager/ui/parts/TeamHeader.svelte';
	import TeamRow from '$lib/games/mutant-manager/ui/parts/TeamRow.svelte';
	import TeamWall from '$lib/games/mutant-manager/ui/parts/TeamWall.svelte';
	import { number, score } from '$lib/games/mutant-manager/ui/text.js';

	const career = $derived(game.career!);
	const base = $derived(`/mutant-manager/career/${career.id}`);
	const asked = $derived(page.url.searchParams.get('league'));
	const id = $derived(asked && asked in LEAGUES ? (asked as LeagueId) : career.league);
	const season = $derived(seasonOf(career, id));
	const done = $derived(weeksDone(career));
	const table = $derived(standings(season, done));
	const relegated = $derived(feedersOf(id).length);
	/** The games coming up, while there are any. */
	const coming = $derived(season.schedule[done] as Fixture[] | undefined);

	let picking = $state(false);
	let open = $state<string | null>(null);

	const gameLink = (team: string, key: string) =>
		`${base}/schedule?team=${encodeURIComponent(team)}&game=${key}`;

	const bracket = $derived.by(() => {
		if (!season.playoffs || done !== Infinity) return null;
		const [semis, final] = season.playoffs;
		return [
			...semis.map((g, i) => ({ g, key: `p0-${i}`, label: 'Semifinal' })),
			{ g: final?.[0] ?? null, key: 'p1-0', label: 'Final' }
		].map((b) => ({ ...b, result: season.scores[b.key] ?? null }));
	});

	function nextFor(team: string): string {
		if (!coming) return '';
		const g = coming.find((g) => g.home === team || g.away === team);
		return g ? (g.home === team ? g.away : 'at ' + g.home) : 'Bye';
	}

	function pickLeague(league: LeagueId) {
		picking = false;
		open = null;
		void goto('?league=' + league, { replaceState: true });
	}
</script>

{#if picking}
	<TeamHeader label="Choose a league" open onpick={() => (picking = false)} />
	<TeamWall
		size={career.size}
		members={career.members}
		top={120}
		onleague={pickLeague}
		onteam={(_, league) => pickLeague(league)}
	/>
{:else}
	<TeamHeader label={LEAGUES[id].name} onpick={() => (picking = true)}>
		<a class="history" href="{base}/history?league={id}">League history</a>
		<a class="history" href="{base}/history">Team history</a>
		<span style="left: calc(830px + var(--wider) / 2)">W–L</span>
		<span style="left: calc(930px + var(--wider) / 2)"><abbr title="Points for">PF</abbr></span>
		<span style="left: calc(1020px + var(--wider) / 2)"><abbr title="Points against">PA</abbr></span>
		{#if coming}<span style="right: 34px">Week {done + 1}</span>{/if}
	</TeamHeader>

	<div class="table">
		{#if bracket}
			<div class="bracket">
				{#each bracket as { g, key, label, result } (key)}
					<svelte:element
						this={g && result && id === career.league ? 'a' : 'div'}
						class="tie"
						href={g && result && id === career.league ? gameLink(g.home, key) : undefined}
					>
						<i>{label}</i>
						{#each g ? [g.away, g.home] : [] as team, i (team)}
							<span style={teamStyle(team)} class:out={result && result[1 - i] < result[i]}>
								{team}<b>{result ? number(result[1 - i]) : ''}</b>
							</span>
						{:else}
							<span></span><span></span>
						{/each}
					</svelte:element>
				{/each}
			</div>
		{/if}

		{#each table as row, i (row.team)}
			<TeamRow
				team={row.team}
				label={row.team}
				framed={row.team === career.city}
				open={open === row.team}
				size={196}
				head={70}
				onpick={() => (open = open === row.team ? null : row.team)}
			>
				<b class="rank">{i + 1}</b>
				<b class="name wide" class:big={open === row.team}>{row.team}</b>
				<b class="record">{score(row.wins, row.losses)}</b>
				<i class="second">{number(row.pointsFor)}</i>
				<i class="third">{number(row.pointsAgainst)}</i>
				<i class="end">{nextFor(row.team)}</i>
				{#snippet inside()}
					<GameTiles
						team={row.team}
						games={gamesOf(career, row.team)}
						until={done}
						href={(g: ScheduleRow) => gameLink(row.team, g.key)}
					/>
				{/snippet}
			</TeamRow>
			{#if i === 3}<div class="cut">Playoff line</div>{/if}
			{#if relegated && i === table.length - relegated - 1}
				<div class="cut down">Relegation line</div>
			{/if}
		{/each}
	</div>
{/if}

<style>
	.history {
		height: 56px;
		padding: 0 20px;
		font-size: 19px;
		font-weight: 700;
		line-height: 56px;
		color: var(--muted);
	}

	.history:hover {
		background: var(--panel);
		color: #fff;
	}

	span[style] {
		position: absolute;
		font-size: 18px;
		font-weight: 600;
		color: var(--muted);
	}

	abbr {
		text-decoration: none;
	}

	.table {
		position: absolute;
		inset: 120px 0 0;
		display: flex;
		flex-direction: column;
	}

	.big {
		font-size: 52px !important;
	}

	.cut {
		flex: 0 0 26px;
		padding-left: 96px;
		background: var(--yellow);
		color: var(--ink);
		font-size: 17px;
		font-weight: 800;
		line-height: 26px;
	}

	.cut.down {
		background: var(--red);
		color: #fff;
	}

	.bracket {
		display: flex;
		flex: 0 0 92px;
		background: var(--black);
	}

	.tie {
		display: grid;
		flex: 1;
		grid-template: 1fr 1fr / 104px 1fr;
		border-right: 4px solid var(--ink);
	}

	.tie i {
		grid-row: 1 / 3;
		align-self: center;
		padding-left: 18px;
		font-size: 18px;
		font-weight: 700;
		color: var(--muted);
	}

	.tie span {
		position: static;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 16px;
		background: var(--main, var(--panel));
		font-size: 21px;
		font-weight: 800;
		color: var(--on-main);
	}

	.tie span.out {
		opacity: 0.55;
	}

	.tie b {
		font-size: 25px;
	}
</style>
