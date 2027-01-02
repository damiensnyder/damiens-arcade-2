<script lang="ts">
	import { squadOf } from '$lib/games/mutant-manager/career/season.js';
	import { seasonTotals } from '$lib/games/mutant-manager/career/stats.js';
	import type { Mutant } from '$lib/games/mutant-manager/parts.js';
	import { statOf, type Stat } from '$lib/games/mutant-manager/sim/box.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { teamStyle } from '$lib/games/mutant-manager/ui/colors.js';
	import { number } from '$lib/games/mutant-manager/ui/text.js';

	interface Row {
		team: string;
		man: number;
		mutant: Mutant;
		games: number;
		of: (stat: Stat) => number;
	}
	interface Column {
		name: string;
		value: (row: Row) => number;
		decimals?: number;
		unit?: string;
	}
	interface Category {
		name: string;
		/** The column it's sorted by at first. */
		first: number;
		/** Who is in it. */
		has: (of: Row['of']) => unknown;
		columns: Column[];
	}

	const plain = (name: string, stat: Stat): Column => ({ name, value: (r) => r.of(stat) });
	const ratio = (name: string, top: Stat, bottom: Stat, decimals = 1): Column => ({
		name,
		decimals,
		value: (r) => (r.of(bottom) ? r.of(top) / r.of(bottom) : 0)
	});
	const percentage = (name: string, top: Stat, bottom: Stat): Column => ({
		name,
		unit: '%',
		value: (r) => (r.of(bottom) ? (r.of(top) / r.of(bottom)) * 100 : 0)
	});
	const total = (name: string, ...stats: Stat[]): Column => ({
		name,
		value: (r) => stats.reduce((sum, stat) => sum + r.of(stat), 0)
	});
	const GAMES: Column = { name: 'Games', value: (r) => r.games };

	const CATEGORIES: Category[] = [
		{
			name: 'Passing',
			first: 4,
			has: (of) => of('attempts'),
			columns: [
				GAMES,
				plain('Completions', 'completions'),
				plain('Attempts', 'attempts'),
				percentage('Comp %', 'completions', 'attempts'),
				plain('Yards', 'passYards'),
				ratio('Yards / att', 'passYards', 'attempts'),
				plain('TDs', 'passTouchdowns'),
				plain('Interceptions', 'intercepted')
			]
		},
		{
			name: 'Rushing',
			first: 2,
			has: (of) => of('runs'),
			columns: [
				GAMES,
				plain('Carries', 'runs'),
				plain('Yards', 'runYards'),
				ratio('Yards / carry', 'runYards', 'runs'),
				plain('TDs', 'runTouchdowns'),
				plain('Fumbles', 'fumbles')
			]
		},
		{
			name: 'Receiving',
			first: 3,
			has: (of) => of('targets') || of('catches'),
			columns: [
				GAMES,
				plain('Receptions', 'catches'),
				plain('Targets', 'targets'),
				plain('Yards', 'catchYards'),
				ratio('Yards / target', 'catchYards', 'targets'),
				plain('TDs', 'catchTouchdowns')
			]
		},
		{
			name: 'Defense',
			first: 1,
			has: (of) => of('tackles') || of('breakups') || of('interceptions') || of('forced'),
			columns: [
				GAMES,
				plain('Tackles', 'tackles'),
				plain('Tackles for loss', 'tacklesForLoss'),
				plain('Pass breakups', 'breakups'),
				plain('Interceptions', 'interceptions'),
				plain('Forced fumbles', 'forced')
			]
		},
		{
			name: 'Total',
			first: 3,
			has: () => true,
			columns: [
				GAMES,
				total('Scrimmage yards', 'catchYards', 'runYards'),
				total('TDs', 'catchTouchdowns', 'runTouchdowns'),
				plain('Points', 'points'),
				total('Turnovers', 'intercepted', 'lost'),
				plain('Takeaways', 'takeaways')
			]
		}
	];
	const MOST = 60;

	const career = $derived(game.career!);
	let category = $state.raw(CATEGORIES[0]);
	let sorted = $state(CATEGORIES[0].first);
	/** By team first, and by the column above within each. */
	let byTeam = $state(false);

	const rows = $derived.by(() => {
		const list: Row[] = [];
		for (const [team, { games, box }] of seasonTotals(career)) {
			const squad = squadOf(career, team);
			box.forEach((line, i) => {
				const of = (stat: Stat) => statOf(line, stat);
				if (category.has(of)) list.push({ team, man: i, mutant: squad[i], games, of });
			});
		}
		const { value } = category.columns[sorted];
		list.sort((a, b) => value(b) - value(a));
		// everyone, or the last teams would be missing
		if (byTeam) return list.sort((a, b) => a.team.localeCompare(b.team));
		return list.slice(0, MOST);
	});

	function pick(c: Category) {
		category = c;
		sorted = c.first;
	}

	function sortBy(column: number) {
		sorted = column;
		byTeam = false;
	}
