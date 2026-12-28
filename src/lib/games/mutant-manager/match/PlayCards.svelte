<!-- The menu: formations first, then the plays in one. -->
<script lang="ts">
	import { canSnap } from '../plays/model.js';
	import { playsFor } from '../data/index.js';
	import Icon from '../ui/parts/Icon.svelte';
	import PlayDiagram from '../ui/parts/PlayDiagram.svelte';
	import type { Match } from './match.svelte.js';

	let { match, canLend }: { match: Match; canLend: boolean } = $props();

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
		<button class="lend" onclick={() => match.lend(false)}>Take over</button>
	{:else if phase === 'pick' && canLend}
		<button class="lend" onclick={() => match.lend(true)}>Let Mack coach this drive</button>
	{:else if phase === 'theirs'}
		<span>
			{match.teams[match.theirs].name} is picking {side === 'O' ? 'a defense' : 'a play'}
		</span>
	{/if}
</header>
<div class="cards" class:waiting class:four={count < 5} class:six={count > 4 && count < 7}>
	{#if formation}
		{#each formation.plays as play, i (i)}
			{@const able = match.canRun(play)}
			<button
				class:picked={waiting && match.play === i}
				disabled={!able}
				tabindex={waiting ? -1 : 0}
				onclick={() => match.pickPlay(i)}
				onpointerenter={() => (match.hover = i)}
				onpointerleave={() => (match.hover = null)}
				onfocus={() => (match.hover = i)}
				onblur={() => (match.hover = null)}
			>
				<div class="picture">
					<PlayDiagram {side} play={play.m} {offense} />
					{#if !able}<em>{side === 'O' && !canSnap(play.m) ? 'No snap' : 'Too hard'}</em>{/if}
				</div>
				<span>{play.name}</span>
			</button>
		{/each}
	{:else}
		{#each formations as f, i (i)}
			<button tabindex={waiting ? -1 : 0} onclick={() => match.pickFormation(i)}>
				<div class="picture">
					<PlayDiagram {side} play={f.plays[0].m} {offense} bare={side === 'O'} />
				</div>
				<span>{f.name}</span>
			</button>
		{/each}
	{/if}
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

	.lend {
		height: 36px;
		margin-left: auto;
		padding: 0 14px;
		border-radius: 7px;
		background: #3a4a56;
		font-size: 20px;
		line-height: 36px;
		white-space: nowrap;
	}

	span + .lend {
		margin-left: 4px;
	}

	.back:hover,
	.lend:hover {
		background: #4a5c69;
	}

	.cards {
		display: grid;
		flex: 1;
		grid-template: repeat(3, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr));
		gap: 10px;
		min-height: 0;
	}

	.cards.six {
		grid-template-rows: repeat(2, minmax(0, 1fr));
	}

	.cards.four {
		grid-template: repeat(2, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr));
	}

	.cards button {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow: hidden;
		border-radius: 9px;
		background: #56893c;
	}

	.picture {
		position: relative;
		flex: 1;
		min-height: 0;
		padding: 2px 6px 0;
	}

	.cards span {
		flex: none;
		height: 28px;
		padding: 0 10px;
		overflow: hidden;
		background: var(--paper);
		color: var(--slate);
		font-size: 18px;
		line-height: 28px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.four span {
		height: 34px;
		font-size: 22px;
		line-height: 34px;
	}

	.cards button:hover {
		background: #649b47;
	}

	.cards button:hover span {
		background: #fff;
	}

	.cards button:disabled {
		pointer-events: none;
	}

	button:disabled .picture :global(svg) {
		opacity: 0.35;
	}

	em {
		position: absolute;
		top: 6px;
		right: 6px;
		padding: 3px 8px;
		border-radius: 6px;
		background: #ff9d8c;
		color: var(--slate);
		font-family: var(--font);
		font-size: 14px;
		font-weight: 700;
		line-height: 1.2;
	}

	.waiting button {
		pointer-events: none;
	}

	.waiting button:not(.picked) {
		opacity: 0.4;
	}

	.cards button.picked {
		outline: 4px solid var(--yellow);
	}

	.picked span {
		background: var(--yellow);
	}
</style>
