// The scene that games, replays and practice share. They say who lines up where and which snap to show, and it does the rest.

import type { TeamSize } from '../parts.js';
import { idsOf, placesOf, spotOf, standingOf, type PlayModel, type Side } from '../plays/model.js';
import type { SnapResult } from '../sim/result.js';
import { DEEPEST, spaceOut, type Over } from '../sim/spots.js';
import type { Pen } from './ink.js';
import { Playback } from './playback.js';
import {
	FIELD_LENGTH,
	animate,
	halfWidth,
	makeMen,
	walk,
	type BallOnField,
	type FieldMan,
	type Scene
} from './scene.js';

/** Whose ball it is and where, for coming back to it. */
export interface Moment {
	line: number;
	offense: 0 | 1;
	turns: number;
}

export class Stadium implements Scene {
	readonly men: FieldMan[];
	time = 0;
	line = -20;
	turns = 0;
	cut = false;
	set = false;
	/** Which team has the ball. */
	offense: 0 | 1 = 0;
	playback: Playback | null = null;
	/** How far the last man still has to walk. */
	farthest = 0;
	/** The offense stands around until it knows what to run. */
	huddled = false;
	/** Everybody is where he belongs right away, as when a play is being drawn. */
	quick = false;
	/** Who follows the pointer. */
	held: FieldMan | null = null;
	inkKey = '';
	onink: (pen: Pen) => void = () => {};
	/** Called with every picture, before anyone moves. Hands back how much faster than life everything goes. */
	ontick: (seconds: number) => number = () => 1;

	constructor(readonly size: TeamSize) {
		this.men = makeMen(size);
	}

	get live(): boolean {
		return !!this.playback;
	}

	get target() {
		return this.playback?.target ?? null;
	}

	get ball(): BallOnField | null {
		if (this.playback) return this.playback.ball;
		return { x: 0, y: this.line, height: 0, holder: null, waiting: true };
	}

	paint(pen: Pen): void {
		this.onink(pen);
	}

	team(team: 0 | 1): FieldMan[] {
		return this.men.slice(team * this.size, (team + 1) * this.size);
	}

	/** Sends everybody to where he lines up. Without its play a team waits. */
	arrange(offense: PlayModel | null, defense: PlayModel | null): void {
		const { size, line } = this;
		const attackers = this.team(this.offense);
		const defenders = this.team(this.offense ? 0 : 1);
		this.huddled = !offense;
		const ids = offense ? idsOf(offense) : [];
		attackers.forEach((m, i) => {
			if (offense) {
				const [x, y] = spotOf(offense.players[ids[i]], null);
				m.toX = x;
				m.toY = line + y;
				return;
			}
			const angle = (i / size) * 2 * Math.PI + 0.4;
			m.toX = Math.cos(angle) * 3.3;
			m.toY = this.huddleY + Math.sin(angle) * 2.7;
		});
		const held = this.held ? defenders.indexOf(this.held) : -1;
		const dragged = held < 0 ? null : ids[held];
		const places = offense && defense && placesOf(defense, offense, dragged);
		const front = Math.ceil(size / 2);
		defenders.forEach((m, i) => {
			if (places) {
				const [x, y] = places[i].at;
				m.toX = x;
				m.toY = Math.min(line + y, DEEPEST);
				return;
			}
			const behind = i >= front;
			const middle = ((behind ? size - front : front) - 1) / 2;
			m.toX = ((i % front) - middle) * 3.1;
			m.toY = Math.min(5.5, line + 4.5 + (behind ? 2.6 : 0));
		});
		if (!offense || !defense) return;
		// while a play is drawn the offense stands where it was put, unless someone had to be moved in from behind the end zone
		if (this.quick && !defenders.some((m) => m.toY === DEEPEST)) {
			standingOf(defense, offense, dragged).forEach(([x], i) => (defenders[i].toX = x));
			return;
		}
		// men who are too close stand apart, as the snap will have them
		const half = halfWidth(size);
		const space = (side: Side, men: FieldMan[], over: (Over | null)[] = []) => {
			const spots = men.map((m, i) => ({ side, x: m.toX + half, y: m.toY, over: over[i] }));
			spaceOut(spots, 2 * half, line);
			spots.forEach(({ x, y }, i) => {
				men[i].toX = x - half;
				men[i].toY = y;
			});
		};
		space(
			'O',
			[...attackers].sort((a, b) => a.toX - b.toX || a.toY - b.toY)
		);
		const moved = placesOf(defense, offense, dragged, (id) => attackers[ids.indexOf(id)].toX);
		defenders.forEach((m, i) => (m.toX = moved[i].at[0]));
		space(
			'D',
			defenders,
			moved.map((p) => p.over)
		);
	}

