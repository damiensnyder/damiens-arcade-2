<!-- A mutant's levels, one under the other. A level looks the same wherever it stands in a team. -->
<script lang="ts">
	import { PARTS, type Levels, type Part } from '../../parts.js';
	import { shadeFor } from '../colors.js';

	interface Props {
		levels: Levels;
		/** The team's. */
		colors: readonly [main: string, second: string];
		/** How tall each is. */
		row: number;
		part?: Part | null;
	}
	let { levels, colors, row, part = null }: Props = $props();
</script>

<span style:line-height="{row}px">
	{#each PARTS as p (p)}
		{@const { background, ink } = shadeFor(...colors, levels[p])}
		<i class:on={part === p} style:height="{row}px" style:background style:color={ink}>
			{levels[p]}
		</i>
	{/each}
</span>

<style>
	span {
		display: block;
		flex: none;
		font-size: var(--level-size, 19px);
		font-weight: 800;
	}

	i {
		display: block;
	}

	.on {
		box-shadow: inset 0 0 0 3px var(--yellow);
	}
</style>
