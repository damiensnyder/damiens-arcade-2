// Changing what the men of one play do: on the field with the pointer, and in the list of steps beside it. Practice uses it
// to draw plays, and a game for the changes at the line. A play is never changed in place. Whoever owns it gets the new one.

import { FIELD_LENGTH, type FieldPoint } from '../field/scene.js';
import type { TeamSize } from '../parts.js';
import {
	CHANGE_COST,
	aimAt,
	changesBetween,
	half,
	legalSpot,
	listAt,
	nearest,
	numberOf,
	shiftArea,
	shiftSteps,
	stepAt,
	tidy,
	whereAt,
	type Path
} from '../plays/edit.js';
import {
	brainsFor,
	edgeX,
	fromLeft,
	goDirection,
	idsOf,
	makeStep,
	maxX,
	placesOf,
	round1,
	sizeOf,
	spotOf,
	standingOf,
	takerOf,
	type Area,
	type Open,
	type PlacedMan,
	type PlayModel,
	type Side,
	type Spot,
	type Step,
	type StepKind
} from '../plays/model.js';
import type { PlayerId } from '../sim/play.js';

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const distance = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** To the closest five degrees. */
const angle = (dy: number, dx: number) => Math.round((Math.atan2(dy, dx) * 180) / Math.PI / 5) * 5;
/** How far past its last point a route that goes on is drawn. */
export const GO_LENGTH = 3.2;
export const samePath = (a: Path | null, b: Path | null) => !!a && !!b && a.join() === b.join();

export interface EditorHost {
	readonly side: Side;
	readonly play: PlayModel;
	/** The other team's. */
	readonly other: PlayModel;
	readonly brains: readonly number[];
	readonly yardsToGo: number;
	/** Which team's men are being told what to do. */
	readonly team: 0 | 1;
	/** Changes at the line only: what was called. */
	readonly called?: PlayModel;
	/** Before the first change of several that belong together. */
	remember?: () => void;
	forget?: () => void;
	/** `moved` is a man who lines up somewhere else now. */
	save: (play: PlayModel, moved?: { id: PlayerId; to: Spot }) => void;
	/** The other team's man was picked. */
	switchTo?: (id: PlayerId) => void;
}

type Drag =
	| { kind: 'point'; index: number; still: boolean }
	| { kind: 'spot' }
	| { kind: 'go'; from: Spot }
	| { kind: 'block'; from: Spot }
	| { kind: 'area'; corner: Spot; start: Spot | null; tap?: () => void }
	| { kind: 'man'; grip: Spot; from: Spot; moved: boolean };

/** Something with an area that can be drawn. */
interface Boxed {
	area: Area | null;
	open: Open;
	set: (area: Area, open: Open) => void;
}

export class Editor {
	man = $state<PlayerId | null>(null);
	path = $state.raw<Path | null>(null);
	/** Which read of a pass has its area on the field. */
	read = $state<number | null>(null);
	private drag: Drag | null = null;
	private tapped: { index: number; path: string; at: number } | null = null;
	/** The step was picked along with him. If it's a zone it can be drawn, and a press on a man is still about that man. */
	private along = false;

	constructor(readonly host: EditorHost) {}

	// ---------- what is there

