<!-- A game: the field, and everything the coach does beside it. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Field from '../field/Field.svelte';
	import type { FieldLook } from '../field/scene.js';
	import { DRIVES } from '../sim/game.js';
	import type { FieldView } from '../storage.js';
	import { kitsFor } from '../ui/colors.js';
	import DriveList from './DriveList.svelte';
	import JerseyRow from './JerseyRow.svelte';
	import LinePanel from './LinePanel.svelte';
	import { Lesson, type Match } from './match.svelte.js';
	import PlayCards from './PlayCards.svelte';
	import Scoreboard from './Scoreboard.svelte';
	import { scorerText } from './words.js';

	interface Props {
		match: Match;
		view: FieldView;
		/** Buttons along the top. */
		actions: Snippet;
		oncontinue?: () => void;
	}
	let { match, view, actions, oncontinue }: Props = $props();

	const { phase, mine, theirs, teams, editor, seat } = $derived(match);
	const lesson = $derived(match instanceof Lesson);
	const names = $derived([teams[mine].name, teams[theirs].name] as const);
	const look = $derived.by((): FieldLook => {
		// in practice both teams are the player's, and Mack's wears white
		const [home, away] = lesson ? [teams[0].name, teams[0].name] : teams.map((t) => t.name);
		const kits = kitsFor(home, away);
		const looks = [
			{ kit: kits.home, men: teams[0].mutants },
			{ kit: kits.away, men: teams[1].mutants }
		] as const;
		return {
			teams: [looks[mine], looks[theirs]],
			place: home,
			endZone: kits.home.endZone
		};
	});
	const kits = $derived([look.teams[0].kit, look.teams[1].kit] as const);

	let summary = $state(false);

	const atLine = $derived(phase === 'line' && editor && !match.coached && !match.finishing);
	const adjusting = $derived(atLine && !match.rewatching);
	const deciding = $derived(phase === 'pick' || phase === 'line');
	const round = $derived(Math.ceil(match.drive / 2));
	const note = $derived.by(() => {
		if (match.rewatching) return '';
		if (match.scorer) {
			const { team, man, points } = match.scorer;
			return scorerText(match.teams[team].mutants[man].name, points);
		}
		if (match.result || lesson) return '';
		return `Drive ${round}` + (round > DRIVES ? '' : ` of ${DRIVES}`);
	});

	function onkeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey || summary) return;
		if (e.key === 'r' && !(e.target instanceof HTMLSelectElement)) match.rewatch();
		else if (match.rewatching) return;
		else if (e.key === 'f' && !(e.target instanceof HTMLSelectElement)) match.flip();
		else if (adjusting) {
			if (e.key !== ' ' && e.key !== 'Enter') return;
			if ((e.target as Element).closest('button, select, input, a')) return;
			e.preventDefault();
			void match.snap();
		} else if (/^[1-9]$/.test(e.key)) {
			if (match.form === null) match.pickFormation(+e.key - 1);
			else match.pickPlay(+e.key - 1);
		} else if (e.key === 'Escape' || e.key === 'Backspace') match.back();
	}
</script>

<svelte:window {onkeydown} />

<div class="field">
	<Field
		scene={match.stadium}
		{look}
		{view}
		height={810}
		cursor={adjusting ? 'pointer' : 'default'}
		onpress={(at) => {
			if (adjusting) editor!.press(at);
		}}
	/>
</div>

<div class="panel" style:--dots={kits[0].helmet === kits[0].jersey ? kits[0].jersey : kits[0].tile}>
	<div class="top">
		{#if match.canRewatch}
			<button onclick={() => match.rewatch()}>{match.rewatching ? 'Skip' : 'Replay'}</button>
		{/if}
		{@render actions()}
		<button onclick={() => (summary = !summary)}>
			{summary ? 'Back to plays' : 'Drive summary'}
		</button>
	</div>
	<Scoreboard
		{names}
		{kits}
		score={[match.score[mine], match.score[theirs]]}
		ball={phase === 'final' ? null : seat(match.offense)}
		clock={match.clockRuns && phase !== 'final' ? (deciding ? match.clock : 0) : null}
	/>
	{#if match.broken}
		<p class="broken">The simulator stopped working. Reload the page to go on.</p>
	{:else if summary}
		<DriveList drives={match.log} left={mine} {names} {kits} />
	{:else}
		<div
			class="down"
			class:long={match.title.length > (match.scorer ? 14 : 18)}
			class:longer={match.scorer && match.title.length > 18}
		>
			{match.title}<i class:score={match.scorer && !match.rewatching}>{note}</i>
		</div>
		{#each [mine, theirs] as team (team)}
			<JerseyRow
				mutants={teams[team].mutants}
				kit={kits[seat(team)]}
				touchdowns={match.touchdowns[team]}
				scorer={match.scorer?.team === team && match.scorer.points > 0 ? match.scorer.man : null}
			/>
		{/each}
		<div class="choices" inert={match.rewatching}>
			{#if phase === 'final'}
				<button class="continue" onclick={oncontinue}>Continue</button>
			{:else if atLine}
				<LinePanel
					editor={editor!}
					mutants={teams[mine].mutants}
					kit={kits[0]}
					flipped={match.flipped}
					onflip={match.canFlip ? () => match.flip() : undefined}
					onready={() => match.snap()}
				/>
			{:else}
				<PlayCards {match} canLend={!lesson} />
			{/if}
		</div>
	{/if}
</div>

<style>
	.field {
		position: absolute;
		inset: 0 auto 0 0;
	}

	.panel {
		position: absolute;
		inset: 0 0 0 772px;
		display: flex;
		flex-direction: column;
		padding: 8px 22px 20px;
		background: var(--slate);
		color: #f5f3ec;
		font-family: var(--marker);
		font-weight: 400;
	}

	.top {
		display: flex;
		flex: none;
		justify-content: flex-end;
		gap: 6px;
		height: 36px;
		margin: 0 -12px 6px 0;
	}

	.top :global(:is(button, a)) {
		padding: 0 12px;
		border-radius: 7px;
		font-size: 19px;
		line-height: 36px;
		color: var(--muted);
	}

	.top :global(:is(button, a):hover) {
		background: #33424d;
		color: #fff;
	}

	.down {
		display: flex;
		flex: none;
		align-items: center;
		height: 62px;
		margin: 8px 0 4px;
		font-size: 44px;
		line-height: 1;
		white-space: nowrap;
	}

	.down.long {
		font-size: 32px;
	}

	.down.longer {
		font-size: 28px;
	}

	.down i {
		overflow: hidden;
		margin-left: auto;
		padding-left: 16px;
		line-height: 1.3;
		text-overflow: ellipsis;
		font-size: 22px;
		color: var(--muted);
	}

	.down i.score {
		color: var(--yellow);
	}

	.panel > :global(.row + .row) {
		margin-top: 4px;
	}

	.choices {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}

	.choices[inert] {
		opacity: 0.4;
	}

	.continue {
		flex: none;
		height: 64px;
		margin-top: 52px;
		border-radius: 9px;
		background: var(--yellow);
		color: var(--slate);
		font-family: var(--font);
		font-size: 24px;
		font-weight: 700;
		text-align: center;
	}

	.continue:hover {
		background: var(--yellow-light);
	}

	.broken {
		margin-top: 30px;
		font-size: 26px;
	}
</style>
