// How a defense picks its play. It sees how the offense has lined up, the yards to go, both teams and what has happened
// in this game so far, never the play that was called. Each defense is weighed as drawn and flipped.
//
//   1. does it fit: enough men on each side for the receivers there, and enough up front for a run (weights learned from
//      a great many simulated plays, in the data files)
//   2. what has worked against this formation, and ones like it, in this game
//   3. a little chance

import type { Levels } from '../parts.js';
import { FIELD_WIDTH, type TeamSize } from '../parts.js';
import { exp, hypot, sum } from './math.js';
import { centerOf, flipDefense, type ManStep, type Play, type SpyStep, type Step } from './play.js';
import type { Outcome } from './result.js';
import type { Rng } from './rng.js';

type Spot = [x: number, y: number];

export interface CoordinatorData {
	/** Which features the weights are for. */
	names: string[];
	/** Near the goal and farther out. */
	weights: [number[], number[]];
	spreads: number[];
	/** Formations with results on record, how alike others have to be to count, and how much evidence is enough. */
	formations: Spot[][];
	likeness: number;
	doubt: number;
	/** By defense: near the goal and farther out, as drawn and flipped, thousandths of a point against each formation. */
	table: Record<string, [[number[], number[]], [number[], number[]]]>;
}

/** A play the defense has been through in this game. */
export interface Met {
	formation: Spot[];
	defense: string;
	flipped: boolean;
	yards: number;
	outcome: Outcome;
	yardsToGo: number;
}

export interface Question {
	size: TeamSize;
	offensePlay: Play;
	defenses: Play[];
	/** Each team's players, p1 first. */
	offense: readonly Levels[];
	defense: readonly Levels[];
	yardsToGo: number;
	met: readonly Met[];
	/** Practice, where the same play is run over and over: slower to learn, forgetful, and keen to change the call. */
	practice?: boolean;
}

/** The best few defenses are considered. One worse by `chance` is called about a third as often. */
const GAME = { learn: 8, chance: 0.012, best: 8 };
const PRACTICE = { learn: 30, chance: 0.02, best: 12, forget: 0.9, again: [0.3, 0.5, 0.7, 0.85] };
const NEAR_GOAL = 9;

interface Look {
	at: Spot[];
	/** Left to right. */
	order: number[];
	middle: number;
	passer: number;
	/** Shoulder to shoulder with the center. */
	line: number[];
	rest: number[];
}

function lookAt(play: Play): Look {
	const at = play.players.map((p): Spot => [p.x, p.y]);
	const all = at.map((_, i) => i);
	const center = play.players.findIndex((p) => p.id === centerOf(play)?.id);
	const middle = at[center][0];
	const passer = play.players.findIndex((p) => p.id === play.ball);
	const line = [center];
	for (const side of [-1, 1]) {
		let x = middle;
		for (const i of all
			.filter((i) => at[i][1] > -1.8 && i !== center && (at[i][0] - middle) * side > 0)
			.sort((a, b) => Math.abs(at[a][0] - middle) - Math.abs(at[b][0] - middle))) {
			if (Math.abs(at[i][0] - x) > 2.7 || Math.abs(at[i][0] - middle) > 5.6) continue;
			line.push(i);
			x = at[i][0];
		}
	}
	return {
		at,
		order: [...all].sort((a, b) => at[a][0] - at[b][0] || at[a][1] - at[b][1]),
		middle,
		passer,
		line,
		rest: all.filter((i) => !line.includes(i) && i !== passer)
	};
}

function manOf(step: ManStep, look: Look): number {
	const { who } = step;
	if (who.by === 'ball') return look.passer;
	if (who.by === 'near')
		return look.at.reduce(
			(best, [x, y], i) =>
				hypot(x - who.x, y - who.y) < hypot(look.at[best][0] - who.x, look.at[best][1] - who.y)
					? i
					: best,
			0
		);
	let order = look.order;
	if (step.switching) {
		order = order.filter((i) => look.rest.includes(i));
		if (!order.length) order = look.order.filter((i) => i !== look.passer);
	}
	const n = Math.min(who.n, order.length);
	return order[who.by === 'L' ? n - 1 : order.length - n];
}

type Job = Extract<Step, { op: 'man' | 'zone' | 'rush' | 'tackle' | 'spy' }>;

/** What he is mostly there for: his first job, going by the "otherwise" of an option. */
function jobOf(steps: readonly Step[]): Job | null {
	for (const s of steps) {
		if (s.op === 'if') return jobOf(s.else) ?? jobOf(s.then);
		if (s.op === 'man' || s.op === 'zone' || s.op === 'rush' || s.op === 'tackle' || s.op === 'spy')
			return s;
	}
	return null;
}