	get side(): Side {
		return this.host.side;
	}
	get play(): PlayModel {
		return this.host.play;
	}
	get offense(): PlayModel {
		return this.side === 'O' ? this.play : this.host.other;
	}
	get defense(): PlayModel {
		return this.side === 'D' ? this.play : this.host.other;
	}
	get size(): TeamSize {
		return sizeOf(this.play);
	}
	get me(): PlacedMan | null {
		return this.man ? this.play.players[this.man] : null;
	}
	get step(): Step | null {
		return this.me && this.path ? stepAt(this.me.steps, this.path) : null;
	}
	get atLine(): boolean {
		return !!this.host.called;
	}
	/** Where the man is when he gets to a step. */
	where(path: Path): { at: Spot; before: Spot | null } {
		return whereAt(this.me!, path, this.placeOf(this.man!));
	}
	placeOf(id: PlayerId): Spot {
		if (this.side === 'O') return spotOf(this.play.players[id], this.offense);
		return standingOf(this.play, this.offense, this.held)[numberOf(id) - 1];
	}
	brainsOf(id: PlayerId): { used: number; has: number } {
		return {
			used: brainsFor(this.play.players[id].steps),
			has: this.host.brains[numberOf(id) - 1]
		};
	}
	/** Whose script asks for more than he has. */
	get overloaded(): PlayerId | null {
		return (
			idsOf(this.play).find((id) => {
				const { used, has } = this.brainsOf(id);
				return used > has;
			}) ?? null
		);
	}

	// ---------- changes at the line

	changesFor(id: PlayerId): number {
		const { steps } = (this.host.called ?? this.play).players[id];
		if (!steps.length) return 0;
		const spare = this.host.brains[numberOf(id) - 1] - brainsFor(steps);
		return Math.max(0, Math.floor(spare / CHANGE_COST));
	}
	changesLeft(id: PlayerId): number {
		const { called } = this.host;
		const used = called ? changesBetween(called.players[id].steps, this.play.players[id].steps) : 0;
		return this.changesFor(id) - used;
	}
	get canChange(): boolean {
		return idsOf(this.play).some((id) => this.changesFor(id) > 0);
	}

	// ---------- picking

	pick(id: PlayerId | null): void {
		this.man = id;
		this.path = id && !this.atLine ? this.firstPath() : null;
		this.read = null;
		this.along = true;
	}

	/** Picking a man picks his first route, block or zone with him, so it can be drawn right away. */
	private firstPath(): Path | null {
		const find = (steps: readonly Step[], path: Path): Path | null => {
			for (const [i, s] of steps.entries()) {
				const here: Path = [...path, i];
				if (['route', 'move', 'block', 'zone'].includes(s.k)) return here;
				if (s.k !== 'option') continue;
				const inside = find(s.then, [...here, 'then']) ?? find(s.else, [...here, 'else']);
				if (inside) return inside;
			}
			return null;
		};
		return this.me && find(this.me.steps, []);
	}

	pickStep(path: Path): void {
		this.path = samePath(this.path, path) ? null : path;
		this.read = null;
		this.along = false;
	}

	pickArea(path: Path, read: number | null = null): void {
		this.path = path;
		this.read = read;
		this.along = false;
	}

	// ---------- changing

	private change(change: (play: PlayModel) => void, first = true): void {
		if (first) this.host.remember?.();
		const play = structuredClone(this.play);
		change(play);
		const { man } = this;
		if (man) tidy(play.players[man].steps);
		// at the line, a change past the last one he can take doesn't happen
		if (this.atLine && man) {
			const { steps } = this.host.called!.players[man];
			if (changesBetween(steps, play.players[man].steps) > this.changesFor(man)) return;
		}
		this.host.save(play);
		if (!this.step) this.path = null;
	}

	/** Changes the script of the man who is picked. */
	changeScript(change: (steps: Step[]) => void): void {
		const { man } = this;
		if (man) this.change((play) => change(play.players[man].steps));
	}

	changeStep<K extends StepKind>(
		path: Path,
		kind: K,
		change: (step: Extract<Step, { k: K }>) => void,
		first = true
	): void {
		const { man } = this;
		if (!man) return;
		this.path = path;
		this.change((play) => {
			const step = stepAt(play.players[man].steps, path);
			if (step?.k === kind) change(step as Extract<Step, { k: K }>);
		}, first);
	}

