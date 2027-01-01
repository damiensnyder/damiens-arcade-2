<script lang="ts">
	import type { Snippet } from 'svelte';
	import TeamTag from './TeamTag.svelte';

	interface Props {
		label: string;
		team?: string | null;
		open?: boolean;
		onpick: () => void;
		children?: Snippet;
	}
	let { label, team = null, open = false, onpick, children }: Props = $props();
</script>

<header>
	<button onclick={onpick} aria-expanded={open}>
		{#if team}<TeamTag {team} />{/if}
		<span class:long={label.length > 32}>{label}</span>
	</button>
	{@render children?.()}
</header>

<style>
	header {
		position: absolute;
		inset: 64px 0 auto;
		z-index: 5;
		display: flex;
		align-items: center;
		height: 56px;
		background: var(--ink);
	}

	button {
		display: flex;
		align-items: center;
		gap: 14px;
		height: 56px;
		padding: 0 24px;
		font-size: 26px;
		font-weight: 800;
	}

	.long {
		font-size: 19px;
	}

	button::after {
		content: '';
		width: 11px;
		height: 11px;
		border: solid currentColor;
		border-width: 0 4px 4px 0;
		transform: rotate(45deg) translate(-3px, -3px);
	}

	button:hover {
		background: var(--panel);
	}
</style>
