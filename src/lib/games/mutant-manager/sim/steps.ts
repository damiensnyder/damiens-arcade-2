// Working through a player's steps, and what the steps still to come say about the ball.

import { hypot } from './math.js';
import { STILL } from './movement.js';
import { inBox, type Condition, type PlayerId, type Step, type Who } from './play.js';
import type { Giver, Picture, Player, Snap, Vec } from './state.js';

/** Do the steps, in both branches of every option, include one of these? */
export function includes(steps: readonly Step[], test: (s: Step) => boolean): boolean {
	return steps.some((s) =>
		s.op === 'if' ? includes(s.then, test) || includes(s.else, test) : test(s)
	);
}

const isPass = (s: Step) => s.op === 'pass';
const givesBall = (s: Step) =>
	s.op === 'handoff' || s.op === 'pitch' || s.op === 'pass' || s.op === 'fake';
const needsBall = (s: Step) => givesBall(s) || s.op === 'scramble';

export function hasPassLeft(p: Player): boolean {
	return includes(p.script, isPass);
}

/** Still has the ball to hand off, pitch, fake or throw. */
export function hasBallWorkLeft(p: Player): boolean {
	return includes(p.script, givesBall);
}

/** What a script does from its first step with the ball on. */
export function fromFirstBallStep(p: Player): Step[] {
	const script = p.script;
	const k = script.findIndex((s) => includes([s], givesBall));
	return k < 0 ? [] : script.slice(k);
}

function gifts(
	steps: readonly Step[],
	toAnyone: boolean,
	out: { to: PlayerId | null; how: 'handoff' | 'pitch' | 'pass' }[] = []
) {
	for (const s of steps) {
		if (s.op === 'if') {
			gifts(s.then, toAnyone, out);
			gifts(s.else, toAnyone, out);
		} else if (s.op === 'pass') {
			for (const r of s.reads) out.push({ to: r.to, how: 'pass' });
			if (s.any && toAnyone) out.push({ to: null, how: 'pass' });
		} else if (s.op === 'handoff' || s.op === 'pitch') out.push({ to: s.to, how: s.op });
	}
	return out;
}

/** The man who is to give p the ball, and how: whoever has it, or somebody he gives it to first. */
export function giverOf(s: Snap, p: Player): Giver | null {
	const known = s.givers;
	if (known.tick !== s.tick || known.holder !== s.holder || known.events !== s.events.length) {
		s.givers = { tick: s.tick, holder: s.holder, events: s.events.length, of: new Map() };
	}
	const before = s.givers.of.get(p.index);
	if (before !== undefined) return before;
	let found: Giver | null =
		s.ball?.inAir && s.ball.target === p ? { from: s.ball.passer, how: 'air' } : null;
	const first = s.ball?.inAir ? s.ball.target : s.holder;
	let line: Player[] = [];
	if (first && !first.runningFree) {
		// he may have the ball himself now, and get it back later
		line =
			first === p
				? gifts(p.script, false).flatMap((g) => (g.to && g.to !== p.id ? [s.byId.get(g.to)!] : []))
				: [first];
	}
	const seen = new Set<Player>();
	while (line.length && !found) {
		const q = line.shift()!;
		if (seen.has(q)) continue;
		seen.add(q);
		for (const g of gifts(q.script, q === s.holder && !s.thrown)) {
			if (g.to === p.id || g.to === null) {
				found = { from: q, how: g.how };
				if (g.to === p.id && g.how === 'handoff') break;
			} else line.push(s.byId.get(g.to)!);
		}
	}
	s.givers.of.set(p.index, found);
	return found;
}

/** The number of the offensive player a defense means, as they lined up (or, for the ball, as a picture shows it). */
export function indexOf(s: Snap, who: Who, seen?: Picture): number {
	switch (who.by) {
		case 'ball':
			return seen?.holder ?? s.snapTaker.index;
		case 'L':
			return who.n - 1;
		case 'R':
			return s.size - who.n;
		case 'near': {
			let best = 0;
			let gap = Infinity;
			s.offenseStart.forEach(([x, y], i) => {
				const d = hypot(x - (s.ballX + who.x), y - (s.los + who.y));
				if (d < gap) [best, gap] = [i, d];
			});
			return best;
		}
	}
}

function holds(s: Snap, p: Player, c: Condition): boolean {
	const seen = s.seenBy(p);
	if (c.kind === 'run')
		return (
			seen.run ||
			(seen.holder !== null && seen.offense[seen.holder * 4 + 1] > s.los && !seen.thrown)
		);
	if (c.kind === 'pass')
		return (
			seen.thrown ||
			(seen.holder !== null && !seen.run && seen.offense[seen.holder * 4 + 1] < s.los - 2.5)
		);
	const [ox, oy] = c.frame === 'me' ? [p.x, p.y] : [s.ballX, s.los];
	const others: Vec[] =
		p.side === 'O'
			? s.defense.map((d) => [d.x, d.y])
			: s.offense.map((_, i) => [seen.offense[i * 4], seen.offense[i * 4 + 1]]);
	if (c.who === 'any') return others.some(([x, y]) => inBox(x - ox, y - oy, c.box));
	let k = 0;
	if (c.who === 'nearest') {
		let gap = Infinity;
		others.forEach(([x, y], i) => {
			const d = hypot(x - p.x, y - p.y);
			if (d < gap) [k, gap] = [i, d];
		});
	} else k = indexOf(s, c.who);
	return inBox(others[k][0] - ox, others[k][1] - oy, c.box);
}

/** The steps to come, with options settled the way things look now. */
export function outlook(s: Snap, p: Player, steps: readonly Step[]): readonly Step[] {
	for (let first = steps[0]; first?.op === 'if'; first = steps[0])
		steps = [...(holds(s, p, first.cond) ? first.then : first.else), ...steps.slice(1)];
	return steps;
}

function start(s: Snap, p: Player, step: Step): void {
	p.current = step;
	p.startedAt = s.t;
	p.legFrom = null;
	if (step.op !== 'to' && step.op !== 'go') p.cutAt = null;
	p.memory = {};
}

/** Moves p on to his next step, choosing at options. A step that needs the ball is skipped by a man who won't get it. */
export function nextStep(s: Snap, p: Player): void {
	if (
		p.side === 'O' &&
		s.holder !== p &&
		p.queue.length &&
		includes(p.queue.slice(0, 1), givesBall) &&
		giverOf(s, p)
	) {
		return start(s, p, { op: 'hold' });
	}
	while (p.queue.length) {
		const step = p.queue.shift()!;
		if (step.op === 'if') {
			const result = holds(s, p, step.cond);
			s.log({ type: 'read', who: p.index, result });
			p.queue = [...(result ? step.then : step.else), ...p.queue];
		} else if (p.side === 'D' || s.holder === p || !needsBall(step)) return start(s, p, step);
	}
	p.current = null;
}

/** Does his steps until one of them says where to go. */
export function runSteps(
	s: Snap,
	p: Player,
	act: (step: Step) => Vec | null,
	whenOut: () => Vec
): Vec {
	for (let i = 0; i < 12; i++) {
		if (!p.current) {
			if (p.queue.length) nextStep(s, p);
			if (!p.current) return whenOut();
		}
		const v = act(p.current);
		if (v) return v;
		p.current = null;
	}
	return STILL;
}