	/** Puts a new step at the end of a list. */
	add(kind: StepKind, list: Path): void {
		const { man, offense } = this;
		if (!man) return;
		const steps = listAt(this.me!.steps, list)!;
		const path: Path = [...list, steps.length];
		const { at } = this.where(path);
		const s = makeStep(kind as 'route') as Step;
		const mates = idsOf(this.play).filter((id) => id !== man);
		const by = (id: PlayerId) => distance(this.play.players[id].align, this.me!.align);
		if (s.k === 'handoff')
			s.to =
				mates
					.filter((id) => this.play.players[id].align[1] < -2)
					.sort((a, b) => by(a) - by(b))[0] ?? mates[0];
		if (s.k === 'man') {
			const [x, y] = placesOf(this.play, offense)[numberOf(man) - 1].at;
			const off = ([, at]: [PlayerId, Spot]) => Math.abs(at[0] - x);
			const men = fromLeft(offense);
			const closest = Math.min(...men.map(off));
			// of men behind each other, the one in front
			const level = men.filter((m) => off(m) < closest + 0.05);
			Object.assign(s, aimAt(nearest(level, [x, y]), offense));
		}
		if (s.k === 'zone')
			s.box = { x0: at[0] - 4, x1: at[0] + 4, y0: Math.max(0, at[1] - 3), y1: at[1] + 4 };
		if (s.k === 'option') s.region = { x0: at[0] - 3, x1: at[0] + 3, y0: at[1], y1: at[1] + 5 };
		this.changeScript((own) => listAt(own, list)!.push(s));
		this.pickArea(path);
	}

	remove(path: Path): void {
		this.changeScript((steps) => {
			const list = listAt(steps, path.slice(0, -1))!;
			list.splice(path.at(-1) as number, 1);
			const last = list.at(-1);
			if (last?.k === 'route' && last.end === 'next') last.end = 'go';
		});
		this.path = null;
	}

	moveUp(path: Path): void {
		this.changeScript((steps) => {
			const list = listAt(steps, path.slice(0, -1))!;
			const i = path.at(-1) as number;
			[list[i - 1], list[i]] = [list[i], list[i - 1]];
		});
		this.path = null;
	}

	removePoint(path: Path): void {
		const step = stepAt(this.me!.steps, path);
		if ((step?.k !== 'route' && step?.k !== 'move') || !step.pts.length) return;
		this.changeStep(path, step.k, (s) => void s.pts.pop());
	}

	/** Uses what a man does in another play. */
	useScript(steps: Step[], from: Spot): void {
		const { man, size } = this;
		if (!man) return;
		const to = this.me!.align;
		const copy = structuredClone(steps);
		if (this.side === 'O') shiftSteps(copy, to[0] - from[0], to[1] - from[1], size);
		this.change((play) => (play.players[man].steps = copy));
		this.path = null;
	}

	lineUpOver(over: string): void {
		const { man, offense } = this;
		if (!man) return;
		const at = placesOf(this.play, offense)[numberOf(man) - 1].at;
		this.change((play) => {
			const me = play.players[man];
			if (over) {
				me.over = over;
				me.ox = round1(at[0] - fromLeft(offense)[+over.slice(1) - 1][1][0]);
			} else {
				delete me.over;
				delete me.ox;
				me.align = at;
			}
		});
	}

	// ---------- areas

	/** The area on the field that belongs to the step or read that's picked. */
	get boxed(): Boxed | null {
		const { step, path } = this;
		if (!step || !path) return null;
		if (step.k === 'zone')
			return {
				area: step.box,
				open: step.open,
				set: (area, open) => this.reshape('zone', (s) => Object.assign(s, { box: area, open }))
			};
		if (step.k === 'option') {
			const { at } = this.where(path);
			const own = step.frame === 'me';
			return {
				area: step.region && own ? shiftArea(step.region, ...at) : step.region,
				open: step.open,
				set: (area, open) =>
					this.reshape('option', (s) => {
						s.region = own ? shiftArea(area, -at[0], -at[1]) : area;
						s.open = open;
					})
			};
		}
		const { read } = this;
		const r = step.k === 'pass' && read !== null ? step.reads[read] : null;
		if (r?.cond !== 'clear') return null;
		return {
			area: r.region,
			open: r.open,
			set: (area, open) =>
				this.reshape('pass', (s) => Object.assign(s.reads[read!], { region: area, open }))
		};
	}

