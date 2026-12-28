<script lang="ts">
	import type { Levels, Part } from '../parts.js';
	import type { Clothes } from './colors.js';
	import { drawFigure, pointAt } from './figure.js';

	interface Props {
		levels: Levels;
		clothes: Clothes;
		/** From 0. He wears one more. */
		index: number;
		width: number;
		height: number;
		/** What he stands on, so that the parts not pointed at can fade into it. */
		background?: string;
		part?: Part | null;
		/** Shows only this much of the picture. */
		viewBox?: string;
		onpoint?: (part: Part | null) => void;
		onpick?: (part: Part) => void;
	}
	let {
		levels,
		clothes,
		index,
		width,
		height,
		background = '#12181c',
		part = null,
		viewBox = '0 0 220 356',
		onpoint,
		onpick
	}: Props = $props();

	const layers = $derived(drawFigure(levels, clothes, index));
	const shown = $derived(part ? pointAt(layers, part, background) : layers);
	const touches = $derived(!!onpoint || !!onpick);
</script>

<!-- The labels beside him do the same for the keyboard. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_mouse_events_have_key_events -->
<svg {viewBox} {width} {height} aria-hidden="true">
	{#each shown as layer, i (i)}
		<g
			class:touches={touches && layer.part}
			onpointerover={onpoint && layer.part ? () => onpoint(layer.part) : undefined}
			onclick={onpick && layer.part ? () => onpick(layer.part!) : undefined}
		>
			{#each layer.shapes as s, j (j)}
				<path
					d={s.d}
					fill={s.fill ?? 'none'}
					stroke={s.stroke}
					stroke-width={s.width}
					transform={s.turn}
				/>
			{/each}
			{#if layer.number}
				<text x="110" y={layer.number.y} font-size={layer.number.size} fill={layer.number.color}>
					{index + 1}
				</text>
			{/if}
		</g>
	{/each}
</svg>

<style>
	svg {
		display: block;
		flex: none;
	}

	path {
		stroke-linecap: round;
	}

	text {
		text-anchor: middle;
		font-family: var(--font);
		font-weight: 900;
	}

	.touches {
		cursor: pointer;
	}
</style>
