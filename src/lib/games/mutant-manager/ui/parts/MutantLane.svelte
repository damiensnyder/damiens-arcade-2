<!-- A row of a team's mutants standing side by side. -->
<script lang="ts">
	import type { Mutant } from '../../parts.js';
	import { clothesOf, laneOf } from '../colors.js';
	import Figure from '../Figure.svelte';
	import { useStage } from '../stage.svelte.js';

	interface Props {
		team: string;
		mutants: readonly Mutant[];
		/** What's above it on the stage, and below. */
		top: number;
		bottom: number;
	}
	let { team, mutants, top, bottom }: Props = $props();

	const stage = useStage();
	const height = $derived(stage.height - top - bottom);
	const width = $derived(stage.width / mutants.length);
	const tall = $derived(Math.min((width * 1.6) / 0.618, height - 30));
</script>

<div class="lanes" style:top="{top}px" style:height="{height}px">
	{#each mutants as levels, index (index)}
		{@const background = laneOf(team, index)}
		<div class="lane" style:background>
			<Figure
				{levels}
				{index}
				clothes={clothesOf(team)}
				{background}
				width={tall * 0.618}
				height={tall}
			/>
		</div>
	{/each}
</div>

<style>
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
		padding: 0;
		overflow: hidden;
	}

	.lane :global(svg) {
		margin-bottom: -6px;
	}
</style>
