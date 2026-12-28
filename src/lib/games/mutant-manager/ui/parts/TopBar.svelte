<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title?: string;
		back: string;
		/** Between the way back and the title. */
		children?: Snippet;
	}
	let { title = '', back, children }: Props = $props();
</script>

<nav class="bar">
	<a href={back}>Back</a>
	{#if title}<h1>{title}</h1>{/if}
	{@render children?.()}
</nav>

<style>
	h1 {
		align-self: center;
		margin-left: 10px;
		font-size: 24px;
		font-weight: 800;
	}
</style>
