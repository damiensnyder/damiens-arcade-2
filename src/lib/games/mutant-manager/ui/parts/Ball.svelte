<script lang="ts">
	let { hollow = false }: { hollow?: boolean } = $props();
</script>

<svg class:hollow viewBox="0 0 20 13" aria-hidden="true">
	<path
		class="leather"
		d="M1 6.5C4 1.5 7 .8 10 .8s6 .7 9 5.7c-3 5-6 5.7-9 5.7s-6-.7-9-5.7z"
	/>
	<path class="laces" d="M6.5 6.5h7" />
</svg>

<style>
	svg {
		display: block;
		flex: none;
		width: 19px;
		height: 13px;
	}

	.leather {
		fill: #c9773c;
	}

	.hollow .leather {
		fill: none;
		stroke: #c9773c;
		stroke-width: 1.6;
	}

	.laces {
		stroke: #fff;
		stroke-width: 1.5;
		stroke-linecap: round;
	}
</style>
