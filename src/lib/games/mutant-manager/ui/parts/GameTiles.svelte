<!-- A team's games side by side, each with how it went or when it is. -->
<script lang="ts">
	import type { ScheduleRow } from '../../career/season.js';
	import { score } from '../text.js';

	interface Props {
		team: string;
		games: readonly ScheduleRow[];
		/** Hides the results from this week on. */
		until?: number;
		href?: (row: ScheduleRow) => string;
		compact?: boolean;
	}
	let { team, games, until = Infinity, href, compact = false }: Props = $props();
</script>

<div class="tiles" class:compact>
	{#each games as row (row.label)}
		{@const { game } = row}
		{@const home = game?.home === team}
		{@const [us, them] = home ? [0, 1] : [1, 0]}
		{@const week = parseInt(row.key)}
		{@const result = isNaN(week) || week < until ? row.score : null}
		<svelte:element
			this={game && href ? 'a' : 'div'}
			class="tile"
			class:won={result && result[us] > result[them]}
			class:lost={result && result[us] < result[them]}
			href={game && href ? href(row) : undefined}
		>
			<span>{game ? (home ? game.away : 'at ' + game.home) : 'Bye'}</span>
			<b>
				{#if result}{score(result[us], result[them])}{:else if !isNaN(week)}Wk {week + 1}{/if}
			</b>
		</svelte:element>
	{/each}
</div>

<style>
	.tiles {
		display: flex;
		height: 100%;
	}

	.tile {
		display: flex;
		flex: 1 1 0;
		flex-direction: column;
		justify-content: space-between;
		min-width: 0;
		padding: 14px 12px;
		border-left: 1px solid #ffffff2e;
		background: #0000003d;
		color: #fff;
	}

	a.tile:hover {
		background: #0000005c;
	}

	.tile.won {
		background: #0b1216b8;
	}

	.tile.lost {
		background: #ffffff40;
		color: inherit;
	}

	span {
		font-size: 18px;
		font-weight: 700;
		line-height: 1.2;
	}

	b {
		font-size: 28px;
		font-weight: 900;
		white-space: nowrap;
	}

	.compact {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		grid-auto-rows: 1fr;
		gap: 3px;
	}

	.compact .tile {
		flex-direction: row;
		align-items: center;
		padding: 7px 12px;
		border: 0;
	}

	.compact .tile.won {
		background: var(--slate);
	}

	.compact .tile.lost {
		background: #171e23;
		color: #aab7bf;
	}

	.compact span {
		font-size: 17px;
	}

	.compact b {
		font-size: 22px;
	}
</style>
