// A play as lines to draw: on the cards you pick it from, and on the grass.

import type { TeamSize } from '../parts.js';
import type { PlayerId } from '../sim/play.js';
import {
	goDirection,
	idsOf,
	spotOf,
	standingOf,
	type PlayModel,
	type Spot,
	type Step
} from './model.js';

export interface Line {
	id: PlayerId;
	points: Spot[];
	/** What's at the end of it. */
	end: 'arrow' | 'stop' | 'open' | 'block' | null;
	/** What he does if an option's answer is no. */
	otherwise: boolean;
}
export interface Lines {
	lines: Line[];
	/** The runner, or the first man the passer looks at. */
	star: PlayerId | null;
	handoffs: [from: PlayerId, to: PlayerId][];
}

const RADIANS = Math.PI / 180;
/** Degrees clockwise from upfield. */
const along = ([x, y]: Spot, degrees: number, yards: number): Spot => [
	x + Math.sin(degrees * RADIANS) * yards,
	y + Math.cos(degrees * RADIANS) * yards
];

function blockDirection(step: Extract<Step, { k: 'block' }>, at: Spot): number {
	if (step.how === 'lead') return 0;
	if (step.how === 'count') return { L: -20, R: 20, C: 0 }[step.at[0]] ?? 0;
	if (step.how === 'spot' && step.pt)
		return Math.atan2(step.pt[0] - at[0], step.pt[1] - at[1]) / RADIANS;
	return 90 - step.dir;
}

export function linesOf(m: PlayModel): Lines {
	const out: Lines = { lines: [], star: null, handoffs: [] };
	const follow = (id: PlayerId, from: Spot, steps: readonly Step[], otherwise: boolean) => {
		const points = [from];
		let end: Line['end'] = null;
		const add = () => points.length > 1 && out.lines.push({ id, points, end, otherwise });
		for (const [i, s] of steps.entries()) {
			const at = points.at(-1)!;
			switch (s.k) {
				case 'option':
					end = null;
					add();
					if (s.pick) follow(id, at, s[s.pick], otherwise);
					else {
						follow(id, at, s.then, otherwise);
						follow(id, at, s.else, true);
					}
					return;
				case 'route':
				case 'move': {
					const before = s.pts.length > 1 ? s.pts.at(-2)! : s.pts.length ? at : points.at(-2);
					points.push(...s.pts);
					if (s.pts.length) end = 'arrow';
					if (s.k === 'move') break;
					if (s.end === 'sit') end = points.length > 1 ? 'stop' : null;
					else if (s.end === 'open') end = 'open';
					else if (s.end === 'go') {
						const last = points.at(-1)!;
						const way = goDirection(s, before ?? null, last);
						points.push(along(last, way, points.length > 1 ? 4 : 9));
						end = 'arrow';
					}
					break;
				}
				case 'block':
					if (s.how !== 'lead' && i < steps.length - 1) break;
					points.push(along(at, blockDirection(s, at), 1.7));
					end = 'block';
					break;
				case 'pass':
					out.star ??= (s.reads.find((r) => r.cond !== 'pressured') ?? s.reads[0])?.to ?? null;
					break;
				case 'handoff':
					if (!s.to || s.fake) break;
					out.star ??= s.to;
					out.handoffs.push([id, s.to]);
			}
		}
		add();
	};
	for (const id of idsOf(m)) follow(id, m.players[id].align, m.players[id].steps, false);
	return out;
}

/** What a small picture of a defense shows. */
export interface DefenseLines {
	/** Edges that go on to the end of the picture are infinite. */
	zones: { x0: number; x1: number; y0: number; y1: number }[];
	paths: Spot[][];
	spots: Spot[];
}

export function defenseLines(m: PlayModel, offense: PlayModel): DefenseLines {
	const out: DefenseLines = { zones: [], paths: [], spots: [] };
	const follow = (steps: readonly Step[], at: Spot) => {
		for (const s of steps) {
			if (s.k === 'zone' && s.box)
				out.zones.push({
					x0: s.open.l ? -Infinity : s.box.x0,
					x1: s.open.r ? Infinity : s.box.x1,
					y0: s.open.d ? -Infinity : s.box.y0,
					y1: s.open.u ? Infinity : s.box.y1
				});
			else if (s.k === 'rush') {
				const side = { left: -1.2, right: 1.2, '': 0 }[s.dir];
				out.paths.push([at, [at[0] + side, at[1] - 3.6]]);
			} else if (s.k === 'option') return follow(s[s.pick ?? 'else'], at);
			else if ((s.k === 'move' || s.k === 'route') && s.pts.length) {
				out.paths.push([at, ...s.pts]);
				at = s.pts.at(-1)!;
			}
		}
	};
	const places = offense && standingOf(m, offense);
	for (const [i, id] of idsOf(m).entries()) {
		const spot = places?.[i] ?? spotOf(m.players[id], null);
		out.spots.push(spot);
		follow(m.players[id].steps, spot);
	}
	return out;
}

/** How many yards across a small picture is. */
export const pictureWidth = (size: TeamSize) => ({ 7: 31, 9: 35, 11: 43 })[size];
