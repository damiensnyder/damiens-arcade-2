<!-- What the player's assistant has to say. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		top: number;
		height: number;
		/** Smaller letters, for when there's a lot to tell. */
		long?: boolean;
		children: Snippet;
	}
	let { top, height, long = false, children }: Props = $props();
</script>

<div class="mack" class:long style:top="{top}px" style:height="{height}px">
	{@render children()}
</div>

<style>
	.mack {
		position: absolute;
		inset: 0 0 auto;
		padding: 32px 70px;
		background: var(--paper);
		color: #1b2327;
		font-size: 31px;
		font-weight: 600;
		line-height: 1.36;
	}

	.mack.long {
		padding: 30px 70px;
		font-size: 24.5px;
	}

	.mack :global(p) {
		max-width: 1240px;
	}

	.mack :global(p + p) {
		margin-top: 14px;
	}
</style>
