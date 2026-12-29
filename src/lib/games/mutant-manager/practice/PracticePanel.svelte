<!-- Beside the field: a playbook, a formation or a play, and what to do with it. -->
<script lang="ts">
	import { sideName } from '../data/index.js';
	import { resultText } from '../match/words.js';
	import { numberOf } from '../plays/edit.js';
	import CardGrid from '../ui/parts/CardGrid.svelte';
	import IconButton from '../ui/parts/IconButton.svelte';
	import PlayCard from '../ui/parts/PlayCard.svelte';
	import { MOST, type Practice, type View } from './practice.svelte.js';
	import ScriptPanel from './ScriptPanel.svelte';
	import SideTab from './SideTab.svelte';
	import SwapButton from './SwapButton.svelte';
	import TestResults from './TestResults.svelte';

	let { practice }: { practice: Practice } = $props();

	const { side, view, how, result, offense, titled } = $derived(practice);
	const other = $derived(side === 'O' ? 'defense' : 'offense');
	const formations = $derived(practice.formationsOf(side));
	const book = $derived(practice.bookOf(side));
	const plays = $derived(practice.formation?.plays ?? []);
	const editing = $derived(view === 'play');

	const UP: Partial<Record<View, View>> = {
		book: 'setup',
		formation: 'book',
		play: 'formation',
		scripts: 'play',
		test: 'play'
	};

	/** What a defense is tested against. */
	const against = $derived.by(() => {
		if (how.O === 'pick') return practice.playOf('O')?.name;
		if (how.O !== 'formation') return 'random plays';
		const formation = practice.formationsOf('O')[practice.at.O.formation];
		return formation ? `random plays from ${formation.name}` : 'random plays';
	});

	const verdict = $derived.by(() => {
		if (!result || !practice.over) return '';
		const { outcome, yards } = result;
		return resultText({
			outcome,
			yards,
			down: 1,
			yardsToGo: practice.yardsToGo,
			points: outcome === 'td' ? 1 : 0,
			pass: false,
			last: null
		});
	});

	let typing = false;
</script>

