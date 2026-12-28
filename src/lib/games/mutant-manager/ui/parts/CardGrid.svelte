<!-- Up to nine cards, larger when there are few. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		count: number;
		gap?: number;
		children: Snippet;
	}
	let { count, gap = 3, children }: Props = $props();
</script>

<div class:four={count < 5} class:six={count > 4 && count < 7} style:gap="{gap}px">
	{@render children()}
</div>

<style>
	div {
		display: grid;
		flex: 1;
		grid-template: repeat(3, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr));
		min-height: 0;
	}

	.six {
		grid-template-rows: repeat(2, minmax(0, 1fr));
	}

	.four {
		grid-template: repeat(2, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr));
	}
</style>
