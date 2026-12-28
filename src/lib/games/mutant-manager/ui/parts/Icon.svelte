<script lang="ts">
	const PATHS = {
		back: 'M11 4.5 4.5 11l6.5 6.5M5 11h13',
		undo: 'M8 4 4 8l4 4M4.5 8H13a5 5 0 0 1 0 10H8',
		redo: 'm14 4 4 4-4 4M17.5 8H9a5 5 0 0 0 0 10h5',
		copy: 'M10 8h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2M14 4.5H6A1.5 1.5 0 0 0 4.5 6v8',
		trash: 'M4 6h14M8.5 6V4h5v2M6 6l1 12h8l1-12',
		cross: 'm6 6 10 10M16 6 6 16',
		up: 'M11 17V5M6 10l5-5 5 5'
	};

	let { name, size = 22 }: { name: keyof typeof PATHS; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true">
	<path d={PATHS[name]} />
</svg>

<style>
	svg {
		display: block;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.6;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
