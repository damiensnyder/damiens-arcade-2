<!-- How a play did in a hundred snaps. -->
<script lang="ts">
	import type { Tested } from '../worker/protocol.js';
	import { useStage } from '../ui/stage.svelte.js';
	import { number } from '../ui/text.js';

	let { results, yardsToGo }: { results: readonly Tested[]; yardsToGo: number } = $props();

	const LOWEST = -10;
	const stage = useStage();
	const tallest = $derived(190 + stage.taller);

	const isTurnover = ({ outcome }: Tested) => outcome === 'interception' || outcome === 'fumble';
	const isTouchdown = ({ outcome }: Tested) => outcome === 'td';
	const yardsOf = ({ outcome, yards }: Tested) =>
		outcome === 'incomplete' || outcome === 'interception' ? 0 : yards;

	const average = $derived(results.reduce((sum, r) => sum + yardsOf(r), 0) / results.length);
	const touchdowns = $derived(results.filter(isTouchdown).length);
	/** Snaps by the yards they gained, two yards to a bar. */
	const bars = $derived.by(() => {
		const list = [];
		for (let from = LOWEST; from < yardsToGo; from += 2) list.push({ from, count: 0 });
		for (const r of results) {
			if (isTouchdown(r)) continue;
			const i = Math.floor((yardsOf(r) - LOWEST) / 2);
			list[Math.min(list.length - 1, Math.max(0, i))].count++;
		}
		return list;
	});
	const most = $derived(Math.max(touchdowns, 1, ...bars.map((b) => b.count)));
	const height = (count: number) => (count ? Math.max(3, (count / most) * tallest) : 0);

	const share = (is: (r: Tested) => boolean) =>
		Math.round((results.filter(is).length / results.length) * 100) + '%';
	const shares = $derived(
		(
			[
				['Turnover', isTurnover],
				['Lost yards', (r) => plain(r) && Math.round(yardsOf(r)) < 0],
				['Gained yards', (r) => plain(r) && Math.round(yardsOf(r)) > 0],
				['Touchdown', isTouchdown]
			] as [string, (r: Tested) => boolean][]
		).map(([label, is]) => [label, share(is)] as const)
	);
	const plain = (r: Tested) => !isTurnover(r) && !isTouchdown(r);
</script>

<p class="average">
	<b>{average > 0 ? '+' : ''}{number(average, 1)}</b> yards per play
</p>
<div class="bars">
	{#each bars as { from, count } (from)}
		<div class:zero={!from} title="{number(from)} to {number(from + 1)} yards: {count}">
			<i style:height="{height(count)}px"></i>
		</div>
	{/each}
	<div class="touchdown" title="Touchdown: {touchdowns}">
		<i style:height="{height(touchdowns)}px"></i>
	</div>
</div>
<div class="axis">
	{#each bars as { from } (from)}<span>{from % 10 ? '' : number(from)}</span>{/each}
	<span class="touchdown">TD</span>
</div>
<div class="shares">
	{#each shares as [label, value] (label)}<div><b>{value}</b>{label}</div>{/each}
</div>

<style>
	.average {
		display: flex;
		align-items: baseline;
		gap: 14px;
		margin: 14px 18px;
		font-size: 19px;
	}

	.average b {
		font-size: 60px;
		font-weight: 900;
		line-height: 1;
	}

	.bars,
	.axis {
		display: flex;
		gap: 2px;
		margin: 0 18px;
	}

	.bars {
		height: calc(196px + var(--taller));
		border-bottom: 2px solid #51636f;
	}

	.bars div {
		display: flex;
		flex: 1;
		align-items: flex-end;
		height: 100%;
	}

	i {
		width: 100%;
		background: #d5dde1;
	}

	.bars div:hover i {
		background: #fff;
	}

	.bars .zero {
		border-left: 2px solid #51636f;
	}

	.bars .touchdown,
	.axis .touchdown {
		flex: 1.6;
		margin-left: 12px;
	}

	.touchdown i {
		background: var(--yellow);
	}

	.axis {
		padding-top: 7px;
		font-size: 15px;
		font-weight: 900;
		line-height: 1;
		color: var(--muted);
	}

	.axis span {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
	}

	.axis .touchdown {
		text-align: center;
		color: var(--yellow);
	}

	.shares {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 10px;
		margin: 26px 18px 0;
		font-size: 16px;
		color: var(--muted);
	}

	.shares b {
		display: block;
		margin-bottom: 6px;
		font-size: 34px;
		font-weight: 900;
		line-height: 1;
		color: #fff;
	}
</style>
