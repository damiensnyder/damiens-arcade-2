<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { overCap } from '../../career/finances.js';
	import { gameNow, opponentNow } from '../../career/rules.js';
	import { calendarYear, type Career } from '../../career/types.js';
	import { money } from '../../parts.js';
	import { game } from '../../state.svelte.js';

	let { career }: { career: Career } = $props();

	const base = $derived(`/mutant-manager/career/${career.id}`);
	const TABS = [
		['', 'Standings'],
		['/schedule', 'Schedule'],
		['/roster', 'Roster'],
		['/finances', 'Finances'],
		['/stats', 'Stats'],
		['/practice', 'Practice'],
		['/settings', 'Settings']
	];
	const path = $derived(page.url.pathname.replace(base, '').replace(/^\/history$/, ''));

	interface Next {
		label: string;
		href?: string;
		run?: () => void;
		bad?: boolean;
	}
	/** What has to happen for the career to go on, from anywhere. */
	const next = $derived.by((): Next => {
		const { phase, week, year, playoffs } = career;
		if (phase === 'over') return { label: 'Season’s end', href: base + '/end' };
		if (phase === 'new') {
			const label = `Start ${calendarYear(year)}`;
			if (path !== '/next') return { label, href: base + '/next' };
			const start = () => {
				game.startSeason();
				void goto(base);
			};
			return { label, run: start };
		}
		const over = overCap(career);
		if (over) return { label: `${money(over)} over the cap`, href: base + '/roster', bad: true };
		if (game.broken) return { label: 'The simulator didn’t load' };
		const mine = gameNow(career);
		if (mine && !career.games[mine.key]) {
			const what =
				phase === 'season'
					? `Play week ${week + 1}`
					: phase === 'cup'
						? `Play ${opponentNow(career)}`
						: playoffs!.length > 1
							? 'Play the final'
							: 'Play the semifinal';
			return { label: game.simulating ? 'Playing…' : what, href: base + '/week' };
		}
		if (!mine && phase === 'season' && career.byeSeen !== week)
			return { label: `Bye week: go to week ${week + 2}`, run: () => game.skipWeekOff() };
		return { label: 'Other games finishing…' };
	});
</script>

<nav class="bar">
	<a href="/mutant-manager">Main menu</a>
	{#each TABS as [to, label] (to)}
		<a href={base + to} class:on={path === to} aria-current={path === to ? 'page' : undefined}>
			{label}
		</a>
	{/each}
	{#if game.full}
		<a href="/mutant-manager/load" class="full">
			Browser full: delete a career
		</a>
	{/if}
	{#if next.href}
		<a href={next.href} class="next" class:bad={next.bad}>{next.label}</a>
	{:else}
		<button class="next" disabled={!next.run} onclick={next.run}>{next.label}</button>
	{/if}
</nav>

<style>
	nav .on {
		background: #fff;
		color: var(--ink);
	}

	nav:has(.full) > * {
		padding: 0 12px;
	}

	nav .full {
		margin-left: auto;
		background: var(--red);
		color: #fff;
	}

	nav .next {
		margin-left: auto;
		padding: 0 34px;
		background: var(--yellow);
		font-size: 22px;
		font-weight: 800;
		color: var(--ink);
	}

	nav .full + .next {
		margin-left: 0;
	}

	nav .next:hover {
		background: var(--yellow-light);
		color: var(--ink);
	}

	nav .next.bad {
		background: var(--red);
		color: #fff;
	}

	nav .next:disabled {
		background: none;
		font-size: 18px;
		font-weight: 600;
		color: var(--muted);
	}
</style>
