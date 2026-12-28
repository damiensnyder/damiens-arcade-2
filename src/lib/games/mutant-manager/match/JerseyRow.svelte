<!-- A team's jerseys, with what each mutant has scored. Pointing at one tells who wears it. -->
<script lang="ts">
	import { PARTS, PART_NAMES, type Mutant } from '../parts.js';
	import type { Kit } from '../ui/colors.js';
	import Ball from '../ui/parts/Ball.svelte';

	interface Props {
		mutants: readonly Mutant[];
		kit: Kit;
		touchdowns?: readonly number[];
		/** Who has just scored. */
		scorer?: number | null;
		/** To pick one of them, from 0. */
		picked?: number | null;
		canPick?: (man: number) => boolean;
		onpick?: (man: number) => void;
	}
	let {
		mutants,
		kit,
		touchdowns,
		scorer = null,
		picked = null,
		canPick = () => true,
		onpick
	}: Props = $props();
</script>

{#snippet jersey(man: number)}
	<svg class="jersey" viewBox="0 0 62 50" aria-hidden="true">
		<path
			d="M21 3c3 4.5 17 4.5 20 0l8 3c3 1.2 5 3 6.3 6l4 9.5-9.3 5-3-4.5V45c0 1.8-1 2.8-2.8 2.8H17.8C16 47.8 15 46.8 15 45V22l-3 4.5-9.3-5 4-9.5C8 9 10 7.2 13 6z"
			fill={kit.tile}
		/>
		<text x="31" y="36" fill={kit.onTile}>{man + 1}</text>
	</svg>
{/snippet}

<div class="row" style="--count:{mutants.length}">
	{#each mutants as mutant, i (i)}
		{@const scored = touchdowns?.[i] ?? 0}
		<div class="mutant-spot" class:first={i < 3} class:last={i > mutants.length - 4}>
			{#if onpick}
				<button
					class="man"
					class:picked={picked === i}
					aria-pressed={picked === i}
					aria-label="Number {i + 1}, {mutant.name}"
					disabled={!canPick(i)}
					onclick={() => onpick(i)}
				>
					{@render jersey(i)}
				</button>
			{:else}
				<div
					class="man"
					class:scorer={scorer === i}
					role="img"
					aria-label="Number {i + 1}, {mutant.name}, {scored} {scored === 1
						? 'touchdown'
						: 'touchdowns'}"
				>
					{@render jersey(i)}
					<div class="balls">
						{#if scored > 3}<Ball />×{scored}{:else}
							{#each { length: scored } as _, n (n)}<Ball />{/each}
						{/if}
					</div>
				</div>
			{/if}
			<div class="who">
				<h4>{mutant.name}</h4>
				<div>
					{#each PARTS as part (part)}
						<span>{PART_NAMES[part]}<b>{mutant[part]}</b></span>
					{/each}
				</div>
			</div>
		</div>
	{/each}
</div>

<style>
	.row {
		display: grid;
		flex: none;
		grid-template-columns: repeat(var(--count), minmax(0, 1fr));
	}

	.mutant-spot {
		position: relative;
	}

	.man {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 100%;
		height: 70px;
	}

	button.man {
		height: 60px;
		padding-top: 5px;
		border-radius: 8px;
	}

	button.man:hover {
		background: #2f3d48;
	}

	button.man.picked {
		background: #465863;
	}

	button.man:disabled {
		opacity: 0.3;
	}

	.jersey {
		display: block;
		width: 62px;
		max-width: 100%;
		height: 50px;
	}

	text {
		font-family: var(--font);
		font-size: 25px;
		font-weight: 900;
		text-anchor: middle;
	}

	.balls {
		display: flex;
		align-items: center;
		gap: 2px;
		height: 14px;
		margin-top: 3px;
		font-size: 17px;
		line-height: 1;
	}

	.scorer .jersey {
		animation: jump 0.5s 4;
	}

	@keyframes jump {
		50% {
			transform: translateY(-7px) scale(1.12);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.scorer .jersey {
			animation: none;
		}
	}

	.who {
		display: none;
		position: absolute;
		top: calc(100% + 6px);
		left: 50%;
		z-index: 9;
		width: 372px;
		padding: 14px 20px 16px;
		border-radius: 10px;
		background: var(--paper);
		color: var(--slate);
		pointer-events: none;
		transform: translateX(-50%);
	}

	.first .who {
		left: 0;
		transform: none;
	}

	.last .who {
		right: 0;
		left: auto;
		transform: none;
	}

	.mutant-spot:hover .who,
	.mutant-spot:has(:focus-visible) .who {
		display: block;
	}

	.who h4 {
		margin-bottom: 10px;
		font-family: var(--font);
		font-size: 23px;
		font-weight: 700;
		line-height: 1.2;
	}

	.who > div {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px 30px;
	}

	.who span {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		font-family: var(--font);
		font-size: 19px;
		font-weight: 500;
		line-height: 1.2;
	}

	.who b {
		font-size: 25px;
		font-weight: 900;
		line-height: 1;
	}
</style>
