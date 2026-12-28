<!-- A small picture of a play, or of a formation. -->
<script lang="ts">
	import { sizeOf, type PlayModel, type Side, type Spot } from '../../plays/model.js';
	import { defenseLines, linesOf, pictureWidth, type Line } from '../../plays/routes.js';
	import type { PlayerId } from '../../sim/play.js';

	interface Props {
		side: Side;
		play: PlayModel;
		/** What a defense is drawn up against. */
		offense: PlayModel;
		/** Only where everybody lines up. */
		bare?: boolean;
		/** Only what one man does. */
		only?: PlayerId | null;
	}
	let { side, play, offense, bare = false, only = null }: Props = $props();

	const width = $derived(pictureWidth(sizeOf(play)));
	const top = $derived((11 * width) / 35);
	const height = $derived((19.8 * width) / 35);
	/** Where the line of scrimmage is. */
	const line = $derived(side === 'O' ? top : height - 4.3);

	const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
	const X = (x: number) => width / 2 + x;
	const Y = (y: number) => line - y;
	const n = (v: number) => v.toFixed(2);
	const path = (points: Spot[]) => 'M' + points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');

	const attack = $derived(side === 'O' && !bare ? linesOf(play) : null);
	const coverage = $derived(side === 'D' ? defenseLines(play, offense) : null);
	const men = $derived(
		Object.entries(play.players).map(([id, { align }]) => ({ id: id as PlayerId, at: align }))
	);
	/** The star's lines are drawn over the others'. */
	const lines = $derived(
		(attack?.lines ?? [])
			.filter((l) => !only || l.id === only)
			.sort((a, b) => +(a.id === attack!.star) - +(b.id === attack!.star))
	);

	const handoffs = $derived(only ? [] : (attack?.handoffs ?? []));

	function shapes({ points, end }: Line): { line: string; head: string | null; ring: Spot | null } {
		const at = points.map(
			([x, y]): Spot => [clamp(X(x), 0.6, width - 0.6), clamp(Y(y), 0.8, height - 0.5)]
		);
		const [a, b] = at.slice(-2);
		const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
		const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
		const line = path(at);
		if (end === 'arrow')
			return {
				line,
				head:
					path([
						[b[0] + ux * 0.9, b[1] + uy * 0.9],
						[b[0] - ux * 0.7 - uy, b[1] - uy * 0.7 + ux],
						[b[0] - ux * 0.7 + uy, b[1] - uy * 0.7 - ux]
					]) + 'Z',
				ring: null
			};
		if (end === 'open') return { line, head: null, ring: b };
		if (!end) return { line, head: null, ring: null };
		const bar = path([
			[b[0] - uy * 0.9, b[1] + ux * 0.9],
			[b[0] + uy * 0.9, b[1] - ux * 0.9]
		]);
		return { line: line + bar, head: null, ring: null };
	}
</script>

<svg viewBox="0 0 {width} {n(height)}" aria-hidden="true">
	<path class="scrimmage" d="M0 {n(line)}H{width}" />
	{#each coverage?.zones ?? [] as z, i (i)}
		{@const x0 = z.x0 === -Infinity ? 0 : X(z.x0)}
		{@const x1 = z.x1 === Infinity ? width : X(z.x1)}
		{@const y0 = Math.max(0, z.y1 === Infinity ? 0 : Y(z.y1))}
		{@const y1 = Math.min(height, z.y0 === -Infinity ? height : Y(z.y0))}
		<rect x={x0} y={y0} width={Math.max(0.5, x1 - x0)} height={Math.max(0.5, y1 - y0)} rx=".6" />
	{/each}
	{#each coverage?.paths ?? [] as p, i (i)}
		<path class="line cover" d={path(p.map(([x, y]) => [X(x), Y(y)]))} />
	{/each}
	{#each lines as l, i (i)}
		{@const { line, head, ring } = shapes(l)}
		<g class="line" class:star={l.id === attack!.star} class:block={l.end === 'block'}>
			<path d={line} />
			{#if head}<path class="full" d={head} />{/if}
			{#if ring}<circle class="full" cx={ring[0]} cy={ring[1]} r=".7" />{/if}
		</g>
	{/each}
	{#each handoffs as [from, to], i (i)}
		{@const [a, b] = [from, to].map((id) => play.players[id].align)}
		<path class="line" d={path([[X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])]])} />
	{/each}
	{#each coverage ? coverage.spots : men.map((m) => m.at) as at, i (i)}
		<circle class="man {side}" cx={X(at[0])} cy={Math.max(1, Y(at[1]))} r={bare ? 1.05 : 0.9} />
	{/each}
</svg>

<style>
	svg {
		display: block;
		width: 100%;
		height: 100%;
	}

	path {
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.scrimmage {
		stroke: #fff8;
		stroke-width: 0.22;
	}

	.line {
		stroke: #fff;
		stroke-width: 0.5;
	}

	.line.cover {
		stroke-width: 0.55;
	}

	.line.block {
		stroke: #ffffffb0;
		stroke-width: 0.42;
	}

	.full {
		fill: #fff;
	}

	.line.star {
		stroke: var(--yellow);
		stroke-width: 0.8;
	}

	.star .full {
		fill: var(--yellow);
	}

	rect {
		fill: #ffffff26;
		stroke: #ffffff8c;
		stroke-width: 0.25;
	}

	.man {
		fill: var(--dots, #fff);
	}

	.man.D {
		fill: var(--paper);
	}
</style>