	private reshape<K extends StepKind>(
		kind: K,
		change: (step: Extract<Step, { k: K }>) => void
	): void {
		this.changeStep(this.path!, kind, change, false);
	}

	/** Where an area's corners are, for taking hold of them. */
	cornersOf(a: Area, open: Open): Spot[] {
		const { size } = this;
		const edge = size === 9 ? 17.2 : edgeX(size) - 0.8;
		const x0 = open.l ? -edge : a.x0;
		const x1 = open.r ? edge : a.x1;
		const y0 = open.d ? -11 : a.y0;
		const y1 = open.u ? this.farthest : a.y1;
		return [
			[x0, y0],
			[x1, y0],
			[x1, y1],
			[x0, y1]
		];
	}

	/** The end of the end zone, or as far as fits in the picture. */
	private get farthest(): number {
		return Math.min(26, 7.5 + this.host.yardsToGo);
	}

	// ---------- with the pointer. Places are in yards from the ball

	private within = ([x, y]: Spot): Spot => {
		const max = maxX(this.size);
		return [
			clamp(half(x), -max, max),
			clamp(half(y), -14, Math.min(this.host.yardsToGo + 7, FIELD_LENGTH))
		];
	};

	private from({ x, y, man }: FieldPoint) {
		const at: Spot = [x, y + this.host.yardsToGo];
		const id = man && (`p${man.index + 1}` as PlayerId);
		return { at, id, mine: !!man && man.team === this.host.team };
	}

	/** Hands back whether something is being dragged now. */
	press = (point: FieldPoint): boolean => {
		if (this.atLine) return this.pointAtLine(point);
		const { at, id, mine } = this.from(point);
		const { step, path } = this;
		const grab = (drag: Drag) => {
			this.drag = drag;
			return true;
		};
		const remember = () => this.host.remember?.();
		const along = this.along && step?.k === 'zone';

		if (step && path && !(along && mine)) {
			if (step.k === 'route' || step.k === 'move') {
				const index = step.pts.findIndex((p) => distance(p, at) < 1);
				if (index >= 0) {
					// a double click takes a point away
					const now = performance.now();
					const again = this.tapped;
					if (again?.index === index && again.path === path.join() && now - again.at < 400) {
						this.tapped = null;
						this.changeStep(path, step.k, (s) => void s.pts.splice(index, 1));
						return false;
					}
					this.tapped = { index, path: path.join(), at: now };
					remember();
					return grab({ kind: 'point', index, still: true });
				}
				const go = this.goEnd(step, path);
				if (go && distance(go.to, at) < 1.2) {
					remember();
					return grab({ kind: 'go', from: go.from });
				}
			}
			const { boxed } = this;
			if (boxed?.area) {
				const corners = this.cornersOf(boxed.area, boxed.open);
				const i = corners.findIndex((c) => distance(c, at) < 1.3);
				if (i >= 0) {
					remember();
					return grab({ kind: 'area', corner: corners[(i + 2) % 4], start: null });
				}
			}
			if (step.k === 'man' && id && !mine && step.by !== 'point') {
				this.changeStep(path, 'man', (s) => Object.assign(s, aimAt(id, this.offense)));
				return false;
			}
			const pointed =
				(step.k === 'man' && step.by === 'point') || (step.k === 'block' && step.how === 'spot');
			if (pointed && !mine) {
				const other = id && spotOf(this.host.other.players[id], this.offense);
				remember();
				this.moveSpot(other ? (other.map(half) as Spot) : this.within(at));
				return grab({ kind: 'spot' });
			}
			// a drag draws an area wherever it starts, and a plain click on a man still picks him
			if (boxed) {
				const next = mine ? id : null;
				const tap = next || along ? () => this.pick(next) : undefined;
				return grab({ kind: 'area', corner: at.map(half) as Spot, start: at, tap });
			}
		}

		if (id && mine) {
			if (id !== this.man) this.pick(id);
			const from = this.placeOf(id);
			return grab({
				kind: 'man',
				grip: [from[0] - at[0], from[1] - at[1]],
				from,
				moved: false
			});
		}
		if (!this.man) return false;
		if (step && path) {
			if (step.k === 'route' || step.k === 'move') {
				remember();
				this.changeStep(
					path,
					step.k,
					(s) => {
						s.pts.push(this.within(at));
						if (s.k === 'route') s.dir = 'auto';
					},
					false
				);
				return grab({ kind: 'point', index: step.pts.length, still: false });
			}
			if (step.k === 'block' && step.how === 'way') {
				remember();
				this.drag = { kind: 'block', from: this.where(path).at };
				this.move(point);
				return true;
			}
			this.path = null;
			this.read = null;
			return false;
		}
		// nothing picked: carry on with the last route, or start one
		const { steps } = this.me!;
		const last = steps.at(-1);
		if (last?.k === 'route' || last?.k === 'move') this.path = [steps.length - 1];
		else if (!steps.length) this.add(this.side === 'O' ? 'route' : 'move', []);
		else {
			this.man = null;
			return false;
		}
		return this.press(point);
	};

