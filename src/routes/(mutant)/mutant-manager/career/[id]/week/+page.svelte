<script lang="ts">
	import { goto } from '$app/navigation';
	import { gameNow } from '$lib/games/mutant-manager/career/rules.js';
	import { placeOf, squadOf } from '$lib/games/mutant-manager/career/season.js';
	import { teamLeaders } from '$lib/games/mutant-manager/career/stats.js';
	import { PARTS, PART_NAMES } from '$lib/games/mutant-manager/parts.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import Figure from '$lib/games/mutant-manager/ui/Figure.svelte';
	import {
		clothesOf,
		colorsOf,
		inkOn,
		laneOf,
		shadeFor,
		teamStyle
	} from '$lib/games/mutant-manager/ui/colors.js';
	import LeaderList from '$lib/games/mutant-manager/ui/parts/LeaderList.svelte';
	import TopBar from '$lib/games/mutant-manager/ui/parts/TopBar.svelte';
	import { ordinal, score } from '$lib/games/mutant-manager/ui/text.js';

	const career = $derived(game.career!);
	const base = $derived(`/mutant-manager/career/${career.id}`);
	const mine = $derived(gameNow(career));
	const home = $derived(mine?.home === career.city);
	const teams = $derived(mine ? [career.city, home ? mine.away : mine.home] : []);
	const progress = $derived(mine && game.simulating === mine.key ? game.live[mine.key] : null);
	const started = $derived(!!mine && game.session?.key === mine.key);

	const title = $derived.by(() => {
		const { phase, week, cup, playoffs } = career;
		const round =
			phase === 'cup'
				? [
						'Solar System Cup, first round',
						'Solar System Cup, second round',
						'Solar System Cup final'
					][cup!.round]
				: phase === 'playoffs'
					? playoffs!.length > 1
						? 'The final'
						: 'Semifinal'
					: `Week ${week + 1}`;
		return `${round}, ${home ? 'at home' : 'away'}`;
	});

	// there's nothing to play here in a week off, or once the game is over
	let leaving = false;
	$effect(() => {
		if (!leaving && (!mine || career.games[mine.key])) void goto(base, { replaceState: true });
	});

	async function leaveToMack() {
		const { key } = mine!;
		leaving = true;
		if (started) await game.finishSession();
		else await game.simulateMine();
		await goto(game.afterGame(key), { replaceState: true });
	}
</script>

{#if mine}
	<TopBar {title} back={base} />

	{#each teams as team, side (team)}
		{@const mutants = squadOf(career, team)}
		{@const place = placeOf(career, team)}
		{@const width = 668 / mutants.length}
		<section class:away={side} style={teamStyle(team)}>
			<h2 class="wide" class:long={team.length > 13}>{team}</h2>
			<p>
				{#if place}{score(place.wins, place.losses)}, {ordinal(place.place)}{/if}
			</p>
			{#if progress}<em class="score">{progress.score[(side === 0) === home ? 0 : 1]}</em>{/if}
			<div class="mutants">
				{#each mutants as levels, index (index)}
					{@const background = laneOf(team, index)}
					<div style:background style:color={inkOn(background)}>
						<span>
							<Figure
								{levels}
								{index}
								{background}
								clothes={clothesOf(team)}
								width={Math.min(116, width * 1.45)}
								height={Math.min(188, width * 2.35)}
							/>
						</span>
						{#each PARTS as part (part)}
							<i style:background={shadeFor(background, colorsOf(team)[1], levels[part])}>
								{levels[part]}
							</i>
						{/each}
					</div>
				{/each}
			</div>
			<div class="leaders"><LeaderList leaders={teamLeaders(career, [team])} /></div>
		</section>
	{/each}

	<div class="parts">
		{#each PARTS as part (part)}<i>{PART_NAMES[part]}</i>{/each}
	</div>

	<div class="actions">
		{#if game.simulating}
			<b role="status">Playing…</b>
		{:else}
			<a href="{base}/game">{started ? 'Keep playing' : 'Play'}</a>
			<button onclick={leaveToMack}>{started ? 'Let Mack coach the rest' : 'Let Mack coach'}</button>
		{/if}
	</div>
{/if}

<style>
	section {
		position: absolute;
		top: 64px;
		width: 668px;
		height: 626px;
		overflow: hidden;
		background: var(--main);
		color: var(--on-main);
	}

	.away {
		left: 772px;
	}

	h2 {
		padding: 14px 26px 0;
		font-size: 52px;
		line-height: 1.1;
		white-space: nowrap;
	}

	h2.long {
		font-size: 38px;
	}

	p {
		margin: 2px 26px 0;
		font-size: 23px;
		font-weight: 700;
	}

	.score {
		position: absolute;
		top: 10px;
		right: 26px;
		font-size: 84px;
		font-weight: 900;
		line-height: 1;
	}

	.mutants {
		position: absolute;
		inset: 112px 0 auto;
		display: flex;
	}

	.mutants > div {
		flex: 1 1 0;
		min-width: 0;
		overflow: hidden;
		text-align: center;
	}

	.mutants span {
		display: flex;
		align-items: flex-end;
		justify-content: center;
		height: 180px;
	}

	i {
		display: block;
		height: 27px;
		font-size: 19px;
		font-weight: 800;
		line-height: 27px;
	}

	.parts {
		position: absolute;
		top: 356px;
		left: 668px;
		width: 104px;
		text-align: center;
		color: var(--muted);
	}

	.parts i {
		font-size: 17px;
		font-weight: 700;
	}

	.leaders {
		position: absolute;
		inset: 537px 0 0;
		display: flex;
		gap: 18px;
		padding: 9px 26px 0;
		background: var(--black);
		color: #fff;
	}

	.leaders :global(.leader) {
		display: grid;
		flex: 1;
		align-content: start;
		min-width: 0;
		font-size: 16px;
		line-height: 1.25;
	}

	.leaders :global(span) {
		font-size: 15px;
		white-space: nowrap;
		color: var(--muted);
	}

	.leaders :global(b) {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.leaders :global(em) {
		font-size: 21px;
		font-weight: 900;
	}

	.actions {
		position: absolute;
		inset: 690px 0 0;
		display: flex;
		text-align: center;
	}

	.actions a {
		flex: 1;
		background: var(--yellow);
		color: var(--ink);
		font-size: 54px;
		font-weight: 900;
		line-height: 120px;
	}

	.actions a:hover {
		background: var(--yellow-light);
	}

	.actions button {
		width: 340px;
		background: var(--panel);
		font-size: 23px;
		font-weight: 700;
		text-align: center;
	}

	.actions button:hover {
		background: var(--panel-light);
	}

	.actions b {
		margin: auto;
		font-size: 36px;
	}
</style>
