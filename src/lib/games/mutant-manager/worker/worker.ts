import type { TeamSize } from '../parts.js';
import { draw, weigh, type CoordinatorData } from '../sim/coordinator.js';
import { newGame, playSnap, type Pair, type Side } from '../sim/game.js';
import { logSnap } from '../sim/log.js';
import { flipDefense, parsePlay } from '../sim/play.js';
import { Rng } from '../sim/rng.js';
import type { SnapResult } from '../sim/result.js';
import { runSnap } from '../sim/snap.js';
import type { FromWorker, JobKind, Jobs, SnapQuestion, Tested, ToWorker } from './protocol.js';

const post = (message: FromWorker) => postMessage(message);
const stopped = new Set<number>();

const COORDINATORS: Record<TeamSize, () => Promise<{ default: unknown }>> = {
	7: () => import('../data/coordinator-7.json'),
	9: () => import('../data/coordinator-9.json'),
	11: () => import('../data/coordinator-11.json')
};
const coordinatorFor = async (size: TeamSize) =>
	(await COORDINATORS[size]()).default as CoordinatorData;

/** Lets other questions in, and a stop. */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));
const PATIENCE = 60;

function snap(q: SnapQuestion, record = true): SnapResult {
	const defense = parsePlay(q.defensePlay, 'D', q.size);
	return runSnap(
		{
			size: q.size,
			offense: q.offense,
			defense: q.defense,
			offensePlay: parsePlay(q.offensePlay, 'O', q.size),
			defensePlay: q.flipped ? flipDefense(defense) : defense,
			yardsToGo: q.yardsToGo,
			rng: new Rng(q.seed)
		},
		record,
		q.returns
	);
}

type Handlers = {
	[K in JobKind]: (
		ask: Jobs[K]['ask'],
		id: number,
		progress: (p: Jobs[K]['progress']) => void
	) => Promise<Jobs[K]['answer'] | undefined>;
};

const handlers: Handlers = {
	snap: async (q) => snap(q),

	async call({ count, offensePlay, defenses, ...q }) {
		const odds = weigh(
			{
				...q,
				offensePlay: parsePlay(offensePlay, 'O', q.size),
				defenses: defenses.map((d) => parsePlay(d, 'D', q.size))
			},
			await coordinatorFor(q.size)
		);
		const calls = Array.from({ length: count }, () => draw(odds, Math));
		return { calls, formation: odds.formation, keys: odds.keys };
	},

	async game({ size, cards, rules, from }, id, progress) {
		const data = await coordinatorFor(size);
		const sides = cards.map((card): Side => ({
			men: card.men,
			offense: card.offense.map(({ raw, weight }) => ({
				play: parsePlay(raw, 'O', size),
				weight
			})),
			defense: card.defense.map((raw) => parsePlay(raw, 'D', size))
		})) as Pair<Side>;
		const game = from ? { ...from.game, rules } : newGame(size, rules);
		let log = from?.log ?? [];
		let last = Date.now();
		while (!game.over) {
			const before = { ...game };
			const { drive } = game;
			const { result, summary } = playSnap(game, sides, data);
			log = logSnap(log, before, result, summary, game.score);
			if (game.drive !== drive) progress({ score: game.score, drive });
			if (Date.now() - last < PATIENCE) continue;
			await breathe();
			if (stopped.has(id)) return undefined;
			last = Date.now();
		}
		return { game, log };
	},

	async test({ snaps }, id, progress) {
		let results: Tested[] = [];
		let from = 0;
		let last = Date.now();
		for (const [i, q] of snaps.entries()) {
			const { outcome, yards } = snap(q, false);
			results.push({ outcome, yards });
			if (Date.now() - last < 2 * PATIENCE && i < snaps.length - 1) continue;
			progress({ from, results });
			from = i + 1;
			results = [];
			await breathe();
			if (stopped.has(id)) return undefined;
			last = Date.now();
		}
		return null;
	}
};

onmessage = async ({ data }: MessageEvent<ToWorker>) => {
	const { id } = data;
	if (data.kind === 'stop') {
		stopped.add(id);
		return;
	}
	const run = handlers[data.kind] as Handlers[JobKind];
	try {
		const answer = await run(data.ask as never, id, (progress: unknown) => post({ id, progress }));
		if (answer !== undefined) post({ id, answer });
	} catch (e) {
		console.error(e);
		post({ id, error: e instanceof Error ? e.message : String(e) });
	} finally {
		stopped.delete(id);
	}
};
