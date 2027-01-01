<!-- The menu: formations first, then the plays in one. -->
<script lang="ts">
	import { canSnap, mirror, type PlayModel } from '../plays/model.js';
	import { playsFor } from '../data/index.js';
	import Icon from '../ui/parts/Icon.svelte';
	import CardGrid from '../ui/parts/CardGrid.svelte';
	import PlayCard from '../ui/parts/PlayCard.svelte';
	import type { Match } from './match.svelte.js';

	let { match, canLend }: { match: Match; canLend: boolean } = $props();

	/** Either way round, for each play that has been turned around. */
	const mirrored = new WeakMap<PlayModel, PlayModel>();
	function shown(play: PlayModel): PlayModel {
		if (!match.flipped) return play;
		let other = mirrored.get(play);
		if (!other) mirrored.set(play, (other = mirror(play)));
		return other;
	}

	const { side, formation, formations, coached, phase, finishing } = $derived(match);
	const waiting = $derived(phase !== 'pick' || coached || finishing);
	const count = $derived(formation ? formation.plays.length : formations.length);
	/** A defense is drawn against the way the other team has lined up. */
	const offense = $derived(match.offensePlay ?? playsFor(match.size).opener);
</script>

<header>
	{#if formation && !waiting}
		<button class="back" aria-label="Back to formations" onclick={() => match.back()}>
			<Icon name="back" />
		</button>
	{/if}
	<h2>{formation ? formation.name : side === 'O' ? 'Formations' : 'Defenses'}</h2>
	{#if finishing}
		<span>Mack is coaching…</span>
	{:else if coached}
		<span>Mack is coaching this drive</span>
		<button onclick={() => match.lend(false)}>Take over</button>
	{:else if phase === 'pick'}
		<div>
			{#if match.canFlip}
				<button aria-pressed={match.flipped} onclick={() => match.flip()}>Flip play</button>
			{/if}
			{#if canLend}
				<button onclick={() => match.lend(true)}>Let Mack coach this drive</button>
			{/if}
		</div>
	{:else if phase === 'theirs'}
		<span>
			{match.teams[match.theirs].name} is calling {side === 'O' ? 'a defense' : 'a play'}
		</span>
	{/if}
</header>
<div class="cards" class:waiting class:large={count < 5}>
	<CardGrid {count} gap={10}>
		{#if formation}
			{#each formation.plays as play, i (i)}
				{@const able = match.canRun(play)}
				<PlayCard
					name={play.name}
					picture={{ side, play: shown(play.m), offense }}
					tag={!able && (side === 'O' && !canSnap(play.m) ? 'No snap' : 'Too hard')}
					picked={waiting && match.play === i}
					disabled={!able}
					tabindex={waiting ? -1 : 0}
					onclick={() => match.pickPlay(i)}
					onpointerenter={() => (match.hover = i)}
					onpointerleave={() => (match.hover = null)}
					onfocus={() => (match.hover = i)}
					onblur={() => (match.hover = null)}
				/>
			{/each}
		{:else}
			{#each formations as f, i (i)}
				<PlayCard
					name={f.name}
					picture={{ side, play: shown(f.plays[0].m), offense, bare: side === 'O' }}
					tabindex={waiting ? -1 : 0}
					onclick={() => match.pickFormation(i)}
				/>
			{/each}
		{/if}
	</CardGrid>
</div>

<style>
	header {
		display: flex;
		flex: none;
		align-items: center;
		gap: 12px;
		height: 38px;
		margin: 6px 0 8px;
		font-size: 28px;
		line-height: 1;
	}

	header span {
		margin-left: auto;
		font-size: 21px;
		color: var(--muted);
	}

	.back {
		display: grid;
		place-items: center;
		width: 42px;
		height: 34px;
		border-radius: 7px;
		background: #3a4a56;
	}

	h2 {
		min-width: 0;
		overflow: hidden;
		line-height: 1.3;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	header div {
		display: flex;
		flex: none;
		gap: 8px;
		margin-left: auto;
	}

	header button:not(.back) {
		flex: none;
		height: 36px;
		padding: 0 14px;
		border-radius: 7px;
		background: #3a4a56;
		font-size: 20px;
		line-height: 36px;
		white-space: nowrap;
	}

	header button:hover {
		background: #4a5c69;
	}

	header [aria-pressed='true'],
	header [aria-pressed='true']:hover {
		background: var(--yellow);
		color: var(--slate);
	}

	.cards {
		display: flex;
		flex: 1;
		min-height: 0;
		--corner: 9px;
		--name-height: 28px;
		--name-size: 18px;
	}

	.cards.large {
		--name-height: 34px;
		--name-size: 22px;
	}

	.waiting {
		pointer-events: none;
	}

	.waiting :global(button:not(.picked)) {
		opacity: 0.4;
	}
</style>
