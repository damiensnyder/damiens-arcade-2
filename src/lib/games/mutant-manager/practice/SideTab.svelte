<!-- One side of the ball: opens it, and says who picks its play. -->
<script lang="ts">
	import { capitalize } from '../ui/text.js';
	import { sideName } from '../data/index.js';
	import type { Side } from '../plays/model.js';
	import { inkOn, mix } from '../ui/colors.js';
	import type { How, Practice } from './practice.svelte.js';

	let { practice, side }: { practice: Practice; side: Side } = $props();

	const HOW: Record<How, string> = {
		pick: 'Selected play',
		mack: 'Ask Mack',
		any: 'Random',
		formation: 'Random from formation'
	};
	const WAYS: Record<Side, How[]> = {
		O: ['pick', 'any', 'formation'],
		D: ['pick', 'mack', 'any', 'formation']
	};

	const on = $derived(practice.side === side);
	const how = $derived(practice.how[side]);
	const { jersey } = $derived(practice.kits[side]);
	const name = $derived(capitalize(sideName(side)));
	const shown = $derived.by(() => {
		const play = practice.playOf(side)?.name;
		const adjusting = practice.view === 'line' && on;
		if (play && (practice.result || how === 'pick' || adjusting)) return play;
		if (how === 'formation') {
			const formation = practice.formationsOf(side)[practice.at[side].formation];
			if (formation) return formation.name;
		}
		return practice.bookOf(side).name;
	});
</script>

<div
	class="side"
	style:background={on ? jersey : mix(jersey, '#12181c', 0.62)}
	style:color={on ? inkOn(jersey) : 'var(--muted)'}
>
	<button class="open" aria-pressed={on} aria-label={name} onclick={() => practice.pickSide(side)}></button>
	<b>{name}</b>
	<select
		aria-label="Who picks the {sideName(side)}"
		value={how}
		onchange={(e) => practice.pickHow(side, e.currentTarget.value as How)}
	>
		{#each WAYS[side] as way (way)}<option value={way}>{HOW[way]}</option>{/each}
	</select>
	<div>
		<span>{shown}</span>
		{#if side === 'D' && practice.canFlip}
			<button class="flip" aria-pressed={practice.flipped} onclick={() => practice.flip()}>
				Flip play
			</button>
		{/if}
	</div>
</div>

<style>
	.side {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-content: start;
		min-width: 0;
		padding: 11px 12px 0 16px;
	}

	.open {
		position: absolute;
		inset: 0;
	}

	.flip {
		position: relative;
		z-index: 3;
		flex: none;
		height: 32px;
		margin-left: auto;
		padding: 0 10px;
		background: var(--ink);
		color: #fff;
		font-size: 15.5px;
		font-weight: 700;
	}

	.flip:hover {
		background: var(--panel-light);
	}

	.flip[aria-pressed='true'] {
		background: var(--yellow);
		color: var(--ink);
	}

	b,
	span {
		position: relative;
		z-index: 2;
		pointer-events: none;
	}

	b {
		font-size: 21.5px;
		font-weight: 900;
		line-height: 36px;
		letter-spacing: -0.01em;
	}

	select {
		position: relative;
		z-index: 3;
		justify-self: end;
		max-width: 206px;
		height: 36px;
		padding: 0 20px 0 8px;
		background-color: var(--ink);
		background-position: right 7px center;
		color: #fff;
		font-size: 15.5px;
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	select:hover {
		background-color: var(--panel-light);
	}

	div div {
		display: flex;
		grid-column: 1 / 3;
		gap: 10px;
		align-items: center;
		height: 34px;
		pointer-events: none;
	}

	div div button {
		pointer-events: auto;
	}

	span {
		overflow: hidden;
		font-size: 19px;
		font-weight: 700;
		line-height: 32px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
