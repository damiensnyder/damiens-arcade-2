<script lang="ts">
	import { goto } from '$app/navigation';
	import { calendarYear } from '$lib/games/mutant-manager/career/types.js';
	import { PARTS, type Levels } from '$lib/games/mutant-manager/parts.js';
	import { randomFrom } from '$lib/games/mutant-manager/random.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import Figure from '$lib/games/mutant-manager/ui/Figure.svelte';
	import { clothesOf, laneOf, teamStyle } from '$lib/games/mutant-manager/ui/colors.js';
	import { useStage } from '$lib/games/mutant-manager/ui/stage.svelte.js';
	import { whenText } from '$lib/games/mutant-manager/ui/text.js';

	const last = $derived(game.entries[0]);

	const TEAMS = [
		['New York', 2],
		['Tokyo', 7],
		['Rio de Janeiro', 9],
		['Seattle', 3],
		['Cairo', 8],
		['Paris', 1],
		['Lagos', 5]
	] as const;
	const posing = TEAMS.map(([team, number], i) => {
		const random = randomFrom(i * 91 + 7);
		const levels = Object.fromEntries(
			PARTS.map((part) => [part, 3 + Math.floor(random() * 6)])
		) as Levels;
		return { team, index: number - 1, levels, background: laneOf(team, i) };
	});

	const stage = useStage();
	/** The menu, the picture beside it and the story under that. */
	const menu = $derived(500 + stage.wider * 0.3);
	const picture = $derived(440 + stage.taller * 0.45);
	const tall = $derived(Math.min(picture * 0.868, ((stage.width - menu) / TEAMS.length) * 2.85));
	/** As large as there's room for. */
	const letters = $derived(
		20.5 * Math.sqrt(((stage.height - picture) / 370) * ((stage.width - menu - 96) / 844))
	);

	async function goOn() {
		const career = await game.open(last.id);
		if (career) await goto(game.pathFor(career));
	}
</script>

<nav style:width="{menu}px">
	<h1>Mutant<br />Manager</h1>
	{#if last}
		<button class="team" style={teamStyle(last.city)} onclick={goOn}>
			<b>Continue</b>
			<span>{last.name ?? last.city}, {calendarYear(last.year)}, {whenText(last)}</span>
		</button>
	{/if}
	<a href="/mutant-manager/new"><b>New career</b></a>
	<a href="/mutant-manager/load"><b>Load career</b></a>
	<a href="/mutant-manager/practice"><b>Practice</b></a>
	<a href="/mutant-manager/settings"><b>Settings</b></a>
	<a href="/" class="arcade"><b>Back to arcade</b></a>
</nav>

<div class="lanes" style:left="{menu}px" style:height="{picture}px">
	{#each posing as { team, index, levels, background } (team)}
		<div class="lane" style:background>
			<Figure {levels} {index} {background} clothes={clothesOf(team)} width={tall * 0.618} height={tall} />
		</div>
	{/each}
</div>

<div
	class="story"
	style:left="{menu}px"
	style:top="{picture}px"
	style:font-size="{letters}px"
>
	<p>
		The year is 2101. American football is a global game now, but it doesn’t look like it used to. For
		one thing, it’s no longer played by humans.
	</p>
	<p>
		Caution about head injuries ended human participation in football. Instead of bidding the sport
		farewell, leagues around the world turned to an alternative: bio-engineered mutants, designed in a
		lab to play football. Is it ethical? Who knows. But the ratings are amazing!
	</p>
	<p>
		You, a coach from back when football was played by <em>humans</em>, make your foray into mutant
		football. Your team might not have the most brains, but they sure have heart, and that heart gets
		serviced weekly by Quality Artificial Tissue, Inc. Now you must assemble a team (literally), draw
		plays, and coach games in football’s brave new world.
	</p>
</div>

<style>
	nav {
		position: absolute;
		inset: 0 auto 0 0;
		display: flex;
		flex-direction: column;
	}

	h1 {
		flex: none;
		height: 174px;
		padding: 24px 36px 0;
		font-size: 66px;
		font-weight: 900;
		font-stretch: 112%;
		line-height: 0.94;
		letter-spacing: -0.035em;
	}

	nav :is(a, button) {
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: center;
		padding: 0 36px;
		background: var(--panel);
		box-shadow: inset 0 -2px 0 var(--ink);
	}

	nav .team {
		background: var(--main);
		color: var(--on-main);
	}

	nav :is(a, button):hover {
		background: #fff;
		color: var(--ink);
	}

	nav b {
		font-size: 35px;
		font-weight: 900;
		letter-spacing: -0.02em;
		line-height: 1.1;
	}

	nav span {
		margin-top: 3px;
		font-size: 19px;
		font-weight: 600;
	}

	nav .arcade {
		flex: 0.7;
		background: none;
		color: #93a1aa;
	}

	nav .arcade b {
		font-size: 22px;
		font-weight: 700;
	}

	.lanes {
		position: absolute;
		inset: 0 0 auto;
		display: flex;
	}

	.lane {
		display: flex;
		flex: 1 1 0;
		align-items: flex-end;
		justify-content: center;
		min-width: 0;
		overflow: hidden;
	}

	.lane :global(svg) {
		margin-bottom: -6px;
	}

	.story {
		position: absolute;
		inset: 0;
		padding: 24px 56px 0 40px;
		line-height: 1.42;
	}

	.story p {
		margin-bottom: 0.63em;
	}

	.story em {
		font-style: italic;
	}
</style>
