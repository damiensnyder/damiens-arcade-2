// What everybody in a play is told to do, drawn on the grass. The man who is picked is in yellow, with what can be dragged.

import { YELLOW, type Pen } from '../field/ink.js';
import { countedDefender, numberOf, targetOf, type Path } from '../plays/edit.js';
import { goDirection, idsOf, spotOf, type Spot, type Step } from '../plays/model.js';
import type { PlayerId } from '../sim/play.js';
import { GO_LENGTH, samePath, type Editor } from './editor.svelte.js';

const DOTTED = [4, 14];

export function paintEditor(pen: Pen, editor: Editor): void {
	const { play, side, man } = editor;
	if (side === 'O' && !editor.atLine && play.ball) {
		pen.style('#fff', 0.7);
		pen.path([[0, 0], play.players[play.ball].align], 4, [3, 13]);
	}
	for (const id of idsOf(play)) if (id !== man) paintScript(pen, editor, id);
	if (man) {
		pen.style(YELLOW);
		pen.ring(pen.spot(editor.placeOf(man)));
		paintScript(pen, editor, man);
	}
	pen.style('#fff');
}

function paintScript(pen: Pen, editor: Editor, id: PlayerId): void {
	const { play, offense, defense } = editor;
	const mine = id === editor.man;
	const wide = mine ? 11 : 6.5;
	const head = mine ? 23 : 17;
	const thin = mine ? 7 : 4;

	const follow = (
		steps: readonly Step[],
		at: Spot,
		before: Spot | null,
		path: Path,
		otherwise: boolean
	) => {
		const dash = otherwise ? [5, 20] : [];
		const line = (...points: Spot[]) => pen.path(points, wide, dash);
		const toMan = (to: PlayerId) => pen.path([at, play.players[to].align], thin, DOTTED);
		for (const [i, s] of steps.entries()) {
			const here: Path = [...path, i];
			const picked = mine && samePath(editor.path, here);
			pen.style(mine ? YELLOW : '#fff', mine ? (editor.path && !picked ? 0.6 : 1) : 0.62);
			switch (s.k) {
				case 'route':
				case 'move': {
					const points = [at, ...s.pts];
					const from = points.length > 1 ? points.at(-2)! : (before ?? at);
					const to = points.at(-1)!;
					if (points.length > 1) line(...points);
					if (s.k === 'route' && s.end === 'go') {
						const came = points.length > 1 ? from : before;
						const way = (goDirection(s, came, to) * Math.PI) / 180;
						const end: Spot = [
							to[0] + Math.sin(way) * GO_LENGTH,
							to[1] + Math.cos(way) * GO_LENGTH
						];
						line(to, end);
						pen.head(to, end, head);
						if (picked) pen.knob(end);
					} else if (points.length > 1) {
						if (s.k === 'route' && s.end === 'sit') pen.bar(from, to, head * 0.8);
						else if (s.k === 'route' && s.end === 'open') pen.circle(to, head * 0.75, wide * 0.8);
						else if (i === steps.length - 1) pen.head(from, to, head);
					}
					if (picked) s.pts.forEach((p) => pen.knob(p));
					if (s.pts.length) {
						before = from;
						at = to;
					}
					break;
				}
				case 'block': {
					if (s.how === 'lead') {
						if (s.to) toMan(s.to);
						break;
					}
					if (s.how === 'spot') {
						if (!s.pt) break;
						line(at, s.pt);
						pen.cross(s.pt, picked);
						break;
					}
					const defender = s.how === 'count' && countedDefender(s, offense, defense, at);
					if (defender) {
						line(at, defender);
						if (mine) pen.ring(defender);
						break;
					}
					const way = s.how === 'way' ? (s.dir * Math.PI) / 180 : Math.PI / 2;
					const end: Spot = [at[0] + Math.cos(way) * 2.5, at[1] + Math.sin(way) * 2.5];
					line(at, end);
					pen.bar(at, end, head * 0.8);
					if (picked && s.how === 'way') pen.knob(end);
					break;
				}
				case 'option':
					if (s.pick) return follow(s[s.pick], at, before, [...here, s.pick], otherwise);
					if (mine && !editor.atLine && s.region) {
						const [dx, dy] = s.frame === 'me' ? at : [0, 0];
						const { x0, x1, y0, y1 } = s.region;
						const area = { x0: x0 + dx, x1: x1 + dx, y0: y0 + dy, y1: y1 + dy };
						paintArea(pen, editor, area, s.open, picked, YELLOW);
					}
					follow(s.then, at, before, [...here, 'then'], otherwise);
					follow(s.else, at, before, [...here, 'else'], true);
					return;
				case 'zone':
					if (s.box) paintArea(pen, editor, s.box, s.open, picked, mine ? YELLOW : '#fff');
					break;
				case 'man': {
					const target = targetOf(s, offense);
					if (!target) break;
					const spot = s.by === 'point' ? s.pt! : offense.players[target].align;
					pen.path([at, spot], thin, DOTTED);
					if (s.by === 'point') pen.cross(spot, picked);
					else if (mine) pen.ring(spot);
					break;
				}
				case 'rush': {
					const side = { left: -1, right: 1, '': 0 }[s.dir];
					const end: Spot = [at[0] + side * 1.6, at[1] - 3.6];
					pen.curve(at, [at[0] + side * 2.6, at[1] - 1.4], end, wide);
					pen.head([at[0] + side * 2.2, at[1] - 1.6], end, head);
					break;
				}
				case 'pass':
					if (!mine) break;
					s.reads.forEach((r, n) => {
						const to = play.players[r.to].align;
						pen.badge(to, String(n + 1));
						pen.style(YELLOW, editor.path && !picked ? 0.6 : 1);
						if (r.cond === 'always') pen.path([at, to], 9);
						if (r.cond === 'clear' && r.region)
							paintArea(pen, editor, r.region, r.open, picked && editor.read === n, '#fff');
					});
					break;
				case 'handoff':
					if (s.to) toMan(s.to);
			}
		}
	};
	const at = pen.spot(spotOf(play.players[id], offense));
	follow(play.players[id].steps, at, null, [], false);
}

function paintArea(
	pen: Pen,
	editor: Editor,
	...[area, open, picked, color]: Parameters<Pen['area']>
): void {
	pen.area(area, open, picked, color);
	if (picked) editor.cornersOf(area, open).forEach((c) => pen.knob(c));
}

/** Changes whenever the drawing would. */
export const inkKeyOf = (editor: Editor) =>
	[
		editor.side,
		editor.man && numberOf(editor.man),
		editor.path?.join('.'),
		editor.read,
		JSON.stringify(editor.play),
		editor.side === 'D' && JSON.stringify(editor.offense.players)
	].join();
