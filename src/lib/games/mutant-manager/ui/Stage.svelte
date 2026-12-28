<script lang="ts">
	import type { Snippet } from 'svelte';
	import { HEIGHT, WIDTH, provideStage } from './stage.svelte.js';

	let { children }: { children: Snippet } = $props();
	const stage = provideStage();
	let width = $state(0);
	let height = $state(0);

	/** On a narrow phone it stays large enough to read, and scrolls sideways. */
	const SMALLEST = 0.5;

	$effect.pre(() => {
		if (!width || !height) return;
		const fit = Math.min(width / WIDTH, height / HEIGHT);
		stage.scale = width < 600 ? Math.max(fit, SMALLEST) : fit;
	});
</script>

<div class="window" bind:clientWidth={width} bind:clientHeight={height}>
	<div
		class="fit"
		style:width="{WIDTH * stage.scale}px"
		style:height="{HEIGHT * stage.scale}px"
	>
		<div class="mutant stage" style:transform="scale({stage.scale})">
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
		width: 1440px;
		height: 810px;
		transform-origin: 0 0;
		overflow: clip;
		background: #12181c;
	}
</style>
