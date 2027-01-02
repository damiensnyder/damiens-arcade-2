<!-- Points by drive, who did what, and the replay. -->
<script lang="ts">
	import { canReplay } from '../../career/games.js';
	import { squadOf } from '../../career/season.js';
	import type { Career, Fixture, PlayedGame } from '../../career/types.js';
	import { statOf, type Stat } from '../../sim/box.js';
	import { DRIVES } from '../../sim/game.js';
	import { number } from '../text.js';
	import TeamTag from './TeamTag.svelte';

	interface Props {
		career: Career;
		id: string;
		fixture: Fixture;
		played: PlayedGame;
	}
	let { career, id, fixture, played }: Props = $props();

	// the visitors first, as they have the ball first
	const sides = $derived([
		{ team: fixture.away, i: 1 },
		{ team: fixture.home, i: 0 }
	]);
	const longest = $derived(Math.max(...played.drives.map((d) => d.length)));
	/**
	 * What a team scored on a drive. Whatever came after the ninth goes with it. A safety used to be a point for the other
	 * team, and an S here.
	 */
	function pointsIn(i: number, drive: number): string {
		const list = played.drives[i].slice(drive, drive < DRIVES - 1 ? drive + 1 : undefined);
		if (!list.length) return '';
		const points = list.reduce((sum, p) => sum + (p === -1 ? 0 : p), 0);
		return points || !list.includes(-1) ? number(points) : 'S';
	}

	const LINES: { by: Stat; scores?: Stat; text: (v: (stat: Stat) => string) => string }[] = [
		{
			by: 'passYards',
			scores: 'passTouchdowns',
			text: (v) => `${v('completions')} of ${v('attempts')} for ${v('passYards')} yards`
		},
		{
			by: 'runYards',
			scores: 'runTouchdowns',
			text: (v) =>
				`${v('runs')} ${v('runs') === '1' ? 'carry' : 'carries'}, ${v('runYards')} yards`
		},
		{
			by: 'catchYards',
			scores: 'catchTouchdowns',
			text: (v) => `${v('catches')} catches, ${v('catchYards')} yards`
		},
		{ by: 'tackles', text: (v) => `${v('tackles')} tackles` }
	];

	function best(i: number, team: string) {
		const box = played.box[i];
		const squad = squadOf(career, team);
		return LINES.flatMap(({ by, scores, text }) => {
			const values = box.map((line) => statOf(line, by));
			const most = Math.max(...values);
			if (most <= 0) return [];
			const man = values.indexOf(most);
			const touchdowns = scores ? statOf(box[man], scores) : 0;
			const line = text((stat) => number(statOf(box[man], stat)));
			const end = touchdowns ? `, ${touchdowns} TD${touchdowns === 1 ? '' : 's'}` : '';
			return { name: squad[man].name, text: line + end };
		});
	}
</script>

<div class="box">
	<table>
		<thead>
			<tr>
				<td></td>
				{#each { length: DRIVES }, i}
					<td>{i + 1}{i === DRIVES - 1 && longest > DRIVES ? '+' : ''}</td>
				{/each}
				<td></td>
			</tr>
		</thead>
		<tbody>
			{#each sides as { team, i } (team)}
				<tr>
					<th scope="row"><TeamTag {team} width={16} height={22} /> {team}</th>
					{#each { length: DRIVES }, d}
						{@const points = pointsIn(i, d)}
						<td class:points={+points > 0}>{points}</td>
					{/each}
					<td class="total">{number(played.score[i])}</td>
				</tr>
			{/each}
		</tbody>
	</table>
	{#each sides as { team, i } (team)}
		<ul>
			<TeamTag {team} width={12} height={86} />
			{#each best(i, team) as { name, text } (text)}
				<li><b>{name}</b> {text}</li>
			{/each}
		</ul>
	{/each}
	{#if canReplay(played)}
		<a href="/mutant-manager/career/{career.id}/replay/{id}">Watch</a>
	{/if}
</div>

<style>
	.box {
		display: grid;
		grid-template-columns: 1fr 1fr 190px;
		gap: 12px 28px;
		align-content: start;
		height: 100%;
		padding: 14px 26px;
		background: var(--black);
		color: #fff;
	}

	table {
		grid-column: 1 / 4;
		table-layout: fixed;
		width: 100%;
		border-spacing: 0;
		font-size: 21px;
	}

	td,
	th {
		height: 34px;
		padding: 1px;
		text-align: center;
		font-weight: 600;
		color: #aab7bf;
	}

	thead td {
		height: 24px;
		font-size: 16px;
		color: var(--muted);
	}

	/* the drives share the rest evenly */
	thead td:first-child {
		width: 290px;
	}

	thead td:last-child {
		width: 80px;
	}

	th {
		text-align: left;
		font-weight: 800;
		color: #fff;
	}

	th :global(i) {
		margin-right: 8px;
		vertical-align: -4px;
	}

	td.points {
		font-weight: 900;
		color: var(--yellow);
	}

	td.total {
		font-size: 28px;
		font-weight: 900;
		color: #fff;
	}

	ul {
		position: relative;
		display: grid;
		gap: 3px;
		align-content: start;
		margin: 0;
		padding: 0 0 0 26px;
		list-style: none;
		font-size: 17.5px;
	}

	ul > :global(i) {
		position: absolute;
		inset: 2px auto auto 0;
	}

	li {
		overflow: hidden;
		text-overflow: ellipsis;
		line-height: 1.3;
		white-space: nowrap;
		color: #d3dbe0;
	}

	li b {
		margin-right: 6px;
		color: #fff;
	}

	a {
		height: 92px;
		background: var(--yellow);
		color: var(--ink);
		font-size: 30px;
		font-weight: 900;
		line-height: 92px;
		text-align: center;
	}

	a:hover {
		background: var(--yellow-light);
	}
</style>
