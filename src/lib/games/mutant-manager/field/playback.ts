// A finished snap, shown again as it happened.

import type { SnapResult } from '../sim/result.js';
import { END_ZONE, clamp, halfWidth, lerp, type BallOnField, type FieldMan } from './scene.js';

/** The simulator keeps a frame every tenth of a second. Every other one is enough for a smooth curve. */
const FRAME = 0.1;
const KNOT = 2;
/** How long he lies there before the other team's return is shown, and how long that waits for the camera. */
const TURN_AFTER = 0.7;
const TURN_TAKES = 1.3;
/** How long a scorer runs on. */
const RUN_OUT = 0.7;
/** How long before he's down a runner starts to fall. */
const FALLS = 0.3;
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
	private half: number;
	/** Seconds until it starts. */
	private wait: number;

	constructor(
		readonly result: SnapResult,
		all: readonly FieldMan[],
		offense: 0 | 1,
		private line: number,
		isReturn = false
	) {
		this.wait = isReturn ? TURN_TAKES : 0;
		const size = (all.length / 2) as 7 | 9 | 11;
		this.half = halfWidth(size);
		this.duration = (result.frames.length - 1) * FRAME;
		this.men = result.men.map(({ side, id }) => {
			const team = side === 'O' ? offense : offense ? 0 : 1;
			return all[team * size + +id.slice(1) - 1];
		});
		this.show(0);
	}

	get over(): boolean {
		return this.time >= this.duration && !this.wait;
	}
	/** The other team has it, and now it's their turn. */
	get turnsOver(): boolean {
		return !!this.result.then && this.over && this.after >= TURN_AFTER;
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
		if (this.wait) {
			this.wait = Math.max(0, this.wait - seconds);
			return this.show(0);
		}
		const whistle = this.over;
		this.time = Math.min(this.duration, this.time + seconds);
		if (whistle) this.after += seconds;
		else this.after = 0;
		this.show(seconds);
	}

	jump(time: number): void {
		this.wait = 0;
		this.time = clamp(time, 0, this.duration);
		this.after = 0;
		this.show(0);
	}

	private show(seconds: number): void {
		const { result, men, time } = this;
		if (!this.over || !this.after)
			men.forEach((m, i) => {
				const [x, y] = this.placeOf(i, time);
				m.x = clamp(x, 0.5 - this.half, this.half - 0.5);
				m.y = Math.min(y, END_ZONE - 0.4);
			});

		for (const m of men) {
			m.engaged = false;
			m.celebrating = false;
		}
		const lying = new Map<FieldMan, number>();
		this.target = null;
		const fumbles = result.events.filter((e) => e.type === 'fumble');
		const end = result.events.at(-1);
		const tackled = end?.type === 'tackle' ? end : null;
		for (const e of result.events) {
			if (e.t > time + 1e-6) break;
			switch (e.type) {
				case 'engage':
					hold(men[e.blocker], men[e.defender]);
					hold(men[e.defender], men[e.blocker]);
					break;
				case 'chip':
					if (time > e.t + 0.25) break;
					hold(men[e.blocker], men[e.defender]);
					if (!men[e.defender].engaged) hold(men[e.defender], men[e.blocker]);
					break;
				case 'fight':
					for (const by of e.by) hold(men[by], men[e.carrier]);
					// he is on his way down before he's there
					if (tackled?.carrier === e.carrier && time > tackled.t - FALLS) lying.set(men[e.carrier], 1);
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
					this.target = null;
					break;
				case 'fumble':
					this.target = null;
					// the tackle that jarred it loose isn't the end
					lying.clear();
					for (const m of men) m.engaged = false;
					break;
				case 'recovery':
					if (e.falls) lying.set(men[e.by], 1);
					break;
				case 'down':
					if (time < e.until - 0.3) for (const who of e.who) lying.set(men[who], 0.9);
					break;
				case 'tackle':
				case 'sack':
					if (time < this.duration - 0.15 || fumbles.some((f) => f.t >= e.t)) break;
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
		if (this.over && result.taker !== undefined) return holding(men[result.taker]);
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
