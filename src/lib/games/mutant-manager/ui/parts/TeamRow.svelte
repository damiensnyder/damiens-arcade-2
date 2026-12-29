<!-- A row in a team's colors, from edge to edge. The one that's picked opens where it stands. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { teamStyle } from '../colors.js';

	interface Props {
		/** None for a week off. */
		team: string | null;
		label?: string;
		/** Instead of the team's own color. */
		color?: string;
		framed?: boolean;
		open?: boolean;
		/** How tall it is when open, and how much of that is the line itself. */
		size: number;
		head: number;
		href?: string;
		onpick?: () => void;
		children: Snippet;
		inside?: Snippet;
	}
	let {
		team,
		label,
		color,
		framed = false,
		open = false,
		size,
		head,
		href,
		onpick,
		children,
		inside
	}: Props = $props();
</script>

<div
	class="row"
	class:framed
	style={team ? teamStyle(team) : '--main:#2a3236;--on-main:#fff;--second:#2a3236;--on-second:#fff'}
	style:background={color}
	style:flex={open ? `0 0 ${size}px` : undefined}
>
	{#if href}
		<a
			class="hit"
			{href}
			aria-label={label}
			aria-expanded={open}
			data-sveltekit-replacestate
			data-sveltekit-noscroll
			data-sveltekit-keepfocus
		></a>
	{:else if onpick}
		<button class="hit" onclick={onpick} aria-label={label} aria-expanded={open}></button>
	{/if}
	<div class="line" style:height={open ? head + 'px' : undefined}>{@render children()}</div>
	{#if open && inside}
		<div class="inside" style:top="{head}px">{@render inside()}</div>
	{/if}
</div>

<style>
	.row {
		position: relative;
		flex: 1 1 0;
		min-height: 0;
		overflow: hidden;
		background: var(--main);
		color: var(--on-main);
		box-shadow:
			inset 22px 0 0 var(--second),
			inset 0 -1px 0 #0002;
	}

	.framed::after {
		content: '';
		position: absolute;
		inset: 0;
		box-shadow: inset 0 0 0 5px var(--yellow);
		pointer-events: none;
	}

	.hit {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 100%;
	}

	.hit:hover {
		background: #ffffff1c;
	}

	/* What's in it is placed from the left or the right, and centered up and down. */
	.line {
		position: relative;
		height: 100%;
		container-type: size;
		line-height: 1;
	}

	.line > :global(*) {
		position: absolute;
		top: 50%;
		translate: 0 -50%;
		white-space: nowrap;
	}

	.line > :global(.rank) {
		left: 22px;
		width: 66px;
		text-align: center;
		font-size: 24px;
		font-weight: 900;
	}

	.line > :global(.when) {
		left: 46px;
		font-size: 23px;
	}

	.line > :global(.name) {
		left: 236px;
		font-size: min(36px, 60cqh);
		line-height: 1.1;
	}

	.line > :global(.rank ~ .name) {
		left: 96px;
	}

	.line > :global(.record) {
		left: calc(830px + var(--wider) / 2);
		font-size: 28px;
		font-weight: 900;
	}

	.line > :global(.second),
	.line > :global(.third) {
		left: calc(930px + var(--wider) / 2);
		font-size: 24px;
		font-weight: 600;
	}

	.line > :global(.third) {
		left: calc(1020px + var(--wider) / 2);
	}

	.line > :global(.end) {
		right: 34px;
		font-size: 22px;
		font-weight: 600;
	}

	.inside {
		position: absolute;
		inset: 0 0 0 22px;
		z-index: 2;
	}
</style>
