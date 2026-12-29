<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { payOf, swapProblem } from '$lib/games/mutant-manager/career/finances.js';
	import { leagueOf, squadOf, tierOf } from '$lib/games/mutant-manager/career/season.js';
	import { funds, payroll } from '$lib/games/mutant-manager/parts.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { capOf } from '$lib/games/mutant-manager/teams/leagues.js';
	import CapMeter from '$lib/games/mutant-manager/ui/parts/CapMeter.svelte';
	import Roster from '$lib/games/mutant-manager/ui/parts/Roster.svelte';
	import TeamHeader from '$lib/games/mutant-manager/ui/parts/TeamHeader.svelte';
	import TeamWall from '$lib/games/mutant-manager/ui/parts/TeamWall.svelte';

	const career = $derived(game.career!);
	const asked = $derived(page.url.searchParams.get('team'));
	const team = $derived(asked && leagueOf(career, asked) ? asked : career.city);
	const mine = $derived(team === career.city);
	const mutants = $derived(squadOf(career, team));
	const cap = $derived(capOf(tierOf(career, team), career.size));

	let picking = $state(false);

	const edit = {
		rename: (man: number, name: string) => game.renameMutant(man, name),
		swap: game.swapPart.bind(game),
		problem: (...swap: Parameters<typeof game.swapPart>) => swapProblem(career, ...swap)
	};
</script>

{#if picking}
	<TeamHeader label="Choose a team" open onpick={() => (picking = false)} />
	<TeamWall
		size={career.size}
		members={career.members}
		top={120}
		height={690}
		onteam={(t) => {
			picking = false;
			void goto('?team=' + encodeURIComponent(t), { replaceState: true });
		}}
	/>
{:else}
	<TeamHeader label={team} {team} onpick={() => (picking = true)}>
		<div class="money">
			{#if mine}<p>Funds available: <b>{funds(career.bank)}</b></p>{/if}
			<CapMeter pay={mine ? payOf(career) : payroll(mutants)} {cap} />
		</div>
	</TeamHeader>
	{#key team}
		<Roster {team} {mutants} top={120} edit={mine ? edit : undefined} />
	{/key}
{/if}

<style>
	.money {
		display: flex;
		align-items: center;
		height: 100%;
		margin-left: auto;
	}

	p {
		padding: 0 24px;
		font-size: 20px;
		font-weight: 600;
		white-space: nowrap;
	}

	b {
		font-size: 25px;
		font-weight: 900;
	}
</style>
