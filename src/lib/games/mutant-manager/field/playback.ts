// A finished snap, shown again as it happened.

import type { SnapResult } from '../sim/result.js';
import { END_ZONE, clamp, halfWidth, lerp, type BallOnField, type FieldMan } from './scene.js';

/** The simulator keeps a frame every tenth of a second. Every other one is enough for a smooth curve. */
const FRAME = 0.1;
const KNOT = 2;
/** Everybody slides from where he was to where the play has him for this long. */
const BLEND = 0.5;
/** How long a scorer runs on. */
const RUN_OUT = 0.7;
/** A block that has come this far apart is over. */
const APART = 1.9;

export class Playback {
	readonly duration: number;
	/** Seconds since the snap, and since the whistle. */
	time = 0;
	after = 0;
	/** Who scored, once he has. */
	scorer: FieldMan | null = null;
	ball: BallOnField | null = null;
	target: { x: number; y: number } | null = null;

	/** The men in the order the simulator has them. */
	private men: FieldMan[];
	private from: [number, number][];
	private half: number;

	constructor(
		readonly result: SnapResult,
		all: readonly FieldMan[],
		offense: 0 | 1,
		private line: number,
		cut = false
	) {
		const size = (all.length / 2) as 7 | 9 | 11;
		this.half = halfWidth(size);
		this.duration = (result.frames.length - 1) * FRAME;
		this.men = result.men.map(({ side, id }) => {
			const team = side === 'O' ? offense : offense ? 0 : 1;
			return all[team * size + +id.slice(1) - 1];
		});
		this.from = this.men.map((m, i) => {
			const [x, y] = this.placeOf(i, 0);
			return cut ? [0, 0] : [m.x - x, m.y - y];
		});
		if (cut) this.show(0);
	}

	get over(): boolean {
		return this.time >= this.duration;
	}

	private number(frame: number, i: number): number {
		const { frames } = this.result;
		return frames[Math.min(frames.length - 1, frame)][i]!;
	}

	private placeOf(man: number, time: number): [number, number] {
		const knots = Math.ceil((this.result.frames.length - 1) / KNOT);
		const at = clamp(time / (FRAME * KNOT), 0, knots);
		const i = Math.min(Math.max(0, knots - 1), Math.floor(at));
		const k = at - i;
		const through = (offset: number) => {
			const value = (knot: number) => this.number(clamp(knot, 0, knots) * KNOT, 2 * man + offset);
			const [a, b, c, d] = [value(i - 1), value(i), value(i + 1), value(i + 2)];
			return (
				0.5 *
				(2 * b +
					(c - a) * k +
					(2 * a - 5 * b + 4 * c - d) * k * k +
					(3 * b - a - 3 * c + d) * k * k * k)
			);
		};
		return [through(0) - this.half, through(1) - this.result.los + this.line];
	}

	/** Moves everybody on by this many seconds. */
	tick(seconds: number): void {
		const whistle = this.over;
		this.time = Math.min(this.duration, this.time + seconds);
		if (whistle) this.after += seconds;
		else this.after = 0;
		this.show(seconds);
	}

	jump(time: number): void {
		this.time = clamp(time, 0, this.duration);
		this.after = 0;
		this.show(0);
	}

	private show(seconds: number): void {
		const { result, men, time } = this;
		const slide = Math.max(0, 1 - time / BLEND);
		if (!this.over || !this.after)
			men.forEach((m, i) => {
				const [x, y] = this.placeOf(i, time);
				m.x = clamp(x + this.from[i][0] * slide, 0.5 - this.half, this.half - 0.5);
				m.y = Math.min(y + this.from[i][1] * slide, END_ZONE - 0.4);
			});

		for (const m of men) {
			m.engaged = false;
			m.celebrating = false;
		}
		const lying = new Map<FieldMan, number>();
		this.target = null;
		for (const e of result.events) {
			if (e.t > time + 1e-6) break;
			switch (e.type) {
				case 'engage':
					hold(men[e.blocker], men[e.defender]);
					hold(men[e.defender], men[e.blocker]);
					break;
				case 'fight':
					for (const by of e.by) hold(men[by], men[e.carrier]);
					break;
				case 'shed':
				case 'slip':
					men[e.defender].engaged = false;
					for (const m of men) if (m.partner === men[e.defender]) m.engaged = false;
					break;
				case 'climb':
					men[e.blocker].engaged = false;
					break;
				case 'throw':
				case 'pitch':
					this.target = { x: e.x - this.half, y: e.y - result.los + this.line };
					break;
				case 'catch':
				case 'caught pitch':
				case 'incomplete':
				case 'interception':
				case 'contested':
				case 'bobble':
				case 'fumble':
					this.target = null;
					break;
				case 'tackle':
				case 'sack':
					if (time < this.duration - 0.15) break;
					lying.set(men[e.carrier], 1);
					for (const by of e.by) lying.set(men[by], 0.8);
			}
		}
		for (const m of men) {
			if (m.engaged && m.partner && Math.hypot(m.partner.x - m.x, m.partner.y - m.y) > APART)
				m.engaged = false;
			m.down += ((lying.get(m) ?? 0) - m.down) * Math.min(1, seconds * 7);
		}
		this.scorer = null;
		if (this.over && result.outcome === 'td') this.celebrate(seconds);
		this.ball = this.ballAt(time);
	}

	private celebrate(seconds: number): void {
		const last = this.result.holders.findLast((h) => h !== null);
		if (last == null) return;
		const m = (this.scorer = this.men[last]);
		m.celebrating = true;
		if (this.after < RUN_OUT) {
			const slower = seconds * (1 - this.after / RUN_OUT);
			m.x += m.vx * slower;
			m.y += m.vy * slower;
		}
		m.x = clamp(m.x, 1.2 - this.half, this.half - 1.2);
		m.y = Math.min(m.y, END_ZONE - 1.2);
	}

	private ballAt(time: number): BallOnField | null {
		const { result, men, scorer } = this;
		const holding = (m: FieldMan) => ({ x: m.x, y: m.y, height: 0, holder: m, waiting: false });
		if (scorer) return holding(scorer);
		const holder = result.holders[Math.min(result.holders.length - 1, Math.round(time / FRAME))];
		if (holder !== null) return holding(men[holder]);
		const at = clamp(time / FRAME, 0, result.frames.length - 1);
		const i = Math.floor(at);
		const J = 2 * men.length;
		const a = result.frames[i];
		const b = result.frames[Math.min(i + 1, result.frames.length - 1)];
		if (a[J] === null) return null;
		const value = (j: number) => lerp(a[j] ?? 0, b[j] ?? a[j] ?? 0, at - i);
		return {
			x: value(J) - this.half,
			y: value(J + 1) - result.los + this.line,
			height: value(J + 2),
			holder: null,
			waiting: false
		};
	}
}

function hold(m: FieldMan, partner: FieldMan): void {
	m.engaged = true;
	m.partner = partner;
}
