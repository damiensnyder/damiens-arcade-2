<script lang="ts">
	import type { Kit } from '../ui/colors.js';
	import Ball from '../ui/parts/Ball.svelte';
	import { number } from '../ui/text.js';

	interface Props {
		names: readonly [left: string, right: string];
		kits: readonly [Kit, Kit];
		score: readonly [number, number];
		/** Who has the ball. */
		ball?: 0 | 1 | null;
		/** Seconds left to pick a play. */
		clock?: number | null;
		drive?: number | null;
	}
	let { names, kits, score, ball = null, clock = null, drive = null }: Props = $props();
</script>

{#snippet team(i: 0 | 1)}
	{@const { length } = names[i]}
	<div class="team" class:right={i} style:background={kits[i].tile} style:color={kits[i].onTile}>
		<span style:font-size={length > 11 ? '18px' : length > 8 ? '22px' : undefined}>
			{names[i]}
		</span>
		{#if ball === i}<i><Ball /></i>{/if}
		<b>{number(score[i])}</b>
	</div>
{/snippet}

<div class="board" class:wide={clock === null && drive === null}>
	{@render team(0)}
	<div class="middle" class:low={clock !== null && clock <= 3} role="timer">
		{#if clock !== null}{Math.ceil(clock)}{:else if drive !== null}
			<small>Drive</small>{drive}
		{/if}
	</div>
	{@render team(1)}
</div>

<style>
	.board {
		display: grid;
		flex: none;
		grid-template-columns: 1fr 112px 1fr;
		height: 90px;
		overflow: hidden;
		border-radius: 10px;
		font-family: var(--font);
		font-weight: 900;
	}

	.board.wide {
		grid-template-columns: 1fr 6px 1fr;
	}

	.team {
		display: flex;
		align-items: center;
		padding: 0 20px;
		font-size: 28px;
		line-height: 1;
		letter-spacing: -0.01em;
	}

	.team.right {
		flex-direction: row-reverse;
	}

	b {
		margin-left: auto;
		font-size: 56px;
		font-weight: 900;
		letter-spacing: 0;
	}

	.right b {
		margin: 0 auto 0 0;
	}

	i {
		margin: 3px 9px 0;
		transform: scale(1.35);
	}

	.middle {
		display: grid;
		align-content: center;
		justify-items: center;
		overflow: hidden;
		background: #161e24;
		color: var(--yellow);
		font-size: 48px;
		line-height: 1;
	}

	.middle.low {
		background: var(--red);
		color: #fff;
	}

	small {
		font-size: 16px;
		font-weight: 600;
		color: var(--muted);
	}
</style>
