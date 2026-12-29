<!-- What the player's team can still change before the snap. -->
<script lang="ts">
	import type { Editor } from '../editor/editor.svelte.js';
	import StepList from '../editor/StepList.svelte';
	import type { Mutant } from '../parts.js';
	import { numberOf } from '../plays/edit.js';
	import type { PlayerId } from '../sim/play.js';
	import type { Kit } from '../ui/colors.js';
	import JerseyRow from './JerseyRow.svelte';

	interface Props {
		editor: Editor;
		mutants: readonly Mutant[];
		kit: Kit;
		flipped?: boolean;
		/** On defense. */
		onflip?: () => void;
		onready: () => void;
	}
	let { editor, mutants, kit, flipped = false, onflip, onready }: Props = $props();

	const idOf = (man: number) => `p${man + 1}` as PlayerId;
	const { man, me } = $derived(editor);
	const left = $derived(man ? editor.changesLeft(man) : 0);
	const all = $derived(man ? editor.changesFor(man) : 0);
</script>

<header>
	<h2>Pre-snap adjustments</h2>
	{#if onflip}
		<button class="flip" aria-pressed={flipped} onclick={onflip}>Flip play</button>
	{/if}
</header>
{#if editor.canChange}
	<JerseyRow
		{mutants}
		{kit}
		picked={man && numberOf(man) - 1}
		canPick={(i) => editor.changesFor(idOf(i)) > 0}
		onpick={(i) => editor.pick(idOf(i))}
	/>
{/if}
{#if man && me}
	<div class="script">
		<h3>Script</h3>
		<span>
			{left === all
				? `${all} ${all === 1 ? 'adjustment' : 'adjustments'}`
				: `${left} of ${all} adjustments left`}
		</span>
	</div>
{/if}
<div class="steps scrolls">
	{#if me}<StepList {editor} steps={me.steps} />{/if}
</div>
<button class="ready" onclick={onready}>Ready</button>

<style>
	header {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: space-between;
		height: 42px;
		margin: 6px 0 8px 4px;
	}

	h2 {
		font-size: 26px;
	}

	.flip {
		height: 36px;
		padding: 0 14px;
		border-radius: 7px;
		background: #3a4a56;
		font-size: 20px;
	}

	.flip:hover {
		background: #4a5c69;
	}

	.flip[aria-pressed='true'] {
		background: var(--yellow);
		color: var(--slate);
	}

	.script {
		display: flex;
		flex: none;
		align-items: center;
		gap: 12px;
		margin: 12px 0 8px;
		padding-top: 10px;
		border-top: 2px solid #3a4a56;
		font-family: var(--font);
	}

	h3 {
		font-size: 21px;
		font-weight: 700;
	}

	.script span {
		font-size: 15px;
		color: var(--muted);
	}

	.steps {
		flex: 1;
		min-height: 0;
		margin-right: -10px;
		padding-right: 10px;
		font-family: var(--font);
		--slate: #33424d;
	}

	.ready {
		flex: none;
		height: 54px;
		margin-top: 8px;
		border-radius: 9px;
		background: var(--yellow);
		color: var(--ink);
		font-family: var(--font);
		font-size: 22px;
		font-weight: 700;
		text-align: center;
	}

	.ready:hover {
		background: var(--yellow-light);
	}
</style>
