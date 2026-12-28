<!-- The mutants, and the script of the one that's picked. -->
<script lang="ts">
	import Pick from '../editor/Pick.svelte';
	import StepList from '../editor/StepList.svelte';
	import { numberOf } from '../plays/edit.js';
	import { fromLeft } from '../plays/model.js';
	import type { PlayerId } from '../sim/play.js';
	import MutantRow from './MutantRow.svelte';
	import type { Practice } from './practice.svelte.js';

	let { practice }: { practice: Practice } = $props();

	const { editor, side } = $derived(practice);
	const { man, me, atLine } = $derived(editor);
	const idOf = (i: number) => `p${i + 1}` as PlayerId;

	const brains = $derived(man ? editor.brainsOf(man) : null);
	const all = $derived(man ? editor.changesFor(man) : 0);
	const left = $derived(man ? editor.changesLeft(man) : 0);

	const NTH = ['1st', '2nd', '3rd', '4th', '5th'];
	const opponents = $derived.by(() => {
		const men = fromLeft(practice.offense);
		const middle = (men.length - 1) / 2;
		return [
			['', '—'] as const,
			...men.map(([id], i) => {
				const place =
					i < middle
						? NTH[i] + ' from left'
						: i === middle
							? 'middle player'
							: NTH[men.length - 1 - i] + ' from right';
				return [`O${i + 1}`, `${place} (No. ${numberOf(id)})`] as const;
			})
		];
	});
</script>

<MutantRow
	mutants={practice.teamOf(side).mutants}
	kit={practice.kits[side]}
	picked={man && numberOf(man) - 1}
	canPick={(i) => !atLine || editor.changesFor(idOf(i)) > 0}
	onpick={(i) => {
		practice.stop();
		editor.pick(idOf(i));
	}}
/>
{#if me && brains}
	{#if side === 'D' && !atLine}
		<label>
			Line up over
			<Pick
				label="Line up over"
				value={me.over ?? ''}
				options={opponents}
				onpick={(over) => editor.lineUpOver(over)}
			/>
		</label>
	{/if}
	<div class="script">
		<h3>Script</h3>
		{#if !atLine}
			<span class:bad={brains.used > brains.has}>{brains.used}/{brains.has} brains used</span>
		{/if}
		{#if all}
			<span>
				{left === all
					? `${all} ${all === 1 ? 'adjustment' : 'adjustments'}`
					: `${left} of ${all} adjustments left`}{atLine ? '' : ' before the snap'}
			</span>
		{/if}
		{#if !atLine}
			<button onclick={() => practice.go('scripts')}>Reuse from…</button>
		{/if}
	</div>
	<div class="steps scrolls"><StepList {editor} steps={me.steps} /></div>
{:else}
	<p>Select a player to edit their script</p>
{/if}

<style>
	label {
		display: flex;
		flex: none;
		align-items: center;
		gap: 8px;
		margin-top: 8px;
		padding: 0 16px;
		font-size: 16px;
		color: #d3dbe0;
	}

	.script {
		display: flex;
		flex: none;
		align-items: center;
		gap: 12px;
		padding: 10px 12px 9px 16px;
	}

	h3 {
		font-size: 24px;
		font-weight: 900;
	}

	span {
		font-size: 17px;
		color: var(--muted);
	}

	span.bad {
		font-weight: 600;
		color: #ff9d8c;
	}

	button {
		height: 36px;
		margin-left: auto;
		padding: 0 8px;
		font-size: 18px;
		font-weight: 700;
		color: var(--yellow);
	}

	button:hover {
		background: #33424d;
		color: #fff;
	}

	.steps {
		flex: 1;
		min-height: 0;
		overscroll-behavior: contain;
	}

	p {
		margin: auto;
		font-size: 24px;
		font-weight: 600;
		color: var(--muted);
	}
</style>