const over = (v: number) => Math.max(0, v);
const yes = (v: boolean) => (v ? 1 : 0);
const mean = (values: number[], among = values.length) => sum(values) / among;

/** The strongest three. */
const front = (team: readonly Levels[], who: number[]) =>
	sum(
		who
			.map((i) => team[i].abs)
			.sort((a, b) => b - a)
			.slice(0, 3)
	) / 3;

/** What there is to like and dislike about a defense against a formation, in numbers. */
function features(
	look: Look,
	play: Play,
	{ size, offense, defense }: Question
): Record<string, number> {
	const { at, middle, line, rest } = look;
	const half = FIELD_WIDTH[size] / 2;
	const all = play.players.map((_, i) => i);
	const spot = play.players.map((p): Spot => [
		(p.from === null ? 0 : at[p.from === 'snap' ? look.passer : look.order[p.from - 1]][0]) + p.x,
		p.y
	]);
	const job = play.players.map((p) => jobOf(p.steps));
	const quick = (l: Levels) => (l.legs + l.feet) / 2;
	const side = (x: number) => (x < middle - 1.2 ? -1 : x > middle + 1.2 ? 1 : 0);

	const men = new Map<number, number[]>();
	const zones: { i: number; x: number; left: number; right: number; from: number }[] = [];
	const rush: number[] = [];
	job.forEach((j, i) => {
		if (j?.op === 'man') {
			const m = manOf(j, look);
			men.set(m, [...(men.get(m) ?? []), i]);
		} else if (j?.op === 'zone') {
			const left = Math.max(1 - half, j.box[0]);
			const right = Math.min(half - 1, j.box[1]);
			zones.push({ i, x: (left + right) / 2, left, right, from: j.box[2] > -90 ? j.box[2] : -9 });
		} else if (j) rush.push(i);
	});

	// coverage on each side against the men who can catch there
	let short = 0;
	let extra = 0;
	for (const s of [-1, 1]) {
		const there = rest.filter((i) => side(at[i][0]) === s);
		const covered =
			sum(there.map((i) => men.get(i)?.length ?? 0)) +
			sum(zones.map((z) => (side(z.x) === s ? 1 : side(z.x) === 0 ? 0.5 : 0)));
		const gap = there.length - covered;
		short += over(gap) * over(gap);
		extra += over(-gap - 1);
	}

	// nobody near a receiver at the snap
	let uncovered = 0;
	let slower = 0;
	let far = 0;
	let alone = 0;
	for (const i of rest.filter((i) => Math.abs(at[i][0] - middle) > 2)) {
		const [x] = at[i];
		const on = men.get(i);
		if (!on && !zones.some((z) => z.left - 1 <= x && x <= z.right + 1)) uncovered++;
		const near = all
			.filter((d) => !rush.includes(d))
			.map((d) => hypot(spot[d][0] - x, spot[d][1] - 3));
		alone += over((near.length ? Math.min(...near) : 15) - 5);
		if (on) {
			const away = (d: number) => hypot(spot[d][0] - x, spot[d][1]);
			const d = on.reduce((a, b) => (away(b) < away(a) ? b : a));
			slower += over(quick(offense[i]) - quick(defense[d]));
			far += over(away(d) - 7);
		}
	}

	// the inside: men near the ball against the men blocking there
	const deep = all.filter(
		(i) =>
			job[i] &&
			!rush.includes(i) &&
			(spot[i][1] >= 8 || zones.some((z) => z.i === i && z.from >= 5))
	);
	const box = all.filter((i) => Math.abs(spot[i][0] - middle) <= 5 && spot[i][1] <= 5.5);
	const upFront = all.filter((i) => Math.abs(spot[i][0] - middle) <= 4 && spot[i][1] <= 2.6);
	const backs = rest.filter((i) => Math.abs(at[i][0] - middle) <= 6 && at[i][1] < -2);
	const blockers = line.length + backs.length;

	// the edges: somebody outside the last blocker on each side
	let edge = 0;
	for (const s of [-1, 1]) {
		const lead = rest.filter(
			(i) => (at[i][0] - middle) * s > 2 && Math.abs(at[i][0] - middle) < 11
		).length;
		const there = all.filter(
			(i) => 3 <= (spot[i][0] - middle) * s && (spot[i][0] - middle) * s <= 11 && spot[i][1] <= 7
		).length;
		edge +=
			over(lead + 1 - there) + (there ? 0 : backs.filter((i) => side(at[i][0]) === s).length * 0.5);
	}

	const rushers = rush.filter((i) => spot[i][1] <= 5);
	const n = rushers.length;
	const push = (team: readonly Levels[], who: number[]) =>
		who.length ? sum(who.map((i) => team[i].abs + team[i].feet)) / (2 * who.length) : 0;

	const middleO = mean(at.map((p) => p[0]));
	const middleD = mean(spot.map((p) => p[0]));
	const offCenter = Math.abs(middleO - middleD);
	const width = (spots: Spot[], from: number) =>
		Math.sqrt(mean(spots.map((p) => (p[0] - from) * (p[0] - from))));
	const count = (test: (j: Job) => boolean) => job.filter((j) => j && test(j)).length;
	const covers = (j: Job): j is Extract<Job, { op: 'man' | 'zone' }> =>
		j.op === 'man' || j.op === 'zone';

	return {
		short,
		over: extra,
		uncovered,
		'slow man': slower,
		'far man': far,
		alone,
		double: sum([...men.values()].map((m) => over(m.length - 1))),
		'man on line': sum(line.map((i) => men.get(i)?.length ?? 0)),
		deep0: yes(deep.length === 0),
		deep2: yes(deep.length >= 2),
		zones: zones.length,
		'light box': over(blockers + 1 - box.length),
		'light front': over(line.length - upFront.length),
		'heavy box': over(box.length - blockers - 1),
		'front weak': over(
			front(offense, line) - front(defense, upFront.length ? upFront : box.length ? box : all)
		),
		edge,
		rushers: n,
		'rush over': over(n - line.length),
		'rush few': over(3 - n),
		'rush edge': ((push(defense, rushers) - push(offense, line)) * n) / 4,
		'qb deep rush': (n * (-at[look.passer][1] - 4)) / 4,
		'off center': offCenter,
		'cover off center': Math.abs(
			mean(
				rest.map((i) => at[i][0]),
				Math.max(1, rest.length)
			) -
				mean(
					all.filter((i) => !rush.includes(i)).map((i) => spot[i][0]),
					Math.max(1, size - rush.length)
				)
		),
		'tackle spread': mean(spot.map((p) => over(p[1] - 6))),
		'rush 1': yes(n === 1),
		'rush 2': yes(n === 2),
		'rush 4': yes(n === 4),
		'rush 5': yes(n === 5),
		'short any': yes(short > 0),
		'zones none': yes(zones.length === 0),
		'zones four': yes(zones.length === 4),
		'far off': yes(offCenter >= 3),
		press: count((j) => covers(j) && j.depth === 'press'),
		under: count((j) => covers(j) && j.depth === 'under'),
		'run first': count((j) => (covers(j) || j.op === 'spy') && j.run),
		switch: count((j) => j.op === 'man' && j.switching),
		outside: count((j) => covers(j) && j.leverage === 'outside'),
		inside: count((j) => covers(j) && j.leverage === 'inside'),
		pursue: count((j) => j.op === 'tackle'),
		'on the ball': spot.filter((p) => p[1] <= 1.6).length,
		middle: spot.filter((p) => Math.abs(p[0] - middle) <= 4 && p[1] > 2.6 && p[1] < 7).length,
		width: width(spot, middleD) - width(at, middleO)
	};
}