</script>

<div class="categories" style={teamStyle(career.city)}>
	{#each CATEGORIES as c (c.name)}
		<button class:on={c === category} aria-pressed={c === category} onclick={() => pick(c)}>
			{c.name}
		</button>
	{/each}
</div>

<div class="table scrolls">
	<table>
		<thead>
			<tr>
				<th>Player</th>
				<th aria-sort={byTeam ? 'ascending' : undefined}>
					<button class:on={byTeam} onclick={() => (byTeam = true)}>Team</button>
				</th>
				{#each category.columns as { name }, i (name)}
					{@const on = !byTeam && i === sorted}
					<th aria-sort={on ? 'descending' : undefined}>
						<button class:on onclick={() => sortBy(i)}>{name}</button>
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.team + row.man)}
				<tr class:mine={row.team === career.city}>
					<td><b>{row.mutant.name}</b></td>
					<td class="team" style={teamStyle(row.team)}>{row.team}</td>
					{#each category.columns as { name, value, decimals, unit = '' }, i (name)}
						<td class:on={!byTeam && i === sorted}>{number(value(row), decimals)}{unit}</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	{#if !rows.length}<p>No games played yet this season.</p>{/if}
</div>

<style>
	.categories {
		position: absolute;
		inset: 64px 0 auto;
		display: flex;
		height: 72px;
	}

	.categories button {
		flex: 1;
		border-right: 2px solid var(--ink);
		background: var(--panel);
		font-size: 26px;
		font-weight: 900;
		text-align: center;
	}

	.categories button:hover {
		background: var(--panel-light);
	}

	.categories button.on {
		background: var(--main);
		color: var(--on-main);
		box-shadow: inset 0 -8px 0 var(--second);
	}

	.table {
		position: absolute;
		inset: 136px 0 0;
	}

	table {
		width: 100%;
		border-spacing: 0;
		font-size: 21px;
		font-weight: 600;
	}

	th,
	td {
		padding: 1px 26px 1px 1px;
		text-align: right;
	}

	th {
		position: sticky;
		top: 0;
		z-index: 2;
		height: 46px;
		background: var(--ink);
		font-size: 17px;
		font-weight: 700;
		color: var(--muted);
		white-space: nowrap;
	}

	th button {
		width: 100%;
		height: 46px;
		text-align: inherit;
	}

	th button:hover {
		color: #fff;
	}

	th button.on {
		color: var(--yellow);
	}

	td {
		height: 42px;
		border-bottom: 1px solid var(--slate);
	}

	:is(td, th):nth-child(-n + 2) {
		width: 250px;
		padding: 1px 1px 1px 24px;
		text-align: left;
		white-space: nowrap;
	}

	:is(td, th):first-child {
		width: 350px;
		padding-left: 28px;
	}

	.team {
		background: var(--main);
		color: var(--on-main);
		box-shadow: inset 8px 0 0 var(--second);
		font-weight: 800;
	}

	.mine td:not(.team) {
		background: #33424d;
	}

	.mine td:first-child {
		box-shadow: inset 8px 0 0 var(--yellow);
	}

	td.on {
		font-weight: 900;
	}

	p {
		padding: 20px 40px;
		font-size: 24px;
		color: var(--muted);
	}
</style>
