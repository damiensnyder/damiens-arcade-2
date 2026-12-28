<!-- A man's script, or one branch of an option in it. -->
<script lang="ts">
	import { changesBetween, listAt, type Path } from '../plays/edit.js';
	import type { Side, Step, StepKind } from '../plays/model.js';
	import IconButton from '../ui/parts/IconButton.svelte';
	import { samePath, type Editor } from './editor.svelte.js';
	import StepList from './StepList.svelte';
	import StepOptions from './StepOptions.svelte';

	interface Props {
		editor: Editor;
		steps: readonly Step[];
		path?: Path;
	}
	let { editor, steps, path = [] }: Props = $props();

	const NAMES: Record<StepKind, string> = {
		route: 'Route',
		block: 'Block',
		pass: 'Pass',
		handoff: 'Hand off',
		take: 'Take handoff',
		option: 'Option',
		wait: 'Wait',
		move: 'Run to',
		man: 'Man',
		zone: 'Zone',
		rush: 'Pass rush',
		spy: 'Spy'
	};
	const KINDS: Record<Side, StepKind[]> = {
		O: ['route', 'block', 'pass', 'handoff', 'take', 'option', 'wait'],
		D: ['move', 'man', 'zone', 'rush', 'spy', 'option', 'wait']
	};

	const { atLine, man } = $derived(editor);
	/** At the line, once he has no changes left, only what he has changed can be changed again. */
	const called = $derived(
		man && editor.host.called && editor.changesLeft(man) < 1
			? listAt(editor.host.called.players[man].steps, path)
			: null
	);
	const stuck = (step: Step, i: number) =>
		!!called?.[i] && !changesBetween([called[i]], [step]);
</script>

{#each steps as step, i (i)}
	{@const here = [...path, i]}
	{@const picked = samePath(editor.path, here)}
	<div class="step" class:inside={path.length} class:picked>
		<!-- The step's name does the same. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div
			class="line"
			class:tall={step.k === 'pass'}
			onclick={(e) => {
				if (!(e.target as Element).closest('select, input, label, button'))
					editor.pickStep(here);
			}}
		>
			<button class="name" aria-pressed={picked} onclick={() => editor.pickStep(here)}>
				{NAMES[step.k]}
			</button>
			<div class="options">
				<StepOptions
					{editor}
					{step}
					path={here}
					last={i === steps.length - 1}
					disabled={stuck(step, i)}
				/>
			</div>
			{#if !atLine}
				{#if i}
					<IconButton small icon="up" label="Move up" onclick={() => editor.moveUp(here)} />
				{/if}
				<IconButton small icon="cross" label="Delete step" onclick={() => editor.remove(here)} />
			{/if}
		</div>
		{#if step.k === 'option'}
			{#each ['then', 'else'] as const as way (way)}
				<div class="branch" class:unused={step.pick && step.pick !== way}>
					<h4>
						{way === 'then' ? (atLine ? 'first branch (yes)' : 'yes') : atLine ? 'second branch (no)' : 'no'}
					</h4>
					<StepList {editor} steps={step[way]} path={[...here, way]} />
				</div>
			{/each}
		{/if}
	</div>
{/each}
{#if !atLine && steps.at(-1)?.k !== 'option'}
	<select
		class="add"
		class:inside={path.length}
		aria-label="Add a step"
		value=""
		onchange={(e) => {
			const kind = e.currentTarget.value as StepKind;
			e.currentTarget.value = '';
			editor.add(kind, path);
		}}
	>
		<option value="">+ step</option>
		{#each KINDS[editor.side] as kind (kind)}<option value={kind}>{NAMES[kind]}</option>{/each}
	</select>
{/if}

<style>
	.step {
		margin-bottom: 3px;
		background: var(--slate);
	}

	.step.inside {
		background: #33424d;
	}

	.step.picked {
		box-shadow: inset 8px 0 0 var(--yellow);
	}

	.line {
		display: flex;
		align-items: flex-start;
		gap: 4px;
		padding: 9px 8px 9px 20px;
		cursor: pointer;
	}

	.name {
		flex: none;
		min-width: 84px;
		padding-right: 10px;
		font-size: 19px;
		font-weight: 800;
		line-height: 34px;
	}

	.options {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 8px;
		min-height: 34px;
		font-size: 16px;
	}

	/* the reads of a pass need all the room there is */
	.line.tall {
		flex-wrap: wrap;
	}

	.tall .name {
		margin-right: auto;
	}

	.tall .options {
		order: 1;
		flex: 0 0 100%;
	}

	.branch {
		margin-left: 20px;
		padding: 0 0 6px 12px;
		border-left: 3px solid #51636f;
	}

	.branch.unused {
		opacity: 0.4;
	}

	h4 {
		margin: 2px 0 6px;
		font-size: 15px;
		font-weight: 700;
		color: var(--muted);
	}

	.add {
		margin: 6px 0 10px 20px;
		background-color: transparent;
		box-shadow: inset 0 0 0 2px #51636f;
		font-weight: 600;
	}

	.add.inside {
		margin-left: 0;
	}

	.add:hover {
		background-color: #33424d;
	}
</style>