	/** At the line he can only be pointed at somebody else. */
	private pointAtLine(point: FieldPoint): boolean {
		const { id, mine } = this.from(point);
		if (!id) return false;
		if (mine) {
			if (this.changesFor(id)) this.pick(id);
			return false;
		}
		if (!this.path && this.me) {
			const all = pathsTo(this.me.steps, ['block', 'man', 'pass']);
			if (all.length === 1) this.path = all[0];
		}
		const { step, path } = this;
		if (step?.k === 'block')
			this.changeStep(path!, 'block', (s) => {
				s.how = 'spot';
				s.pt = spotOf(this.defense.players[id], this.offense);
			});
		else if (step?.k === 'man')
			this.changeStep(path!, 'man', (s) => Object.assign(s, aimAt(id, this.offense)));
		return false;
	}

	private moveSpot(to: Spot): void {
		const kind = this.step!.k as 'man' | 'block';
		this.changeStep(this.path!, kind, (s) => void (s.pt = to), false);
	}

	move = (point: FieldPoint): void => {
		const { drag, path, step } = this;
		if (!drag) return;
		const { at } = this.from(point);
		if (drag.kind === 'man') return this.dragMan(drag, at);
		if (!path || !step) return;
		switch (drag.kind) {
			case 'point': {
				if (step.k !== 'route' && step.k !== 'move') return;
				const to = this.within(at);
				if (drag.still && distance(to, step.pts[drag.index]) < 0.9) return;
				drag.still = false;
				this.changeStep(path, step.k, (s) => void (s.pts[drag.index] = to), false);
				break;
			}
			case 'spot':
				this.moveSpot(this.within(at));
				break;
			case 'go': {
				const way = angle(at[0] - drag.from[0], at[1] - drag.from[1]);
				this.changeStep(path, 'route', (s) => void (s.dir = way), false);
				break;
			}
			case 'block': {
				const way = angle(at[1] - drag.from[1], at[0] - drag.from[0]);
				this.changeStep(path, 'block', (s) => void (s.dir = way), false);
				break;
			}
			case 'area': {
				if (drag.start) {
					if (distance(at, drag.start) < 0.8) return;
					drag.start = null;
					this.host.remember?.();
				}
				const [x, y] = at.map(half);
				const [a, b] = drag.corner;
				const area = {
					x0: Math.min(a, x),
					x1: Math.max(a, x),
					y0: Math.min(b, y),
					y1: Math.max(b, y)
				};
				const max = maxX(this.size) - 0.5;
				this.boxed?.set(area, {
					l: area.x0 <= -max,
					r: area.x1 >= max,
					u: area.y1 >= this.farthest - 1,
					d: area.y0 <= -10.5
				});
			}
		}
	};

