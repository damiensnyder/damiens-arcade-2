<!-- A team's jerseys, with what each mutant has scored. Pointing at one tells who wears it. -->
<script lang="ts">
	import type { Mutant } from '../parts.js';
	import type { Kit } from '../ui/colors.js';
	import Ball from '../ui/parts/Ball.svelte';
	import WhoCard from '../ui/parts/WhoCard.svelte';
	import { number } from '../ui/text.js';

	interface Props {
		mutants: readonly Mutant[];
		kit: Kit;
		/** Less their safeties, so it may be below zero. */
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
		<div class="mutant-spot">
			{#if onpick}
				<button
					class="man"
					class:picked={picked === i}
					aria-pressed={picked === i}
					aria-label="#{i + 1}, {mutant.name}"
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
					aria-label="#{i + 1}, {mutant.name}, {number(scored)} {Math.abs(scored) === 1
						? 'football'
						: 'footballs'}"
				>
					{@render jersey(i)}
					<div class="balls">
						{#if scored < 0}−{/if}
						{#if scored > 3}<Ball />×{scored}{:else}
							{#each { length: Math.abs(scored) } as _, n (n)}<Ball hollow={scored < 0} />{/each}
						{/if}
					</div>
				</div>
			{/if}
			<WhoCard {mutant} {i} count={mutants.length} />
		</div>
	{/each}
</div>

<style>
	.row {
		display: grid;
		flex: none;
		grid-template-columns: repeat(var(--count), minmax(0, 1fr));
		--gap: 6px;
		--corner: 10px;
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

	.mutant-spot:hover > :global(.who),
	.mutant-spot:has(:focus-visible) > :global(.who) {
		display: block;
	}
</style>