/** The average distance between two formations, with their men paired off the best way. */
export function mismatch(a: readonly Spot[], b: readonly Spot[]): number {
	const n = a.length;
	const cost = a.map((p) => b.map((q) => hypot(p[0] - q[0], p[1] - q[1])));
	const u = Array<number>(n + 1).fill(0);
	const v = Array<number>(n + 1).fill(0);
	const pair = Array<number>(n + 1).fill(0);
	const way = Array<number>(n + 1).fill(0);
	for (let i = 1; i <= n; i++) {
		pair[0] = i;
		let j0 = 0;
		const least = Array<number>(n + 1).fill(Infinity);
		const used = Array<boolean>(n + 1).fill(false);
		do {
			used[j0] = true;
			const i0 = pair[j0];
			let step = Infinity;
			let next = 0;
			for (let j = 1; j <= n; j++) {
				if (used[j]) continue;
				const c = cost[i0 - 1][j - 1] - u[i0] - v[j];
				if (c < least[j]) [least[j], way[j]] = [c, j0];
				if (least[j] < step) [step, next] = [least[j], j];
			}
			for (let j = 0; j <= n; j++) {
				if (used[j]) {
					u[pair[j]] += step;
					v[j] -= step;
				} else least[j] -= step;
			}
			j0 = next;
		} while (pair[j0] !== 0);
		while (j0) {
			pair[j0] = pair[way[j0]];
			j0 = way[j0];
		}
	}
	return sum(pair.slice(1).map((i, j) => cost[i - 1][j])) / n;
}

