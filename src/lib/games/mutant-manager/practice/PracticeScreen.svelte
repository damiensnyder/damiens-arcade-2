<!-- All of practice under the bar at the top. -->
<script lang="ts">
	import Field from '../field/Field.svelte';
	import { prepareField } from '../field/ready.js';
	import type { FieldView } from '../storage.js';
	import IconButton from '../ui/parts/IconButton.svelte';
	import ImportPage from '../ui/parts/ImportPage.svelte';
	import type { Practice } from './practice.svelte.js';
	import PracticePanel from './PracticePanel.svelte';
	import SetupPage from './SetupPage.svelte';
	import TeamEditor from './TeamEditor.svelte';

	let { practice, field }: { practice: Practice; field: FieldView } = $props();

	const { view, editor, result } = $derived(practice);
	const onField = $derived(!['setup', 'team', 'import'].includes(view));

	$effect(() => () => practice.dispose());
	$effect(() => {
		if (!onField) prepareField(field, practice.fieldLook);
	});

	function onkeydown(e: KeyboardEvent) {
		const target = e.target as HTMLElement;
		const typing = target instanceof HTMLInputElement && target.type !== 'range';
		if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) {
			if (!onField || (typing && target.type === 'text')) return;
			e.preventDefault();
			if (e.shiftKey || /y/i.test(e.key)) practice.redo();
			else practice.undo();
			return;
		}
		if (typing || e.metaKey || e.ctrlKey || e.altKey || target instanceof HTMLSelectElement) return;
		const onButton = target instanceof HTMLButtonElement;
		if (!onField) {
			if (e.key === 'Escape' && view !== 'setup') practice.go('setup');
			else if (e.key === 'Enter' && view === 'setup' && !onButton) practice.start();
			return;
		}
		if (e.key === ' ') {
			if (onButton || view === 'test' || view === 'scripts') return;
			e.preventDefault();
			if (result && !practice.over) practice.toggle();
			else practice.snap();
		} else if (e.key === 'Escape') {
			if (view === 'line' || view === 'scripts' || view === 'test') practice.go('play');
			else if (result) practice.stop();
			else if (editor.path) editor.path = null;
			else editor.pick(null);
		} else if (e.key === 'f') practice.flip();
		else if (view !== 'play') return;
		else if (e.key === 'Backspace' && !result && editor.path) {
			e.preventDefault();
			editor.removePoint(editor.path);
		} else if (/^[1-9]$/.test(e.key) && +e.key <= practice.size) {
			practice.stop();
			editor.pick(`p${+e.key}`);
		}
	}
</script>

<svelte:window {onkeydown} />

{#if view === 'setup'}
	<SetupPage {practice} />
{:else if view === 'team' && practice.edited}
	<TeamEditor {practice} />
{:else if view === 'import'}
	<header>
		<IconButton icon="back" label="Back" onclick={() => practice.go('setup')} />
		<h2>Import a playbook</h2>
	</header>
	<div class="import">
		<ImportPage what="playbook" onimport={(text) => practice.importBook(text)} />
	</div>
{:else if onField}
	<div class="field">
		<Field
			scene={practice.stadium}
			look={practice.fieldLook}
			view={field}
			above={64}
			cursor={practice.drawing ? 'crosshair' : 'default'}
			onpress={practice.press}
			onmove={editor.move}
			onrelease={editor.release}
		/>
	</div>
	<PracticePanel {practice} />
{/if}

<style>
	.field {
		position: absolute;
		top: 64px;
		left: 0;
	}

	header {
		position: absolute;
		inset: 64px 0 auto;
		display: flex;
		align-items: center;
		gap: 12px;
		height: 58px;
		padding: 0 14px;
		background: var(--black);
	}

	h2 {
		font-size: 25px;
		font-weight: 800;
	}

	.import {
		position: absolute;
		inset: 58px 0 0;
	}
</style>
