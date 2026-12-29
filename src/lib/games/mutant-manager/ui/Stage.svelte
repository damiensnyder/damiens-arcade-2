<script lang="ts">
	import type { Snippet } from 'svelte';
	import { provideStage } from './stage.svelte.js';

	let { children }: { children: Snippet } = $props();
	const stage = provideStage();
	let width = $state(0);
	let height = $state(0);

	$effect.pre(() => {
		if (width && height) stage.fit(width, height);
	});
</script>

<div class="window" bind:clientWidth={width} bind:clientHeight={height}>
	<div
		class="fit"
		style:width="{stage.width * stage.scale}px"
		style:height="{stage.height * stage.scale}px"
	>
		<div class="mutant stage" style={stage.style} style:transform="scale({stage.scale})">
			{#if width}
				{@render children()}
			{/if}
		</div>
	</div>
</div>

<style>
	.window {
		width: 100%;
		height: 100dvh;
		display: flex;
		align-items: safe center;
		justify-content: safe center;
		overflow: auto hidden;
		background: #0b0f12;
	}

	.fit {
		display: block;
		flex: none;
		overflow: hidden;
	}

	.stage {
		display: block;
		position: relative;
		width: var(--width);
		height: var(--height);
		transform-origin: 0 0;
		overflow: clip;
		background: #12181c;
	}
</style>
