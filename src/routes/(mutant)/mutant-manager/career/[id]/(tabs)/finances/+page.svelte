<script lang="ts">
	import {
		gameCost,
		gamePay,
		partsBought,
		payOf,
		weeklyShare,
		winRate
	} from '$lib/games/mutant-manager/career/finances.js';
	import { gameNow } from '$lib/games/mutant-manager/career/rules.js';
	import { careerCap, gamesOf } from '$lib/games/mutant-manager/career/season.js';
	import { calendarYear, type Account } from '$lib/games/mutant-manager/career/types.js';
	import { funds, money, tenths } from '$lib/games/mutant-manager/parts.js';
	import { game } from '$lib/games/mutant-manager/state.svelte.js';
	import { inLeague } from '$lib/games/mutant-manager/teams/leagues.js';
	import CapMeter from '$lib/games/mutant-manager/ui/parts/CapMeter.svelte';
	import { useStage } from '$lib/games/mutant-manager/ui/stage.svelte.js';
	import { score } from '$lib/games/mutant-manager/ui/text.js';

	interface Row extends Omit<Account, 'funds'> {
		when: string;
		what: string;
		parts: number;
		funds: number | null;
	}

	const stage = useStage();
	const career = $derived(game.career!);
	const parts = $derived(partsBought(career));

	/** This season's games, by what they're called in the accounts. */
	const games = $derived(new Map(gamesOf(career, career.city).map((g) => [g.key.split('-')[0], g])));

	function nameOf(key: string): { when: string; what: string } {
		if (key === 'start') {
			const joined = career.joiningBonus && `Joined ${inLeague(career.league)}`;
			// a season that was under way before there were accounts
			const when = career.evenFrom > career.year ? 'Before' : `Start of ${calendarYear(career.year)}`;
			return { when, what: joined || '' };
		}
		if (key === 'end') {
			const prizes = career.summary?.prizes ?? [];
			return { when: 'Prizes', what: prizes.map((p) => p.name).join(', ') };
		}
		const played = games.get(key);
		if (!played) return { when: '', what: '' };
		const { label, game: g, score: s } = played;
		if (!g) return { when: label, what: 'Bye' };
		const home = g.home === career.city;
		const [us, them] = home ? [0, 1] : [1, 0];
		const result = s && `${s[us] > s[them] ? 'Won' : 'Lost'} ${score(s[us], s[them])}`;
		return { when: label, what: [home ? g.away : `At ${g.home}`, result].filter(Boolean).join(', ') };
	}

	const rows = $derived(
		career.accounts.map((a, i): Row => ({ ...a, ...nameOf(a.key), parts: parts[i] }))
	);

	/** What the next week or game comes to, and the parts bought before it. */
	const next = $derived.by((): Row | null => {
		const { phase, week, playoffs, cup } = career;
		const bought = parts.at(-1)!;
		const none = { league: 0, game: 0, service: 0, prize: 0, parts: bought, funds: null };
		const mine = gameNow(career);
		if (phase === 'season') {
			const key = `${week}`;
			const forGame = mine && { game: gamePay(career, mine), service: gameCost(career) };
			return { ...none, league: weeklyShare(career), ...forGame, key, ...nameOf(key) };
		}
		if (mine) {
			const key = phase === 'cup' ? `c${cup!.round}` : `p${playoffs!.length - 1}`;
			return { ...none, key, ...nameOf(key), game: gamePay(career, mine) };
		}
		return tenths(bought) ? { ...none, key: 'next', when: 'Now', what: '', funds: career.bank } : null;
	});

	const sum = (of: (row: Row) => number) => rows.reduce((total, row) => total + of(row), 0);
	const height = $derived(Math.min(54, (stage.height - 170) / (rows.length + (next ? 2 : 1))));

	const signed = (v: number) => (tenths(v) ? (v > 0 ? '+' : '') + money(v) : '');
</script>

{#snippet amounts(row: Omit<Row, 'key' | 'when' | 'what'>)}
	<td>{signed(row.league)}</td>
	<td>{signed(row.game)}</td>
	<td>{signed(row.prize)}</td>
	<td>{signed(-row.service)}</td>
	<td>{signed(-row.parts)}</td>
	<td class="funds">{row.funds === null ? '' : funds(row.funds)}</td>
{/snippet}

<header>
	<p>Funds available: <b>{funds(career.bank)}</b></p>
	<p>Win rate, last ten games: <b>{Math.round(winRate(career) * 100)}%</b></p>
	<div><CapMeter pay={payOf(career)} cap={careerCap(career)} /></div>
</header>

<table style:--row="{height}px">
	<thead>
		<tr>
			<th></th>
			<th></th>
			<th>League</th>
			<th>Game</th>
			<th>{career.joiningBonus ? 'Bonuses' : 'Prizes'}</th>
			<th>Service</th>
			<th>Parts</th>
			<th>Funds</th>
		</tr>
	</thead>
	<tbody>
		{#each rows as row (row.key)}
			<tr>
				<td><b>{row.when}</b></td>
				<td>{row.what}</td>
				{@render amounts(row)}
			</tr>
		{/each}
		{#if next}
			<tr class="next">
				<td><b>{next.when}</b></td>
				<td>{next.what}</td>
				{@render amounts(next)}
			</tr>
		{/if}
	</tbody>
	<tfoot>
		<tr>
			<td><b>Total so far</b></td>
			<td></td>
			{@render amounts({
				league: sum((r) => r.league),
				game: sum((r) => r.game),
				prize: sum((r) => r.prize),
				service: sum((r) => r.service),
				parts: sum((r) => r.parts),
				funds: null
			})}
		</tr>
	</tfoot>
</table>

<style>
	header {
		position: absolute;
		inset: 64px 0 auto;
		display: flex;
		align-items: center;
		gap: 44px;
		height: 56px;
		padding-left: 28px;
		font-size: 20px;
		font-weight: 600;
		white-space: nowrap;
	}

	header b {
		margin-left: 4px;
		font-size: 25px;
		font-weight: 900;
	}

	header div {
		height: 100%;
		margin-left: auto;
	}

	table {
		position: absolute;
		top: 120px;
		width: 100%;
		border-spacing: 0;
		font-size: min(21px, calc(var(--row) * 0.56));
		font-weight: 600;
		line-height: 1.1;
	}

	th,
	td {
		width: 142px;
		padding: 0 28px 0 0;
		text-align: right;
		white-space: nowrap;
	}

	th {
		height: 44px;
		font-size: 17px;
		font-weight: 700;
		color: var(--muted);
	}

	:is(td, th):nth-child(-n + 2) {
		padding-left: 28px;
		text-align: left;
	}

	:is(td, th):first-child {
		width: 210px;
	}

	:is(td, th):nth-child(2) {
		width: auto;
	}

	td {
		height: var(--row);
		background: var(--panel);
		border-bottom: 1px solid var(--slate);
	}

	.funds {
		font-weight: 900;
	}

	.next td {
		background: var(--ink);
		color: var(--yellow);
	}

	tfoot td {
		background: var(--black);
		font-weight: 800;
	}
</style>
