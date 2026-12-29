<!-- Mack talking over the field. -->
<script lang="ts">
	let { text, top = 0, ondone }: { text: string; top?: number; ondone?: () => void } = $props();
</script>

<div style:top="{top}px" class:small={ondone}>
	<p>{text}</p>
	{#if ondone}<button onclick={ondone}>Got it</button>{/if}
</div>

<style>
	div {
		position: absolute;
		left: 0;
		z-index: 7;
		width: var(--field);
		padding: 20px 28px;
		background: var(--paper);
		color: #1b2327;
		font-size: 24px;
		font-weight: 600;
		line-height: 1.35;
	}

	.small {
		font-size: 21px;
	}

	button {
		height: 52px;
		margin: 14px 0 0 auto;
		padding: 0 40px;
		background: var(--yellow);
		color: var(--ink);
		font-size: 24px;
		font-weight: 900;
	}

	button:hover {
		background: var(--yellow-light);
	}
</style>
