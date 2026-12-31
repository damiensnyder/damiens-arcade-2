<script lang="ts">
	import { MAX_NAME } from '../../files/career.js';
	import { game } from '../../state.svelte.js';
	import basic from '../assets/view-basic.jpg';
	import top from '../assets/view-top.jpg';
	import three from '../assets/view-3d.jpg';

	interface Props {
		/** The save it's opened from, if any. */
		save?: { name: string | null; rename: (name: string) => void; exportIt: () => void };
	}
	let { save }: Props = $props();

	const FIELDS = [
		{ id: 'basic', name: 'Basic', picture: basic },
		{ id: 'top', name: 'Top-down', picture: top },
		{ id: '3d', name: '3D', picture: three }
	] as const;
</script>

{#snippet choice(name: string, now: boolean, set: (on: boolean) => void)}
	<label>
		<input type="checkbox" checked={now} onchange={(e) => set(e.currentTarget.checked)} />
		{name}
	</label>
{/snippet}

<div class="settings" class:short={save}>
	{#if save}
		<h2>Save</h2>
		<div class="save">
			<input
				value={save.name ?? ''}
				maxlength={MAX_NAME}
				placeholder="Name this save"
				aria-label="Name of this save"
				spellcheck="false"
				autocomplete="off"
				onchange={(e) => save.rename(e.currentTarget.value)}
				onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
			/>
			<button onclick={save.exportIt}>Export</button>
		</div>
	{/if}

	<h2>Field view</h2>
	<div class="choices">
		{#each FIELDS as { id, name, picture } (id)}
			{@const on = game.settings.field === id}
			<button class:on aria-pressed={on} onclick={() => game.setField(id)}>
				<img src={picture} alt="" />
				<b>{name}</b>
			</button>
		{/each}
	</div>

	<div class="switches">
		{@render choice('Play clock', game.settings.playClock, (on) => game.setPlayClock(on))}
		{@render choice('Mercy rule', game.settings.mercyRule, (on) => game.setMercyRule(on))}
	</div>
</div>

<style>
	.settings {
		position: absolute;
		inset: 64px 0 0;
		--heading: 76px;
		--picture: calc(372px + var(--taller) * 0.75);
		--label: 78px;
		--switch: calc(120px + var(--taller) * 0.25);
	}

	.settings.short {
		--heading: 60px;
		--picture: calc(296px + var(--taller) * 0.75);
		--label: 70px;
		--switch: calc(100px + var(--taller) * 0.25);
	}

	h2 {
		padding-left: 28px;
		font-size: 30px;
		font-weight: 900;
		line-height: var(--heading);
	}

	.short h2 {
		font-size: 27px;
	}

	.choices,
	.save {
		display: flex;
		gap: 4px;
	}

	button {
		flex: 1;
		background: var(--panel);
		text-align: center;
	}

	button:hover {
		background: var(--panel-light);
	}

	button.on {
		background: var(--yellow);
		color: var(--ink);
	}

	img {
		display: block;
		width: 100%;
		height: var(--picture);
		object-fit: cover;
	}

	b {
		display: block;
		font-size: 30px;
		font-weight: 900;
		line-height: var(--label);
	}

	.switches {
		display: flex;
		gap: 28px;
		padding: 28px;
	}

	label {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 24px;
		height: var(--switch);
		padding: 0 32px;
		background: var(--panel);
		font-size: 34px;
		font-weight: 900;
		cursor: pointer;
	}

	label:hover {
		background: var(--panel-light);
	}

	[type='checkbox'] {
		flex: none;
		width: 48px;
		height: 48px;
		margin: 0;
		appearance: none;
		border: 5px solid var(--muted);
		cursor: pointer;
	}

	[type='checkbox']:checked {
		border-color: var(--yellow);
		background: var(--yellow)
			url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 38 38'%3E%3Cpath d='m7 20 9 9L32 10' fill='none' stroke='%2312181c' stroke-width='6'/%3E%3C/svg%3E")
			center / contain no-repeat;
	}

	.save {
		height: 80px;
	}

	.save button {
		flex: none;
		width: 260px;
		font-size: 28px;
		font-weight: 900;
	}

	.save input {
		flex: 1;
		min-width: 0;
		padding: 0 28px;
		background: var(--panel);
		font-size: 32px;
		font-weight: 900;
		line-height: 1;
	}

	.save input::placeholder {
		font-weight: 700;
		color: #8f9ba2;
	}
</style>
