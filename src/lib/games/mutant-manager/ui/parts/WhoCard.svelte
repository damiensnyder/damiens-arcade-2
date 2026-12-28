<!-- Who one of a row of mutants is. The row shows it when he's pointed at. -->
<script lang="ts">
	import { PARTS, PART_NAMES, type Mutant } from '../../parts.js';

	let { mutant, i, count }: { mutant: Mutant; i: number; count: number } = $props();
</script>

<div class="who" class:first={i < 3} class:last={i > count - 4}>
	<h4>{mutant.name}</h4>
	<div>
		{#each PARTS as part (part)}
			<span>{PART_NAMES[part]}<b>{mutant[part]}</b></span>
		{/each}
	</div>
</div>

<style>
	.who {
		display: none;
		position: absolute;
		top: calc(100% + var(--gap, 0px));
		left: 50%;
		z-index: 9;
		width: 372px;
		padding: 14px 20px 16px;
		border-radius: var(--corner, 0);
		background: var(--paper);
		color: var(--slate);
		font-family: var(--font);
		line-height: 1.2;
		pointer-events: none;
		transform: translateX(-50%);
	}

	.first {
		left: 0;
		transform: none;
	}

	.last {
		right: 0;
		left: auto;
		transform: none;
	}

	h4 {
		margin-bottom: 10px;
		font-size: 23px;
		font-weight: 700;
	}

	.who > div {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px 30px;
	}

	span {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		font-size: 19px;
		font-weight: 500;
	}

	b {
		font-size: 25px;
		font-weight: 900;
		line-height: 1;
	}
</style>