	private dragMan(drag: Extract<Drag, { kind: 'man' }>, at: Spot): void {
		const id = this.man!;
		const to = legalSpot(this.side, [at[0] + drag.grip[0], at[1] + drag.grip[1]], this.size);
		if (!drag.moved) {
			if (distance(to, drag.from) < 0.5) return;
			drag.moved = true;
			this.host.remember?.();
		}
		const now = spotOf(this.play.players[id], this.offense);
		if (to[0] === now[0] && to[1] === now[1]) return;
		const play = structuredClone(this.play);
		moveMan(play, id, to, this.side, now);
		this.host.save(play, { id, to });
	}

	/** Who is being dragged. */
	get held(): PlayerId | null {
		return this.drag?.kind === 'man' && this.drag.moved ? this.man : null;
	}

	release = (): void => {
		const { drag, held } = this;
		this.drag = null;
		if (held && this.side === 'D') this.settle(held);
		if (drag?.kind === 'area' && drag.start) drag.tap?.();
		if (drag?.kind === 'point' && drag.still) this.host.forget?.();
	};

	/** A defender who was put on the wrong side of another one lines up over the man who's closest from now on. */
	private settle(id: PlayerId): void {
		const { offense } = this;
		const at = spotOf(this.play.players[id], offense);
		const off = (play: PlayModel) =>
			Math.abs(placesOf(play, offense)[numberOf(id) - 1].at[0] - at[0]);
		if (!this.play.players[id].over || off(this.play) < 0.01) return;
		const men = fromLeft(offense).map(([, [x]], i) => ({
			over: `O${i + 1}`,
			ox: round1(at[0] - x)
		}));
		men.sort((a, b) => Math.abs(a.ox) - Math.abs(b.ox));
		for (const place of men) {
			const play = structuredClone(this.play);
			Object.assign(play.players[id], place);
			if (off(play) < 0.1) return this.host.save(play);
		}
	}

	/** Where the end of a route is drawn that goes on, and its last point. */
	goEnd(step: Step, path: Path): { from: Spot; to: Spot } | null {
		if (step.k !== 'route' || step.end !== 'go') return null;
		const { at, before } = this.where(path);
		const from = step.pts.at(-1) ?? at;
		const came = step.pts.length > 1 ? step.pts.at(-2)! : step.pts.length ? at : before;
		const way = (goDirection(step, came, from) * Math.PI) / 180;
		return {
			from,
			to: [from[0] + Math.sin(way) * GO_LENGTH, from[1] + Math.cos(way) * GO_LENGTH]
		};
	}
}

/** Lines a man up somewhere else, and moves what he does along with him. `from` is where he was. */
export function moveMan(
	play: PlayModel,
	id: PlayerId,
	to: Spot,
	side: Side,
	from = play.players[id].align
): void {
	const me = play.players[id];
	const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
	if (me.over) me.ox = round1((me.ox ?? 0) + dx);
	me.align = [...to];
	if (side === 'D') return;
	shiftSteps(me.steps, dx, dy, sizeOf(play));
	play.ball = takerOf(play) ?? play.ball;
}

function pathsTo(steps: readonly Step[], kinds: StepKind[], path: Path = []): Path[] {
	return steps.flatMap((s, i) => {
		const here: Path = [...path, i];
		return [
			...(kinds.includes(s.k) ? [here] : []),
			...(s.k === 'option'
				? [
						...pathsTo(s.then, kinds, [...here, 'then']),
						...pathsTo(s.else, kinds, [...here, 'else'])
					]
				: [])
		];
	});
}
