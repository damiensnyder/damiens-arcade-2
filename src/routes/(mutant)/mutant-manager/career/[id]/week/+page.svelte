<script lang="ts">
	import { goto } from '$app/navigation';
	import { bookInUse, canUse } from '$lib/games/mutant-manager/career/games.js';
	import { gameNow } from '$lib/games/mutant-manager/career/rules.js';
	import { placeOf, squadOf } from '$lib/games/mutant-manager/career/season.js';
	import { teamLeaders } from '$lib/games/mutant-manager/career/stats.js';
	import { sideName } from '$lib/games/mutant-manager/data/index.js';
	import { prepareField } from '$lib/games/mutant-manager/field/ready.js';
	import { gameLook } from '$lib/games/mutant-manager/match/look.js';
	import { PARTS, PART_NAMES } from '$lib/games/mutant-manager/parts.js';
	import { AWAY, HOME } from '$lib/games/mutant-manager/sim/game.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import Figure from '$lib/games/mutant-manager/ui/Figure.svelte';
	import {
		clothesOf,
		colorsOf,
		inkOn,
		laneOf,
		teamStyle
	} from '$lib/games/mutant-manager/ui/colors.js';
	import LeaderList from '$lib/games/mutant-manager/ui/parts/LeaderList.svelte';
	import LevelColumn from '$lib/games/mutant-manager/ui/parts/LevelColumn.svelte';
	import TopBar from '$lib/games/mutant-manager/ui/parts/TopBar.svelte';
	import { matchupSizes, useStage } from '$lib/games/mutant-manager/ui/stage.svelte.js';
	import { capitalize, number, ordinal, score } from '$lib/games/mutant-manager/ui/text.js';

	const career = $derived(game.career!);
	const base = $derived(`/mutant-manager/career/${career.id}`);
	const mine = $derived(gameNow(career));
	const home = $derived(mine?.home === career.city);
	const teams = $derived(mine ? [career.city, home ? mine.away : mine.home] : []);
	const stage = useStage();
	const size = $derived(matchupSizes(stage, career.size));
	const books = $derived(game.shelf!.books);
	const progress = $derived(mine && game.simulating === mine.key ? game.live[mine.key] : null);
	const started = $derived(
		!!mine && game.session?.key === mine.key && game.session.match.begun
	);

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

	$effect(() => {
		if (!mine) return;
		const [us, them] = teams.map((name) => ({ name, mutants: squadOf(career, name) }));
		const look = home ? gameLook([us, them], HOME) : gameLook([them, us], AWAY);
		prepareField(game.settings.field, look);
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

	<div class="matchup" style={size.style}>
		{#each teams as team, side (team)}
			{@const mutants = squadOf(career, team)}
			{@const place = placeOf(career, team)}
			<section class:away={side} style={teamStyle(team)}>
				<h2 class="wide" class:long={team.length > 13}>{team}</h2>
				<p>
					{#if place}{score(place.wins, place.losses)}, {ordinal(place.place)}{/if}
				</p>
				{#if progress}
					<em class="score">{number(progress.score[(side === 0) === home ? 0 : 1])}</em>
				{/if}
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
									width={size.wide}
									height={size.tall}
								/>
							</span>
							<LevelColumn {levels} colors={colorsOf(team)} row={size.row} />
						</div>
					{/each}
				</div>
				<div class="leaders"><LeaderList leaders={teamLeaders(career, [team])} /></div>
			</section>
		{/each}

		<div class="parts">
			{#each PARTS as part (part)}<i>{PART_NAMES[part]}</i>{/each}
		</div>
	</div>

	<div class="actions">
		{#if game.simulating}
			<b role="status">Playing…</b>
		{:else}
			<div class="books">
				{#each ['O', 'D'] as const as side (side)}
					<label>
						{capitalize(sideName(side))}
						<select
							value={bookInUse(career, side, books)?.id ?? ''}
							disabled={started}
							onchange={(e) => game.useBook(side, e.currentTarget.value || null)}
						>
							<optgroup label="Your team">
								<option value="">{career.name ?? career.city}</option>
							</optgroup>
							<optgroup label="Your playbooks">
								{#each books as book (book.id)}
									<option value={book.id} disabled={!canUse(career, side, book)}>
										{book.name}
									</option>
								{/each}
							</optgroup>
						</select>
					</label>
				{/each}
			</div>
			<a href="{base}/game">{started ? 'Keep playing' : 'Play'}</a>
			<button onclick={leaveToMack}>{started ? 'Let Mack coach the rest' : 'Let Mack coach'}</button>
		{/if}
	</div>
{/if}

<style>
	.matchup {
		display: contents;
	}

	section {
		position: absolute;
		top: 64px;
		width: var(--side);
		height: calc(var(--height) - 184px);
		overflow: hidden;
		background: var(--main);
		color: var(--on-main);
	}

	.away {
		left: calc(var(--side) + 104px);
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
		--level-size: calc(19px + var(--taller) * 0.02);
		flex: 1 1 0;
		min-width: 0;
		overflow: hidden;
		text-align: center;
	}

	.mutants span {
		display: flex;
		align-items: flex-end;
		justify-content: center;
		height: var(--figures);
	}

	.parts {
		position: absolute;
		top: calc(176px + var(--figures));
		left: var(--side);
		width: 104px;
		text-align: center;
		line-height: var(--row);
		color: var(--muted);
	}

	.parts i {
		display: block;
		height: var(--row);
		font-size: 17px;
		font-weight: 700;
	}

	.leaders {
		position: absolute;
		inset: auto 0 0;
		height: 89px;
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
		inset: auto 0 0;
		height: 120px;
		display: flex;
		text-align: center;
	}

	.books {
		display: grid;
		align-content: center;
		gap: 10px;
		width: 424px;
		padding: 0 20px 0 26px;
		background: var(--panel);
		text-align: left;
	}

	.books label {
		display: flex;
		align-items: center;
		font-size: 19px;
		font-weight: 700;
	}

	.books select {
		width: 280px;
		height: 40px;
		margin-left: auto;
		font-weight: 600;
		text-overflow: ellipsis;
	}

	.books select:disabled {
		opacity: 0.6;
		cursor: default;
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
		width: 330px;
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