<div class="panel">
	<div class="sides">
		<SideTab {practice} side="O" />
		<SideTab {practice} side="D" />
		{#if practice.career}<SwapButton onclick={() => practice.swapSides()} />{/if}
	</div>

	<header>
		{#if UP[view]}
			<IconButton icon="back" label="Back" onclick={() => practice.go(UP[view]!)} />
		{/if}
		{#if view === 'scripts'}
			<h2>Reuse No. {numberOf(practice.editor.man ?? 'p1')}’s script from</h2>
		{:else if view === 'line'}
			<h2>Pre-snap adjustments</h2>
		{:else if view === 'test'}
			<label>
				Against
				{#if side === 'D'}
					{against}
				{:else if practice.pickedDefense}
					<select
						value={practice.test?.against}
						onchange={(e) => practice.runTest(e.currentTarget.value as 'mack' | 'picked')}
					>
						<option value="mack">Mack</option>
						<option value="picked">{practice.pickedDefense.name}</option>
					</select>
				{:else}
					Mack
				{/if}
			</label>
			<span>{practice.test?.results.length ?? 0} of 100 snaps</span>
		{:else}
			{#if titled.rename}
				<input
					value={titled.name}
					maxlength="24"
					aria-label="Name"
					spellcheck="false"
					autocomplete="off"
					oninput={(e) => {
						if (!typing) practice.remember();
						typing = true;
						practice.rename(e.currentTarget.value);
					}}
					onblur={() => (typing = false)}
					onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
				/>
			{:else}
				<h2>{titled.name}</h2>
			{/if}
			<div class="tools">
				<IconButton
					icon="undo"
					label="Undo"
					disabled={!practice.canUndo}
					onclick={() => practice.undo()}
				/>
				{#if view === 'book'}
					<IconButton
						icon="copy"
						label={book.career ? 'Copy to your playbooks' : 'Duplicate playbook'}
						onclick={() => practice.duplicateBook()}
					/>
					{#if !book.career}
						<IconButton
							icon="trash"
							label="Delete playbook"
							disabled={practice.shelf.books.length < 2}
							onclick={() => practice.deleteBook()}
						/>
					{/if}
				{:else if view === 'formation'}
					<IconButton
						icon="trash"
						label="Delete formation"
						onclick={() => practice.deleteFormation()}
					/>
				{:else}
					<IconButton
						icon="redo"
						label="Redo"
						disabled={!practice.canRedo}
						onclick={() => practice.redo()}
					/>
					{#if practice.canDuplicate}
						<IconButton icon="copy" label="Duplicate" onclick={() => practice.duplicatePlay()} />
					{/if}
					<IconButton icon="trash" label="Delete play" onclick={() => practice.deletePlay()} />
				{/if}
			</div>
		{/if}
	</header>

	{#if view === 'book'}
		<CardGrid count={Math.min(MOST, formations.length + 1)}>
			{#each formations as f, i (i)}
				{@const hard = f.plays.filter((p) => !practice.canRun(side, p)).length}
				<PlayCard
					name={f.name}
					picture={f.plays.length
						? { side, play: practice.facing(side, f.plays[0].m), offense, bare: side === 'O' }
						: null}
					tag={hard ? `${hard} too hard` : null}
					picked={(how[side] === 'pick' || how[side] === 'formation') &&
						practice.at[side].formation === i}
					onclick={() => practice.openFormation(i)}
				/>
			{/each}
			{#if formations.length < MOST}
				<button class="new" aria-label="New formation" onclick={() => practice.newFormation()}>
					+
				</button>
			{/if}
		</CardGrid>
	{:else if view === 'formation'}
		<CardGrid count={Math.min(MOST, plays.length + 1)}>
			{#each plays as p, i (i)}
				<PlayCard
					name={p.name}
					picture={{ side, play: practice.facing(side, p.m), offense }}
					tag={!practice.canRun(side, p) && 'Too hard'}
					onclick={() => practice.openPlay(i)}
				/>
			{/each}
			{#if plays.length < MOST}
				<button class="new" aria-label="New play" onclick={() => practice.newPlay()}>+</button>
			{/if}
		</CardGrid>
	{:else if view === 'play' || view === 'line'}
		<ScriptPanel {practice} />
	{:else if view === 'scripts'}
		<div class="scripts scrolls">
			{#each practice.scripts as { name, play }, i (i)}
				<PlayCard
					{name}
					picture={{ side, play, offense, only: practice.editor.man }}
					onclick={() => practice.useScript(i)}
				/>
			{/each}
		</div>
	{:else if practice.test}
		<div class="results">
			{#if practice.test.failed}
				<p>The simulator couldn’t run this.</p>
			{:else if practice.test.results.length}
				<TestResults results={practice.test.results} yardsToGo={practice.yardsToGo} />
			{/if}
		</div>
	{/if}

	{#if practice.message}<p class="problem" role="alert">{practice.message}</p>{/if}
	{#if result}
		<div class="timeline">
			{#if verdict}<b>{verdict}</b>{/if}
			<input
				type="range"
				min="0"
				max={practice.duration}
				step="0.01"
				value={practice.time}
				aria-label="Play timeline"
				oninput={(e) => practice.scrub(+e.currentTarget.value)}
			/>
		</div>
	{/if}
	{#if view !== 'scripts' && view !== 'test'}
		<div class="actions">
			{#if view === 'line'}
				<button onclick={() => practice.go('play')}>Edit</button>
			{:else}
				<label class="yards">
					<input
						type="number"
						min="1"
						max="39"
						value={practice.yardsToGo}
						onchange={(e) => {
							practice.setYardsToGo(+e.currentTarget.value);
							e.currentTarget.value = String(practice.yardsToGo);
						}}
					/>
					<span>yards<br />to go</span>
				</label>
				{#if editing && result}
					<button onclick={() => practice.stop()}>Edit</button>
				{:else if editing}
					{#if practice.editor.canChange}
						<button onclick={() => practice.adjust()}>Adjust</button>
					{/if}
					<button onclick={() => practice.runTest()}>Test it</button>
				{/if}
			{/if}
			<button class="snap" disabled={practice.busy} onclick={() => practice.snap()}>Snap</button>
		</div>
	{/if}
</div>

<style>
	.panel {
		position: absolute;
		inset: 64px 0 0 var(--field);
		display: flex;
		flex-direction: column;
		background: var(--ink);
	}

	.sides {
		position: relative;
		display: grid;
		flex: none;
		grid-template-columns: 1fr 1fr;
		height: 88px;
		isolation: isolate;
	}

	header {
		display: flex;
		flex: none;
		align-items: center;
		gap: 8px;
		height: 58px;
		padding: 0 12px 0 14px;
		background: var(--black);
	}

	h2 {
		min-width: 0;
		margin-left: 4px;
		overflow: hidden;
		font-size: 25px;
		font-weight: 800;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	header input {
		width: 360px;
		min-width: 0;
		height: 38px;
		padding: 4px;
		border-bottom: 2px solid #465863;
		background: none;
		font-size: 25px;
		font-weight: 800;
	}

	header input:hover,
	header input:focus {
		border-color: var(--yellow);
	}

	header label {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-left: 6px;
		font-size: 16px;
		color: #d3dbe0;
	}

	header span {
		margin-left: auto;
		font-size: 16px;
		color: var(--muted);
	}

	.tools {
		display: flex;
		margin-left: auto;
	}

	.new {
		background: var(--panel);
		font-size: 60px;
		text-align: center;
		color: #9fb0ba;
	}

	.new:hover {
		background: var(--panel-light);
		color: #fff;
	}

	.scripts {
		display: grid;
		flex: 1;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		grid-auto-rows: 152px;
		gap: 3px;
		min-height: 0;
	}

	.results {
		flex: 1;
	}

	.results > p {
		padding: 16px;
	}

	.problem {
		flex: none;
		padding: 10px 16px;
		background: var(--red);
		font-size: 18px;
		font-weight: 600;
		line-height: 1.25;
	}

	.timeline {
		display: flex;
		flex: none;
		align-items: center;
		gap: 20px;
		height: 60px;
		padding: 0 20px 0 16px;
		background: var(--black);
	}

	.timeline b {
		font-size: 29px;
		font-weight: 900;
		white-space: nowrap;
	}

	.timeline input {
		flex: 1;
		height: 44px;
		margin: 0;
	}

	.actions {
		display: flex;
		flex: none;
		height: 82px;
	}

	.actions button {
		flex: 1.1;
		border-left: 2px solid var(--ink);
		background: var(--panel);
		font-size: 21px;
		font-weight: 700;
		text-align: center;
	}

	.actions button:hover {
		background: var(--panel-light);
	}

	.actions .snap {
		flex: 2;
		border: 0;
		background: var(--yellow);
		color: var(--ink);
		font-size: 31px;
		font-weight: 900;
	}

	.actions .snap:hover {
		background: var(--yellow-light);
	}

	.actions .snap:disabled {
		opacity: 0.6;
	}

	.yards {
		display: flex;
		flex: none;
		align-items: center;
		gap: 10px;
		padding: 0 16px 0 14px;
		background: var(--black);
		font-size: 16px;
		font-weight: 600;
		line-height: 1.15;
		color: var(--muted);
	}

	.yards input {
		width: 64px;
		height: 50px;
		background: var(--slate);
		color: #fff;
		font-size: 28px;
		font-weight: 900;
		text-align: center;
	}
</style>
