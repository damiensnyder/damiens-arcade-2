<!-- A team in a row, each mutant with his levels, and the one that's picked in full. -->
<script lang="ts">
	import {
		MAX_LEVEL,
		PARTS,
		PART_NAMES,
		PART_USES,
		PRICES,
		cents,
		costOf,
		money,
		swapCost,
		type Mutant,
		type Part
	} from '../../parts.js';
	import { clothesOf, colorsOf, inkOn, laneOf } from '../colors.js';
	import Figure from '../Figure.svelte';
	import { anchorsOf } from '../figure.js';
	import { useStage } from '../stage.svelte.js';
	import LevelColumn from './LevelColumn.svelte';

	interface Props {
		team: string;
		mutants: readonly Mutant[];
		top: number;
		/** Whether pointing at a part says what it's for. */
		explains?: boolean;
		/** Given for the player's own team. */
		edit?: {
			rename: (man: number, name: string) => void;
			swap: (man: number, part: Part, level: number) => void;
			/** Why he can't have it, or null. */
			problem: (man: number, part: Part, level: number) => string | null;
		};
	}
	let { team, mutants, top, explains = true, edit }: Props = $props();

	/** The names of the parts, on both sides. */
	const EDGE = 84;
	const POPUP = 392;
	/** Where each label stands, from the top. */
	const LEFT: Partial<Record<Part, number>> = { brains: 0.03, arms: 0.3, hips: 0.56, feet: 0.8 };
	const RIGHT: Partial<Record<Part, number>> = {
		eyes: 0.05,
		pecs: 0.235,
		abs: 0.42,
		hands: 0.605,
		legs: 0.79
	};

	let picked = $state(0);
	let part = $state<Part | null>(null);
	let pinned = $state(false);

	const stage = useStage();
	const count = $derived(mutants.length);
	const man = $derived(Math.min(picked, count - 1));
	const mutant = $derived(mutants[man]);

	const height = $derived(stage.height - top);
	const lane = $derived(Math.floor((768 + stage.wider * 0.7) / (count - 1)));
	const center = $derived(stage.width - 2 * EDGE - lane * (count - 1));
	const row = $derived(Math.min(40 + stage.taller * 0.07, (height - 300) / count + 8, (height - 262) / 9.6));
	const small = $derived(height - 9 * row - 74);

	const x = $derived(EDGE + man * lane);
	const background = $derived(laneOf(team, man));
	const ink = $derived(inkOn(background));
	const tall = $derived(Math.min(height - 76, center * 1.19));
	const wide = $derived(tall * 0.618);
	const labelAt = (p: Part) => 62 + (LEFT[p] ?? RIGHT[p])! * (height - 84);

	const leaders = $derived.by(() => {
		const anchors = anchorsOf(mutant);
		const scale = tall / 356;
		return PARTS.map((p) => ({
			part: p,
			from: [p in LEFT ? 100 : center - 100, labelAt(p) + 46],
			to: [
				(center - wide) / 2 + anchors[p][0] * scale,
				height - tall - 14 + anchors[p][1] * scale
			]
		}));
	});

	const popup = $derived.by(() => {
		if (!part || !explains) return null;
		const level = mutant[part];
		const left = part in LEFT ? x >= POPUP : x + center + POPUP > stage.width;
		const room = edit ? 318 : 190;
		return {
			part,
			level,
			place: left ? `right:${stage.width - x - 2}px` : `left:${x + center - 2}px`,
			top: Math.min(labelAt(part) - 6, height - room),
			problem: edit && level < MAX_LEVEL ? edit.problem(man, part, level + 1) : null
		};
	});

	// moving from a label to its popup may cross another one, so that one has to be meant
	const SETTLE = 130;
	let timer: ReturnType<typeof setTimeout> | undefined;
	function point(to: Part | null) {
		clearTimeout(timer);
		if (pinned || to === part) return;
		if (part && to) timer = setTimeout(() => !pinned && (part = to), SETTLE);
		else part = to;
	}

	function pin(p: Part) {
		clearTimeout(timer);
		pinned = !(pinned && part === p);
		part = p;
	}

	function drop() {
		clearTimeout(timer);
		pinned = false;
		part = null;
	}

	function pick(i: number) {
		picked = i;
		drop();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.target instanceof HTMLInputElement) return;
		if (e.key === 'Escape') drop();
		else if (e.key === 'ArrowRight') pick((man + 1) % count);
		else if (e.key === 'ArrowLeft') pick((man + count - 1) % count);
		else return;
		e.preventDefault();
	}
