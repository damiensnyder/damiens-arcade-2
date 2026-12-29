<!-- A team the player makes. It has no cap. -->
<script lang="ts">
	import { MAX_LEVEL, PARTS, PART_NAMES } from '../parts.js';
	import { inkOn } from '../ui/colors.js';
	import IconButton from '../ui/parts/IconButton.svelte';
	import type { Practice } from './practice.svelte.js';

	let { practice }: { practice: Practice } = $props();

	const team = $derived(practice.edited!);
	const { jersey } = $derived(practice.kits[practice.for]);
	let sure = $state(false);

	const level = (text: string) => Math.min(MAX_LEVEL, Math.max(1, Math.round(+text) || 1));
</script>

<header>
	<IconButton icon="back" label="Back" onclick={() => practice.go('setup')} />
	<input
		value={team.name}
		maxlength="24"
		aria-label="Team name"
		spellcheck="false"
		autocomplete="off"
		oninput={(e) => practice.changeTeam({ name: e.currentTarget.value })}
	/>
	{#if sure}
		<button onclick={() => practice.deleteTeam()}>Delete this team</button>
	{:else}
		<IconButton icon="trash" label="Delete team" onclick={() => (sure = true)} />
	{/if}
</header>
<table>
	<thead>
		<tr>
			<th></th>
			<th></th>
			{#each PARTS as part (part)}<th scope="col">{PART_NAMES[part]}</th>{/each}
		</tr>
	</thead>
	<tbody>
		{#each team.mutants as mutant, man (man)}
			<tr>
				<td><b style:background={jersey} style:color={inkOn(jersey)}>{man + 1}</b></td>
				<td>
					<input
						class="name"
						value={mutant.name}
						maxlength="22"
						aria-label="Name of number {man + 1}"
						spellcheck="false"
						autocomplete="off"
						onchange={(e) => {
							const name = e.currentTarget.value.trim() || mutant.name;
							e.currentTarget.value = name;
							practice.changeMutant(man, { name });
						}}
					/>
				</td>
				{#each PARTS as part (part)}
					<td>
						<input
							type="number"
							min="1"
							max={MAX_LEVEL}
							value={mutant[part]}
							aria-label="Number {man + 1}, {PART_NAMES[part]}"
							onfocus={(e) => e.currentTarget.select()}
							oninput={(e) => {
								const { value } = e.currentTarget;
								if (!value) return;
								const to = level(value);
								if (String(to) !== value) e.currentTarget.value = String(to);
								practice.changeMutant(man, { [part]: to });
							}}
							onblur={(e) => (e.currentTarget.value = String(mutant[part]))}
						/>
					</td>
				{/each}
			</tr>
		{/each}
	</tbody>
</table>
<div class="choice"><button class="yes" onclick={() => practice.go('setup')}>Done</button></div>

<style>
	header {
		position: absolute;
		inset: 64px 0 auto;
		display: flex;
		align-items: center;
		gap: 8px;
		height: 66px;
		padding: 0 24px;
		background: var(--black);
	}

	header input {
		width: 420px;
		margin-right: auto;
		padding: 4px;
		border-bottom: 2px solid #465863;
		background: none;
		font-size: 25px;
		font-weight: 800;
	}

	header button {
		height: 40px;
		padding: 0 16px;
		background: var(--red);
		font-size: 18px;
		font-weight: 700;
	}

	table {
		position: absolute;
		inset: 130px 0 auto;
		width: 100%;
		padding: 0 30px;
		border-spacing: 0;
		table-layout: fixed;
	}

	th {
		height: 34px;
		font-size: 17px;
		font-weight: 600;
		color: var(--muted);
	}

	th:first-child {
		width: 74px;
	}

	th:nth-child(2) {
		width: 320px;
	}

	td {
		height: calc(47px + var(--taller) / 11);
		padding: 0;
		border-top: 2px solid var(--slate);
		text-align: center;
	}

	td b {
		display: inline-block;
		width: 48px;
		font-size: 22px;
		font-weight: 900;
		line-height: 36px;
	}

	td input {
		width: 64px;
		height: 38px;
		background: var(--slate);
		font-size: 23px;
		font-weight: 900;
		text-align: center;
	}

	td .name {
		width: 296px;
		padding: 0 12px;
		font-size: 19px;
		font-weight: 600;
		text-align: left;
	}
</style>
