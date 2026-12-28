<!-- Takes a file or pasted text. -->
<script lang="ts">
	import { FileError } from '../../files/playbook.js';
	import { NoRoomError } from '../../state.svelte.js';

	interface Props {
		what: string;
		/** Throws what to tell the player if it can't be used. */
		onimport: (text: string) => Promise<void>;
	}
	let { what, onimport }: Props = $props();

	const LARGEST = 2e7;
	let text = $state('');
	let note = $state('');
	let busy = $state(false);

	async function use(content: string) {
		if (busy) return;
		busy = true;
		note = '';
		try {
			await onimport(content.trim());
		} catch (e) {
			const known = e instanceof FileError || e instanceof NoRoomError;
			if (!known) console.error(e);
			note = known ? e.message : 'That couldn’t be read. Nothing was added.';
		} finally {
			busy = false;
		}
	}

	async function choose(e: Event & { currentTarget: HTMLInputElement }) {
		const input = e.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		if (file.size > LARGEST) note = 'That file is too big. Nothing was added.';
		else await use(await file.text());
		input.value = '';
	}
</script>

<div class="import">
	<label>
		Choose a file
		<input type="file" accept=".json,.txt,application/json,text/plain" onchange={choose} />
	</label>
	<textarea
		bind:value={text}
		aria-label="Pasted text"
		placeholder="Or paste a {what} here"
		spellcheck="false"
		autocomplete="off"
	></textarea>
	<p role="status">{note}</p>
	<button disabled={busy} onclick={() => use(text)}>Import</button>
</div>

<style>
	.import {
		position: absolute;
		inset: 64px 0 0;
		z-index: 5;
		display: flex;
		flex-direction: column;
		background: var(--ink);
	}

	label {
		display: grid;
		place-items: center;
		flex: none;
		height: 92px;
		background: var(--slate);
		font-size: 30px;
		font-weight: 900;
		cursor: pointer;
	}

	label:hover {
		background: #33424d;
	}

	label:has(:focus-visible) {
		outline: 4px solid var(--yellow);
		outline-offset: -4px;
	}

	input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	textarea {
		flex: 1;
		min-height: 0;
		margin-top: 4px;
		padding: 18px 28px;
		resize: none;
		background: var(--panel);
		font-size: 19px;
		line-height: 1.45;
		word-break: break-all;
	}

	textarea::placeholder {
		color: var(--muted);
	}

	p {
		min-height: 51px;
		padding: 12px 28px;
		font-weight: 600;
	}

	button {
		flex: none;
		height: 92px;
		background: var(--yellow);
		color: var(--ink);
		font-size: 36px;
		font-weight: 900;
		text-align: center;
	}

	button:hover {
		background: var(--yellow-light);
	}
</style>