const sorted = (spots: Spot[]) => spots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const flipped = (spots: readonly Spot[]) => spots.map(([x, y]): Spot => [-x, y]);

/** A short name for a defense that two copies of it share, whatever they are called. */
export function defenseKey(play: Play): string {
	const text = JSON.stringify(play.players, (_, v) =>
		typeof v === 'number' ? Math.round(v * 10) / 10 + 0 : v
	);
	let h = 5381;
	for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) % 4294967291;
	return h.toString(36);
}

/** Points a play was worth to the offense, near enough to compare one call with another. */
function worth(m: Met): number {
	if (m.outcome === 'td' || m.yards >= m.yardsToGo) return 0.55;
	if (m.outcome === 'interception' || m.outcome === 'fumble' || m.outcome === 'safety')
		return -0.55;
	return Math.max(-0.35, Math.min(0.4, (m.yards - 4.5) * 0.045));
}

export interface Odds {
	/** How likely each defense is to be called: as drawn at 2i, flipped at 2i + 1. */
	chances: number[];
	formation: Spot[];
	keys: string[];
}

export function weigh(q: Question, data: CoordinatorData): Odds {
	const look = lookAt(q.offensePlay);
	const formation = sorted([...look.at]);
	const range = q.yardsToGo <= NEAR_GOAL ? 0 : 1;
	const like = data.formations.map((f) => exp(-mismatch(formation, f) / data.likeness));
	const likeFlipped = data.formations.map((f) =>
		exp(-mismatch(formation, flipped(f)) / data.likeness)
	);
	const evidence = sum(like) + sum(likeFlipped) + data.doubt;
	const keys = q.defenses.map(defenseKey);
	const rows: number[][] = [];
	const known: number[] = [];
	q.defenses.forEach((play, i) => {
		const results = Object.hasOwn(data.table, keys[i]) ? data.table[keys[i]][range] : null;
		for (const flip of [0, 1]) {
			const f = features(look, flip ? flipDefense(play) : play, q);
			rows.push(data.names.map((n) => f[n]));
			known.push(
				results
					? (sum(like.map((x, k) => x * results[flip][k])) +
							sum(likeFlipped.map((x, k) => x * results[1 - flip][k]))) /
							evidence /
							1000
					: 0
			);
		}
	});
	const means = data.names.map((_, j) => mean(rows.map((r) => r[j])));
	const opening = rows.map(
		(r, i) =>
			sum(r.map((x, j) => (data.weights[range][j] * (x - means[j])) / data.spreads[j])) + known[i]
	);
	const average = mean(opening);

	const how = q.practice ? PRACTICE : GAME;
	const points = opening.map(() => 0);
	const plays = opening.map(() => 0);
	q.met.forEach((m, k) => {
		const age = q.met.length - 1 - k;
		const fade = q.practice ? PRACTICE.forget ** age : 1;
		const same = exp(-mismatch(formation, m.formation) / 0.7) * fade;
		const other = exp(-mismatch(formation, flipped(m.formation)) / 0.7) * fade;
		keys.forEach((key, i) => {
			if (key !== m.defense) return;
			for (const flip of [0, 1]) {
				const w = !!flip === m.flipped ? same : other;
				points[2 * i + flip] += w * (worth(m) - 0.03);
				plays[2 * i + flip] += w;
			}
		});
	});
	const value = opening.map(
		(v, i) => (how.learn * (v - average) + points[i]) / (how.learn + plays[i])
	);
	const least = Math.min(...value);
	const cut = [...value].sort((a, b) => a - b)[Math.min(how.best, value.length) - 1];
	const chances = value.map((v) => (v <= cut ? exp(-(v - least) / how.chance) : 0));
	if (q.practice) {
		PRACTICE.again.forEach((less, k) => {
			const m = q.met.at(-1 - k);
			keys.forEach((key, i) => {
				if (key !== m?.defense) return;
				chances[2 * i] *= less;
				chances[2 * i + 1] *= less;
			});
		});
	}
	const total = sum(chances);
	return { chances: chances.map((c) => c / total), formation, keys };
}

export interface Call {
	index: number;
	flipped: boolean;
	chance: number;
}

/** Draws one call. */
export function draw({ chances }: Odds, rng: Pick<Rng, 'random'>): Call {
	let left = rng.random();
	let i = chances.findIndex((c) => (left -= c) < 0);
	if (i < 0) i = chances.length - 1;
	return { index: i >> 1, flipped: i % 2 === 1, chance: chances[i] };
}
