<!-- Every team there is, by league. For starting a career and for looking anyone up. -->
<script lang="ts">
	import type { Career } from '../../career/types.js';
	import { money, type TeamSize } from '../../parts.js';
	import { LEAGUES, LEAGUE_IDS, TIER_NAMES, capOf, type LeagueId } from '../../teams/leagues.js';
	import { teamStyle } from '../colors.js';
	import { useStage } from '../stage.svelte.js';

	interface Props {
		size: TeamSize;
		/** Who is in which league. The usual if there's no career. */
		members?: Career['members'] | null;
		current?: string | null;
		/** What's above it on the stage, and below. */
		top: number;
		bottom?: number;
		onteam?: (team: string, league: LeagueId) => void;
		onleague?: (league: LeagueId) => void;
	}
	let { size, members = null, current = null, top, bottom = 0, onteam, onleague }: Props = $props();

	const TIERS = [2, 1, 0] as const;
	const tiers = TIERS.map((tier) => ({
		tier,
		leagues: LEAGUE_IDS.filter((id) => LEAGUES[id].tier === tier)
	}));
	const stage = useStage();
	const height = $derived(stage.height - top - bottom);
	const row = $derived(height / LEAGUE_IDS.length);

	/** Long names need smaller letters, above all in a full row. */
	function lettering(team: string, count: number): number {
		const longest = Math.max(...team.split(' ').map((word) => word.length));
		if (longest <= 8) return 16;
		return longest > 9 && count > 11 ? 12.2 : 13.8;
	}
</script>

<div class="wall" style:top="{top}px" style:height="{height}px">
	{#each tiers as { tier, leagues } (tier)}
		<div class="tier" style:height="{leagues.length * row}px">
			<div class="cap">
				<b>Tier {TIER_NAMES[tier]}</b>
				<span>{money(capOf(tier, size))} cap</span>
			</div>
			<div class="leagues">
				{#each leagues as id (id)}
					{@const teams = members?.[id] ?? LEAGUES[id].teams}
					<div class="league">
						{#if onleague}
							<button class="name" onclick={() => onleague(id)}>{LEAGUES[id].name}</button>
						{:else}
							<div class="name">{LEAGUES[id].name}</div>
						{/if}
						{#each teams as team (team)}
							{#if onteam}
								<button
									class="team"
									class:on={team === current}
									aria-pressed={current ? team === current : undefined}
									style="{teamStyle(team)};font-size:{lettering(team, teams.length)}px"
									onclick={() => onteam(team, id)}
								>
									{team}
								</button>
							{/if}
						{/each}
					</div>
				{/each}
			</div>
		</div>
	{/each}
</div>

<style>
	.wall {
		position: absolute;
		inset: 0 0 auto;
	}

	.tier {
		display: flex;
	}

	.cap {
		flex: none;
		width: 104px;
		padding: 7px 0 0 12px;
		background: var(--black);
		box-shadow: inset 0 -4px 0 var(--ink);
		white-space: nowrap;
	}

	.cap b {
		display: block;
		font-size: 21px;
		font-weight: 900;
		line-height: 22px;
	}

	.cap span {
		font-size: 15px;
		font-weight: 600;
		letter-spacing: -0.01em;
		color: var(--muted);
	}

	.leagues {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.league {
		display: flex;
		flex: 1;
		min-height: 0;
	}

	.name {
		display: flex;
		align-items: center;
		flex: none;
		width: 212px;
		padding: 0 2px 0 12px;
		background: var(--panel);
		box-shadow: inset 0 -1px 0 #0006;
		font-size: 16.5px;
		font-weight: 700;
		letter-spacing: -0.015em;
		line-height: 1.05;
	}

	button.name:hover {
		background: #fff;
		color: var(--ink);
	}

	.team {
		position: relative;
		flex: 1 1 0;
		min-width: 0;
		padding: 0 2px 0 13px;
		background: var(--main);
		color: var(--on-main);
		box-shadow:
			inset 7px 0 0 var(--second),
			inset 0 -1px 0 #0003;
		font-weight: 800;
		font-stretch: 88%;
		line-height: 1.02;
	}

	.team:hover {
		z-index: 2;
		outline: 4px solid #fff;
	}

	.team.on {
		z-index: 3;
		outline: 6px solid var(--yellow);
	}
</style>
