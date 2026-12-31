<!-- Mack shows a new coach around: the mutants, the cap, a drive on each side of the ball, and the playbook. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { payOf } from '$lib/games/mutant-manager/career/finances.js';
	import { careerCap, gamesOf, ownBook } from '$lib/games/mutant-manager/career/season.js';
	import { Lesson } from '$lib/games/mutant-manager/match/match.svelte.js';
	import MatchScreen from '$lib/games/mutant-manager/match/MatchScreen.svelte';
	import { matchTeam } from '$lib/games/mutant-manager/match/team.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { LEAGUES } from '$lib/games/mutant-manager/teams/leagues.js';
	import CapMeter from '$lib/games/mutant-manager/ui/parts/CapMeter.svelte';
	import MackBand from '$lib/games/mutant-manager/ui/parts/MackBand.svelte';
	import MackSays from '$lib/games/mutant-manager/ui/parts/MackSays.svelte';
	import MutantLane from '$lib/games/mutant-manager/ui/parts/MutantLane.svelte';
	import Roster from '$lib/games/mutant-manager/ui/parts/Roster.svelte';
	import TopBar from '$lib/games/mutant-manager/ui/parts/TopBar.svelte';

	const career = $derived(game.career!);
	const base = $derived(`/mutant-manager/career/${career.id}`);
	const { city, mutants } = $derived(career);

	type Step = 'parts' | 'cap' | 'rules' | 'drives' | 'season';
	// the playbook is shown in practice, which comes back here for the last word
	let step = $state<Step>(page.url.searchParams.has('season') ? 'season' : 'parts');
	let lesson = $state.raw<Lesson | null>(null);

	const games = $derived(gamesOf(career, city).filter((row) => row.game).length);
	const isTop = $derived(!LEAGUES[career.league].above);

	function drives() {
		const team = matchTeam(city, mutants, ownBook(career, city), career.size);
		lesson = new Lesson(career.size, team, toPlaybook);
		lesson.begin();
		step = 'drives';
	}
	const toPlaybook = () => goto(`${base}/practice?intro`, { replaceState: true });
</script>

{#if step === 'drives' && lesson}
	<MatchScreen match={lesson} view={game.settings.field}>
		{#snippet actions()}<button onclick={toPlaybook}>Skip this</button>{/snippet}
	</MatchScreen>
	<MackBand
		text={lesson.again
			? 'Nice try. Let’s try another drive.'
			: lesson.defending
				? 'Nice job! Now you call the defense. Try and stop me from scoring.'
				: 'You try calling the offense, and I’ll call the defense.'}
	/>
{:else}
	<TopBar back={base}>
		{#if step === 'cap'}
			<div class="cap"><CapMeter pay={payOf(career)} cap={careerCap(career)} /></div>
		{/if}
	</TopBar>
	{#if step === 'parts' || step === 'cap'}
		<div class="words">
			{#if step === 'parts'}
				<p>
					These are your mutants. They’re sourced from Quality Artificial Tissue, Inc. There’s 9
					parts that are relevant for football, and they come at 9 different levels of quality. 1 is
					the worst, think high school JV. And level 9 is equivalent to the very best human athletes
					at that trait.
				</p>
				<button onclick={() => (step = 'cap')}>Got it</button>
			{:else}
				<p>
					But you can’t just buy all the best body parts. There’s a salary cap! Or, well, a service
					cap. You see, these parts all cost money to service week in and week out, to keep them
					functional. And the highest level parts are <em>very</em> pricy. So we have to work within
					our means. But any profits will come in handy if we get invited to a higher-tier league, or
					if you want to swap some parts out while staying within the cap.
				</p>
				<button onclick={() => (step = 'rules')}>OK</button>
			{/if}
		</div>
		<Roster team={city} {mutants} top={190} explains={step === 'parts'} />
	{:else if step === 'rules'}
		<MutantLane team={city} {mutants} top={64} height={236} />
		<MackSays top={300} height={390} long>
			<p>
				Now let’s do a couple practice drives to get used to the rule changes and play-calling. You
				probably already noticed one thing that’s different: the field’s only 40 yards. But you only
				get one set of downs, and there’s no field goals or punting, so you have exactly four plays
				each drive to get into the end zone. And if you can’t, it’s a turnover on downs. Each team
				will get 9 drives in a game.
			</p>
			<p>
				Here’s another thing that’s different: touchdowns aren’t always worth the same amount. A
				player’s first touchdown is worth 3 points, their second is worth 4, and so on. So if your
				player has a few touchdowns already, you’ll want to try to get them some more.
			</p>
			<p>You try calling the offense, and I’ll call the defense.</p>
		</MackSays>
		<div class="choice"><button class="yes" onclick={drives}>Let’s go</button></div>
	{:else}
		<MutantLane team={city} {mutants} top={64} height={400} />
		<MackSays top={464} height={226}>
			<p>
				We play {games === 8 || games === 11 ? 'an' : 'a'} {games}-game season, round-robin. The top
				4 teams make the playoffs, and if we win {isTop
					? 'we’ll play for the Solar System Cup'
					: 'we’ll get invited to a higher league'}.
			</p>
		</MackSays>
		<div class="choice"><a class="yes" href={base}>See the standings</a></div>
	{/if}
{/if}

<style>
	.cap {
		height: 100%;
		margin-left: auto;
	}

	.words {
		position: absolute;
		inset: 64px 0 auto;
		z-index: 5;
		display: flex;
		height: 126px;
		background: var(--paper);
		color: #1b2327;
	}

	.words p {
		flex: 1;
		align-self: center;
		padding: 0 34px;
		font-weight: 600;
		line-height: 1.36;
	}

	.words em {
		font-style: italic;
	}

	.words button {
		width: 220px;
		background: var(--yellow);
		color: var(--ink);
		font-size: 34px;
		font-weight: 900;
		text-align: center;
	}

	.words button:hover {
		background: var(--yellow-light);
	}
</style>
