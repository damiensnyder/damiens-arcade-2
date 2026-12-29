<!-- The mutants of the side that's being drawn, to pick one from. -->
<script lang="ts">
	import type { Mutant } from '../parts.js';
	import { inkOn, laneFrom, type Kit } from '../ui/colors.js';
	import Figure from '../ui/Figure.svelte';
	import WhoCard from '../ui/parts/WhoCard.svelte';

	interface Props {
		mutants: readonly Mutant[];
		kit: Kit;
		/** From 0. */
		picked: number | null;
		canPick?: (man: number) => boolean;
		onpick: (man: number) => void;
	}
	let { mutants, kit, picked, canPick = () => true, onpick }: Props = $props();

	/** Of a picture. */
	const width = $derived(668 / mutants.length);
</script>

<div class="row">
	{#each mutants as mutant, i (i)}
		{@const background = laneFrom(kit.jersey, i)}
		<div class="spot">
			<button
				class:picked={picked === i}
				class:other={picked !== null && picked !== i}
				aria-pressed={picked === i}
				aria-label="Number {i + 1}, {mutant.name}"
				disabled={!canPick(i)}
				style:background
				style:color={inkOn(background)}
				onclick={() => onpick(i)}
			>
				<Figure
					levels={mutant}
					clothes={kit}
					index={i}
					{background}
					width={width * 1.02}
					height={width}
					viewBox="32 14 156 153"
				/>
			</button>
			<WhoCard {mutant} {i} count={mutants.length} />
		</div>
	{/each}
</div>

<style>
	.row {
		display: flex;
		flex: none;
	}

	.spot {
		position: relative;
		flex: 1;
		min-width: 0;
	}

	.spot:hover > :global(.who),
	.spot:has(:focus-visible) > :global(.who) {
		display: block;
	}

	button {
		position: relative;
		display: flex;
		justify-content: center;
		width: 100%;
		height: 86px;
		padding-top: 6px;
		overflow: hidden;
	}

	button.other {
		filter: brightness(0.72);
	}

	button:hover {
		filter: brightness(1.12);
	}

	button.picked {
		filter: none;
	}

	button.picked::after {
		content: '';
		position: absolute;
		inset: 0;
		box-shadow: inset 0 0 0 5px var(--yellow);
	}

	button:disabled {
		filter: grayscale(1) brightness(0.5);
	}
</style>