	/** Puts everybody where he's going at once. */
	jump(): void {
		for (const m of this.men) {
			m.x = m.toX;
			m.y = m.toY;
		}
	}

	private get huddleY(): number {
		return Math.max(-46, this.line - 6.5);
	}

	/** Everybody is where the snap starts at once, even if he was still on his way there. */
	show(result: SnapResult): Playback {
		this.playback = new Playback(result, this.men, this.offense, this.line);
		this.returning = false;
		for (const m of this.men) m.vx = m.vy = m.down = m.grip = 0;
		return this.playback;
	}

	get moment(): Moment {
		const { line, offense, turns } = this;
		return { line, offense, turns };
	}
	/** The camera is there at once. */
	cutTo(moment: Moment): void {
		this.stop();
		Object.assign(this, moment);
		this.cut = true;
	}

	/** Whether the snap on the field is over, with whatever came after it. */
	get over(): boolean {
		return !!this.playback?.over && !this.playback.result.then;
	}
	/** The other team has taken the ball and is running with it. */
	returning = false;

	/** The camera goes around, and then the other team's return is shown. */
	private showReturn(then: SnapResult): void {
		this.turnAround();
		this.line = -FIELD_LENGTH - this.line;
		// it knows where on the field it is, whatever the line of scrimmage was
		this.playback = new Playback(then, this.men, this.offense, then.los, true);
		this.returning = true;
	}

	stop(): void {
		this.playback = null;
		this.returning = false;
		for (const m of this.men) m.engaged = m.celebrating = false;
	}

	/** The other team gets the ball. Everybody stays where he is and the camera comes around. */
	turnAround(): void {
		this.offense = this.offense ? 0 : 1;
		this.turns++;
		this.cut = false;
		for (const m of this.men) {
			m.x = -m.x;
			m.y = -FIELD_LENGTH - m.y;
			m.vx = -m.vx;
			m.vy = -m.vy;
			m.facing += Math.PI;
		}
	}

	tick(seconds: number): void {
		this.time += seconds;
		const rate = this.ontick(seconds);
		const { playback } = this;
		const rest = (m: FieldMan) => {
			const attacks = m.team === this.offense;
			if (attacks && this.huddled && !playback && m.speed < 0.8)
				return Math.atan2(-m.x, this.huddleY - m.y);
			return attacks ? 0 : Math.PI;
		};
		const move = () => {
			if (playback) {
				playback.tick(seconds * rate);
				if (playback.turnsOver) this.showReturn(playback.result.then!);
				return;
			}
			this.farthest = this.quick ? this.glide(seconds) : walk(this.men, seconds * rate);
			for (const m of this.men) m.down = Math.max(0, m.down - seconds * 3);
		};
		animate(this.men, seconds, move, rest, !this.quick || !!playback);
	}

	private glide(seconds: number): number {
		const much = Math.min(1, seconds * 7);
		for (const m of this.men) {
			const k = m === this.held ? 1 : much;
			m.x += (m.toX - m.x) * k;
			m.y += (m.toY - m.y) * k;
		}
		return 0;
	}

	/** The width of the field from the middle. */
	get half(): number {
		return halfWidth(this.size);
	}
}
