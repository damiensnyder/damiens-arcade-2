<!-- What the player's assistant has to say. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** From the bottom of the stage. */
		bottom?: number;
		height: number;
		/** Smaller letters, for when there's a lot to tell. */
		long?: boolean;
		children: Snippet;
	}
	let { bottom = 120, height, long = false, children }: Props = $props();
</script>

<div class="mack" class:long style:bottom="{bottom}px" style:height="{height}px">
	{@render children()}
</div>

<style>
	.mack {
		position: absolute;
		inset: auto 0 0;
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
