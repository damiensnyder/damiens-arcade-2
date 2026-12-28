<script lang="ts">
	import { money } from '../../parts.js';

	let { pay, cap }: { pay: number; cap: number } = $props();
</script>

<div class="meter" class:over={pay > cap}>
	<i style:width="{Math.min(1, pay / cap) * 100}%"></i>
	<span>Service cost: <b>{money(pay)}</b> / {money(cap)}</span>
</div>

<style>
	.meter {
		position: relative;
		display: grid;
		align-items: center;
		width: 480px;
		height: 100%;
		padding: 0 24px;
		background: var(--slate);
		font-size: 20px;
		font-weight: 600;
		white-space: nowrap;
	}

	i {
		position: absolute;
		inset: 0 auto 0 0;
		background: #3f8f4a;
	}

	.over i {
		background: var(--red);
	}

	span {
		position: relative;
	}

	b {
		margin-right: 4px;
		font-size: 25px;
		font-weight: 900;
	}
</style>
