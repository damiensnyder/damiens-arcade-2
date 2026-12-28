<script lang="ts">
	import { teamStyle } from '../colors.js';

	let { team, width = 30, height = 30 }: { team: string; width?: number; height?: number } =
		$props();
</script>

<i style="{teamStyle(team)};width:{width}px;height:{height}px"></i>

<style>
	i {
		display: inline-block;
		flex: none;
		background: var(--main);
		box-shadow: inset 5px 0 0 var(--second);
	}
</style>
