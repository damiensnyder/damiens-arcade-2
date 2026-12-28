<!-- The best at each of the league's leading stats. -->
<script lang="ts">
	import { LEADERS } from '../../career/stats.js';
	import type { Leader } from '../../career/types.js';
	import { number } from '../text.js';

	let { leaders, teams = false }: { leaders: readonly Leader[]; teams?: boolean } = $props();
</script>

{#each LEADERS as { name }, i (name)}
	{@const leader = leaders[i]}
	{#if leader}
		<div class="leader">
			<span>{name}</span>
			<b>{leader.name}</b>
			<em>{number(leader.value)}</em>
			{#if teams}<i>{leader.team}</i>{/if}
		</div>
	{/if}
{/each}
