<!-- Every drive of a game, and every snap in it. -->
<script lang="ts">
	import { isTaped, type Drive } from '../sim/log.js';
	import type { Team } from '../sim/game.js';
	import type { Kit } from '../ui/colors.js';
	import { number, score } from '../ui/text.js';
	import { downText, driveText, snapText } from './words.js';

	interface Props {
		drives: readonly Drive[];
		/** Whose team is on the left of the scoreboard. */
		left: Team;
		names: readonly [string, string];
		kits: readonly [Kit, Kit];
		/** The snap that's on the field, counted through the whole game, and what to do when another is picked. */
		at?: number | null;
		onpick?: (snap: number) => void;
	}
	let { drives, left, names, kits, at = null, onpick }: Props = $props();

	const signed = (v: number) => (Math.round(v) > 0 ? '+' : '') + number(Math.round(v));
	/** How many snaps came before each drive. A return belongs to the snap before it. */
	const before = $derived.by(() => {
		let n = 0;
		return new Map(
			drives.map((d, i) => {
				const first = n;
				n += d.snaps.filter(isTaped).length;
				return [d, { i, first: d.snaps[0]?.returned ? first - 1 : first }];
			})
		);
	});
	/** While a game goes on, the last drive comes first. */
	const shown = $derived(onpick ? drives : drives.toReversed());

	let list: HTMLDivElement;
	$effect(() => {
		if (at === null) return;
		const row = list.querySelector<HTMLElement>('[aria-current]');
		if (!row) return;
		const top = row.offsetTop - list.offsetTop;
		if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - 60)
			list.scrollTop = top - 90;
	});
</script>

<div class="scrolls" bind:this={list}>
	{#each shown as drive (before.get(drive)?.i)}
		{@const seat = drive.offense === left ? 0 : 1}
		{@const { first } = before.get(drive)!}
		<section>
			<h3>
				<i style:background={kits[seat].tile} style:color={kits[seat].onTile}>{names[seat]}</i>
				<span>{driveText(drive)}</span>
				<b>{score(drive.score[left], drive.score[left ? 0 : 1])}</b>
			</h3>
			{#each drive.snaps as snap, i (i)}
				<svelte:element
					this={onpick ? 'button' : 'div'}
					class="snap"
					class:touchdown={snap.points > 0}
					class:named={snap.name}
					role={onpick ? 'button' : undefined}
					aria-current={at === first + i ? 'true' : undefined}
					onclick={onpick && (() => onpick(first + i))}
				>
					<span class="down">{downText(snap)}</span>
					{#if snap.name}<span>{snap.name}</span>{/if}
					<span>{snapText(snap)}</span>
					<b>{signed(snap.yards)}</b>
				</svelte:element>
			{/each}
		</section>
	{/each}
</div>

<style>
	.scrolls {
		position: relative;
		flex: 1;
		min-height: 0;
		margin: 14px -10px 0 0;
		padding-right: 10px;
		overscroll-behavior: contain;
	}

	section {
		margin-bottom: 16px;
	}

	h3 {
		display: flex;
		align-items: center;
		gap: 14px;
		height: 38px;
		margin-bottom: 4px;
		padding-right: 14px;
		overflow: hidden;
		border-radius: 7px;
		background: #33424d;
		font-size: 21px;
	}

	h3 i {
		display: flex;
		align-items: center;
		align-self: stretch;
		min-width: 116px;
		padding: 0 14px;
		font-family: var(--font);
		font-size: 17px;
		font-weight: 900;
	}

	h3 b {
		margin-left: auto;
		font-family: var(--font);
		font-size: 19px;
		font-weight: 900;
	}

	.snap {
		display: grid;
		grid-template-columns: 96px 1fr 52px;
		align-items: center;
		gap: 10px;
		width: 100%;
		height: 31px;
		padding: 0 14px;
		font-size: 19px;
		white-space: nowrap;
	}

	.snap.named {
		grid-template-columns: 96px 186px 1fr 52px;
	}

	.snap span {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.down {
		color: var(--muted);
	}

	.snap b {
		font-family: var(--font);
		font-size: 17px;
		font-weight: 900;
		text-align: right;
	}

	.touchdown {
		color: var(--yellow);
	}

	button.snap {
		height: 36px;
		border-radius: 6px;
	}

	button.snap:hover {
		background: #33424d;
	}

	button.snap[aria-current] {
		background: var(--yellow);
		color: var(--slate);
	}

	[aria-current] .down {
		color: inherit;
	}
</style>