</script>

<svelte:window {onkeydown} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="roster"
	style:top="{top}px"
	onpointerleave={() => point(null)}
	onpointerdown={(e) => {
		if (e.target instanceof Element && !e.target.closest('.popup, .center button, .center svg')) drop();
	}}
>
	{#each ['left', 'right'] as side (side)}
		<div
			class="labels {side}"
			style:top="{small + 34}px"
			style:width="{EDGE}px"
			style:line-height="{row}px"
			aria-hidden={side === 'right'}
		>
			{#each PARTS as p (p)}
				<div class:on={part === p} style:height="{row}px">{PART_NAMES[p]}</div>
			{/each}
		</div>
	{/each}

	{#each mutants as m, i (i)}
		{#if i === man}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="center"
				style:width="{center}px"
				style:background
				style:color={ink}
				onpointerleave={(e) => {
					const to = e.relatedTarget;
					if (!(to instanceof Element && to.closest('.popup'))) point(null);
				}}
			>
				<div class="figure" style:left="{(center - wide) / 2}px">
					<Figure
						levels={m}
						clothes={clothesOf(team)}
						index={i}
						width={wide}
						height={tall}
						{background}
						{part}
						onpoint={point}
						onpick={pin}
					/>
				</div>
				<svg class="leaders" width={center} {height} aria-hidden="true">
					{#each leaders as { part: p, from, to } (p)}
						<g class:on={part === p}>
							<path d="M{from}L{to}" />
							<circle cx={to[0]} cy={to[1]} />
						</g>
					{/each}
				</svg>
				{#if edit}
					<input
						value={m.name}
						maxlength="22"
						aria-label="Name"
						spellcheck="false"
						autocomplete="off"
						onchange={(e) => {
							edit.rename(i, e.currentTarget.value);
							e.currentTarget.value = mutants[i].name;
						}}
						onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
					/>
				{:else}
					<h2>{m.name}</h2>
				{/if}
				{#each PARTS as p (p)}
					<button
						class="part"
						class:on={part === p}
						class:right={p in RIGHT}
						style:top="{labelAt(p)}px"
						onpointerenter={() => point(p)}
						onclick={() => pin(p)}
					>
						<span>{PART_NAMES[p]}</span>
						<b>{m[p]}</b>
					</button>
				{/each}
			</div>
		{:else}
			{@const color = laneOf(team, i)}
			<button
				class="lane"
				style:width="{lane}px"
				style:background={color}
				style:color={inkOn(color)}
				aria-label={m.name}
				onclick={() => pick(i)}
			>
				<span class="small" style:height="{small}px">
					<Figure
						levels={m}
						clothes={clothesOf(team)}
						index={i}
						width={Math.min(lane * 1.36, small * 0.618)}
						height={Math.min(lane * 2.2, small)}
						background={color}
					/>
				</span>
				<span class="name">{m.name.split(' ').at(-1)}</span>
				<LevelColumn levels={m} colors={colorsOf(team)} {row} {part} />
				<b>{money(costOf(m))}</b>
			</button>
		{/if}
	{/each}

	{#if popup}
		{@const { level } = popup}
		<div
			class="popup"
			style="{popup.place};top:{popup.top}px"
			role="group"
			aria-label={PART_NAMES[popup.part]}
			onpointerenter={() => clearTimeout(timer)}
			onpointerleave={() => point(null)}
		>
			<h3>{PART_NAMES[popup.part]} <b>{level}</b></h3>
			<p>{PART_USES[popup.part]}</p>
			<div class="cost"><span>Service cost</span><b>{money(PRICES[level])}</b></div>
			{#if edit && level < MAX_LEVEL}
				<button
					disabled={!!popup.problem}
					onclick={() => edit.swap(man, popup.part, level + 1)}
				>
					<span>Upgrade: {money(swapCost(level, level + 1))}</span>
					<b>{popup.problem ?? `+${money(cents(PRICES[level + 1] - PRICES[level]))} service`}</b>
				</button>
			{/if}
			{#if edit && level > 1}
				<button onclick={() => edit.swap(man, popup.part, level - 1)}>
					<span>Downgrade: recoup {money(-swapCost(level, level - 1))}</span>
					<b>−{money(cents(PRICES[level] - PRICES[level - 1]))} service</b>
				</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.roster {
		position: absolute;
		inset: 0 0 0;
		display: flex;
		padding: 0 84px;
	}

	.labels {
		position: absolute;
		font-size: 18px;
		font-weight: 700;
		color: var(--muted);
	}

	.labels.left {
		left: 0;
		text-align: right;
	}

	.labels.right {
		right: 0;
	}

	.labels div {
		padding: 0 11px;
	}

	.labels .on {
		background: var(--yellow);
		color: var(--ink);
	}

	/* a button that isn't a flexbox puts what's in it halfway down, and the levels have to line up with their names */
	.lane {
		position: relative;
		display: flex;
		flex: none;
		flex-direction: column;
		justify-content: flex-start;
		align-items: stretch;
		height: 100%;
		overflow: hidden;
		text-align: center;
		--level-size: calc(22px + var(--taller) * 0.03);
	}

	.lane:hover {
		filter: brightness(1.1);
	}

	.small {
		display: flex;
		flex: none;
		align-items: flex-end;
		justify-content: center;
		margin-top: 4px;
	}

	.name {
		flex: none;
		height: 28px;
		padding: 0 2px;
		margin-top: 2px;
		overflow: hidden;
		text-overflow: ellipsis;
		font-size: 15.5px;
		font-weight: 700;
		line-height: 28px;
		white-space: nowrap;
	}

	.lane > b {
		position: absolute;
		inset: auto 0 8px;
		font-size: 18px;
	}

	.center {
		position: relative;
		flex: none;
		height: 100%;
		overflow: hidden;
	}

	.figure {
		position: absolute;
		bottom: 14px;
	}

	.leaders {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.leaders path {
		stroke: currentColor;
		stroke-width: 2;
		opacity: 0.55;
	}

	.leaders circle {
		fill: currentColor;
		r: 4.5px;
	}

	.leaders .on path {
		stroke-width: 4;
		opacity: 1;
	}

	.leaders .on circle {
		r: 7px;
	}

	input,
	h2 {
		position: absolute;
		top: 10px;
		left: 50%;
		z-index: 3;
		width: 420px;
		translate: -50%;
		border-bottom: 3px solid transparent;
		background: none;
		text-align: center;
		font-size: 31px;
		font-weight: 900;
		line-height: 42px;
		letter-spacing: -0.02em;
	}

	input:hover,
	input:focus {
		border-color: currentColor;
		outline: none;
	}

	.part {
		position: absolute;
		left: 0;
		z-index: 2;
		width: 104px;
		height: 92px;
		padding: 0 14px;
	}

	.part.right {
		right: 0;
		left: auto;
		text-align: right;
	}

	.part span {
		display: block;
		font-size: 19px;
		font-weight: 700;
		line-height: 1.1;
	}

	.part b {
		display: block;
		font-size: 46px;
		font-weight: 900;
		line-height: 1;
	}

	.part.on {
		background: var(--yellow);
		color: var(--ink);
	}

	.popup {
		position: absolute;
		z-index: 7;
		width: 392px;
		padding-top: 18px;
		background: #fff;
		color: var(--ink);
	}

	.popup h3 {
		display: flex;
		justify-content: space-between;
		margin: 0 22px;
		font-size: 28px;
		font-weight: 900;
	}

	.popup p {
		margin: 6px 22px 12px;
		font-size: 19px;
		line-height: 1.32;
	}

	.cost {
		display: flex;
		justify-content: space-between;
		padding: 0 22px 14px;
		font-size: 19px;
	}

	.popup button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		height: 64px;
		padding: 0 18px 0 22px;
		border-top: 2px solid #fff;
		background: var(--ink);
		color: #fff;
		font-size: 18px;
		font-weight: 800;
		line-height: 1.15;
	}

	.popup button b {
		font-size: 16px;
		font-weight: 600;
		white-space: nowrap;
	}

	.popup button:hover {
		background: var(--yellow);
		color: var(--ink);
	}

	.popup button:disabled {
		background: #e3e5e6;
		color: #5d676c;
	}
</style>
