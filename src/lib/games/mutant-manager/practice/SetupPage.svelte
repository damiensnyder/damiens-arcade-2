<!-- Who plays whom, and which playbook each side runs. -->
<script lang="ts">
	import { sideName } from '../data/index.js';
	import { PARTS, PART_NAMES } from '../parts.js';
	import type { Side } from '../plays/model.js';
	import { brightness, inkOn, laneFrom } from '../ui/colors.js';
	import Figure from '../ui/Figure.svelte';
	import LevelColumn from '../ui/parts/LevelColumn.svelte';
	import { matchupSizes, useStage } from '../ui/stage.svelte.js';
	import { capitalize } from '../ui/text.js';
	import type { Practice } from './practice.svelte.js';
	import SwapButton from './SwapButton.svelte';

	let { practice }: { practice: Practice } = $props();

	const stage = useStage();
	const size = $derived(matchupSizes(stage, practice.size));
	const isMade = (side: Side) =>
		practice.shelf.teams.some((t) => t.id === practice.teamOf(side).id);
</script>

<div class="matchup" style={size.style}>
	{#each ['O', 'D'] as const as side (side)}
		{@const kit = practice.kits[side]}
		{@const team = practice.teamOf(side)}
		{@const name = sideName(side)}
		{@const hot = brightness(kit.pants) > 0.8 ? '#ffffff' : kit.pants}
		<section
			class:right={side === 'D'}
			style:background={kit.jersey}
			style:color={inkOn(kit.jersey)}
		>
			<header>
				<div>
					<span>{capitalize(name)}</span>
					{#if !practice.career}
						<button onclick={() => practice.newTeam(side)}>New team</button>
					{/if}
					{#if isMade(side)}
						<button onclick={() => practice.editTeam(side)}>Edit team</button>
					{/if}
				</div>
				<select
					class="wide"
					aria-label="Team on {name}"
					value={team.id}
					onchange={(e) => practice.pickTeam(side, e.currentTarget.value)}
				>
					{#each practice.teamGroups as [group, teams] (group)}
						<optgroup label={group}>
							{#each teams as t (t.id)}<option value={t.id}>{t.label}</option>{/each}
						</optgroup>
					{/each}
				</select>
			</header>
			<div class="mutants">
				{#each team.mutants as levels, index (index)}
					{@const background = laneFrom(kit.jersey, index)}
					<div style:background style:color={inkOn(background)}>
						<span>
							<Figure
								{levels}
								{index}
								{background}
								clothes={kit}
								width={size.wide}
								height={size.tall}
							/>
						</span>
						<LevelColumn {levels} colors={[kit.jersey, hot]} row={size.row} />
					</div>
				{/each}
			</div>
			<div class="book">
				<label for="book-{side}">Playbook</label>
				<select
					id="book-{side}"
					value={practice.bookOf(side).id}
					onchange={(e) => practice.pickBook(side, e.currentTarget.value)}
				>
					{#each practice.bookGroups as [group, books] (group)}
						<optgroup label={group}>
							{#each books as b (b.id)}<option value={b.id}>{b.name}</option>{/each}
						</optgroup>
					{/each}
				</select>
				<div>
					<button onclick={() => practice.newBook(side)}>New</button>
					<button
						onclick={() => {
							practice.for = side;
							practice.go('import');
						}}
					>
						Import
					</button>
					<button onclick={() => practice.exportBook(side)}>Export</button>
				</div>
			</div>
		</section>
	{/each}
	{#if practice.career}<SwapButton large onclick={() => practice.swapSides()} />{/if}
	<div class="parts">
		{#each PARTS as part (part)}<i>{PART_NAMES[part]}</i>{/each}
	</div>
</div>
<div class="choice"><button class="yes" onclick={() => practice.start()}>Start practice</button></div>

<style>
	.matchup {
		display: contents;
	}

	section {
		position: absolute;
		top: 64px;
		width: var(--side);
		height: calc(var(--height) - 184px);
	}

	.right {
		left: calc(var(--side) + 104px);
	}

	header {
		position: relative;
		height: 112px;
		padding: 14px 26px 0;
		font-size: 21px;
		font-weight: 700;
	}

	header > div {
		display: flex;
		gap: 22px;
		height: 32px;
		line-height: 30px;
	}

	header span {
		margin-right: auto;
	}

	header button {
		font-size: 18px;
		font-weight: 700;
	}

	header button:hover {
		text-decoration: underline;
	}

	header select {
		width: 100%;
		height: 58px;
		padding: 0 44px 0 0;
		background: none;
		font-size: 40px;
		line-height: 1.2;
		letter-spacing: -0.025em;
		text-overflow: ellipsis;
	}

	header::after {
		content: '';
		position: absolute;
		top: 62px;
		right: 30px;
		width: 14px;
		height: 14px;
		border: solid currentColor;
		border-width: 0 5px 5px 0;
		pointer-events: none;
		transform: rotate(45deg);
	}

	option,
	optgroup {
		font-size: 17px;
		font-weight: 600;
		font-stretch: 100%;
		letter-spacing: 0;
	}

	.mutants {
		display: flex;
	}

	.mutants > div {
		--level-size: calc(19px + var(--taller) * 0.02);
		flex: 1 1 0;
		min-width: 0;
		overflow: hidden;
		text-align: center;
	}

	.mutants span {
		display: flex;
		align-items: flex-end;
		justify-content: center;
		height: var(--figures);
	}

	.parts {
		position: absolute;
		top: calc(176px + var(--figures));
		left: var(--side);
		width: 104px;
		text-align: center;
		line-height: var(--row);
		color: var(--muted);
	}

	.parts i {
		display: block;
		height: var(--row);
		font-size: 17px;
		font-weight: 700;
	}

	.book {
		position: absolute;
		inset: auto 0 0;
		height: 91px;
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 0 12px 0 26px;
		background: var(--black);
		color: #fff;
	}

	label {
		font-weight: 700;
	}

	.book select {
		flex: 1;
		min-width: 0;
		height: 44px;
		background-color: var(--slate);
		font-size: 21px;
		font-weight: 700;
	}

	.book div {
		display: flex;
	}

	.book button {
		height: 44px;
		padding: 0 10px;
		color: var(--muted);
		font-size: 18px;
		font-weight: 700;
	}

	.book button:hover {
		color: #fff;
	}
</style>
