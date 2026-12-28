<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import PlayDiagram from './PlayDiagram.svelte';

	interface Props extends HTMLButtonAttributes {
		name: string;
		picture: ComponentProps<typeof PlayDiagram> | null;
		/** What's wrong with it. */
		tag?: string | false | null;
		picked?: boolean;
	}
	let { name, picture, tag, picked = false, ...rest }: Props = $props();
</script>

<button class:picked {...rest}>
	<div>
		{#if picture}<PlayDiagram {...picture} />{/if}
		{#if tag}<em>{tag}</em>{/if}
	</div>
	<span>{name}</span>
</button>

<style>
	button {
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		border-radius: var(--corner, 0);
		background: #56893c;
	}

	div {
		position: relative;
		flex: 1;
		min-height: 0;
		padding: 2px 6px 0;
	}

	span {
		flex: none;
		height: var(--name-height, 32px);
		padding: 0 12px;
		overflow: hidden;
		background: var(--paper);
		color: var(--slate);
		font-family: var(--marker);
		font-size: var(--name-size, 19px);
		font-weight: 400;
		line-height: var(--name-height, 32px);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	button:hover {
		background: #649b47;
	}

	button:hover span {
		background: #fff;
	}

	button:disabled {
		pointer-events: none;
	}

	button:disabled :global(svg) {
		opacity: 0.35;
	}

	.picked {
		outline: 4px solid var(--yellow);
	}

	.picked span,
	.picked:hover span {
		background: var(--yellow);
	}

	em {
		position: absolute;
		top: 6px;
		right: 6px;
		padding: 3px 8px;
		border-radius: calc(var(--corner, 0px) * 0.7);
		background: #ff9d8c;
		color: var(--slate);
		font-family: var(--font);
		font-size: 14px;
		font-weight: 700;
		line-height: 1.2;
	}
</style>
