<script lang="ts">
	let { onclick, large = false }: { onclick: () => void; large?: boolean } = $props();
</script>

<button class:large aria-label="Swap sides" title="Swap sides" {onclick}>
	<svg viewBox="0 0 26 22" aria-hidden="true">
		<path d="M3 7h19M17 2l5 5-5 5M23 15H4M9 10l-5 5 5 5" />
	</svg>
</button>

<style>
	button {
		position: absolute;
		top: 48px;
		left: 50%;
		z-index: 6;
		display: grid;
		place-items: center;
		width: 52px;
		height: 40px;
		margin-left: -52px;
		background: var(--ink);
	}

	button:hover {
		background: var(--panel-light);
	}

	svg {
		width: 26px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	button.large {
		top: 64px;
		left: var(--side);
		width: 104px;
		height: 112px;
		margin: 0;
	}

	.large svg {
		width: 44px;
		height: 38px;
	}
</style>
