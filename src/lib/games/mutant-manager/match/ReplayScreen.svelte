<script lang="ts">
	import Field from '../field/Field.svelte';
	import type { FieldLook } from '../field/scene.js';
	import { HOME } from '../sim/game.js';
	import type { FieldView } from '../storage.js';
	import { kitsFor } from '../ui/colors.js';
	import DriveList from './DriveList.svelte';
	import type { Replay } from './replay.svelte.js';
	import Scoreboard from './Scoreboard.svelte';

	interface Props {
		replay: Replay;
		view: FieldView;
		back: string;
		onback: () => void;
	}
	let { replay, view, back, onback }: Props = $props();

	const { teams } = $derived(replay);
	const names = $derived([teams[0].name, teams[1].name] as const);
	const kits = $derived(kitsFor(...names));
	const both = $derived([kits.home, kits.away] as const);
	const look = $derived<FieldLook>({
		teams: [
			{ kit: kits.home, men: teams[0].mutants },
			{ kit: kits.away, men: teams[1].mutants }
		],
		place: names[0],
		endZone: kits.home.endZone
	});

	function onkeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (e.key === ' ') replay.toggle();
		else if (e.key === 'ArrowRight') replay.next();
		else if (e.key === 'ArrowLeft') replay.previous();
		else if (e.key === 'Escape') onback();
		else return;
		e.preventDefault();
	}
</script>

<svelte:window {onkeydown} />

<div class="field">
	<Field scene={replay.stadium} {look} {view} height={810} onpress={() => replay.toggle()} />
</div>

<div class="panel">
	<a href={back}>Back</a>
	<Scoreboard {names} kits={both} score={replay.score} drive={replay.drive} />
	{#if replay.broken}
		<p>The rest of this replay can’t be shown.</p>
	{/if}
	<div class="down" class:long={replay.title.length > 18}>{replay.title}<i>{replay.scorer}</i></div>
	<DriveList
		drives={replay.log}
		left={HOME}
		{names}
		kits={both}
		at={replay.at}
		onpick={(snap) => {
			replay.playing = true;
			replay.goTo(snap);
		}}
	/>
	<div class="controls">
		<button onclick={() => replay.previous()}>Previous</button>
		<button class="play" onclick={() => replay.toggle()}>{replay.playing ? 'Pause' : 'Play'}</button>
		<button onclick={() => replay.next()}>Next</button>
		<button class="rate" aria-label="Speed" onclick={() => replay.faster()}>{replay.rate}×</button>
	</div>
</div>

<style>
	.field {
		position: absolute;
		inset: 0 auto 0 0;
		cursor: pointer;
	}

	.panel {
		position: absolute;
		inset: 0 0 0 772px;
		display: flex;
		flex-direction: column;
		padding: 8px 22px 20px;
		background: var(--slate);
		color: #f5f3ec;
		font-family: var(--marker);
		font-weight: 400;
	}

	a {
		flex: none;
		align-self: flex-end;
		margin: 0 -12px 6px 0;
		padding: 0 12px;
		border-radius: 7px;
		font-size: 19px;
		line-height: 36px;
		color: var(--muted);
	}

	a:hover {
		background: #33424d;
		color: #fff;
	}

	.down {
		display: flex;
		flex: none;
		align-items: center;
		height: 62px;
		margin-top: 8px;
		font-size: 44px;
		line-height: 1;
		white-space: nowrap;
	}

	.down.long {
		font-size: 32px;
	}

	.down i {
		overflow: hidden;
		margin-left: auto;
		padding-left: 16px;
		line-height: 1.3;
		text-overflow: ellipsis;
		font-size: 22px;
		color: var(--yellow);
	}

	.controls {
		display: flex;
		flex: none;
		gap: 8px;
		margin-top: 12px;
		font-family: var(--font);
	}

	.controls button {
		flex: 1;
		height: 58px;
		border-radius: 9px;
		background: #3a4a56;
		font-size: 20px;
		font-weight: 700;
		text-align: center;
	}

	.controls button:hover {
		background: #4a5c69;
	}

	.controls .play {
		flex: 1.6;
		background: var(--yellow);
		color: var(--slate);
		font-size: 23px;
	}

	.controls .play:hover {
		background: var(--yellow-light);
	}

	.controls .rate {
		flex: 0.6;
	}
</style>
