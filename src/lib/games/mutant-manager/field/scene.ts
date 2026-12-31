// What is on the field at a moment, for whoever draws it. A game, a replay and practice each have their own scene, which
// moves the men in `tick`. None of this is reactive: it changes with every picture.
//
// x is yards from the middle, y is yards from the goal line (0) back to the other one (-40).

import { FIELD_WIDTH, type Levels, type TeamSize } from '../parts.js';
import type { Kit } from '../ui/colors.js';
import type { Pen } from './ink.js';

export const FIELD_LENGTH = 40;
export const END_ZONE = 8;
/** How large everybody is drawn. The simulator has its own idea of how much room a man takes. */
export const MAN_SCALE = 0.9;

export interface FieldMan {
	/** 0 for the team on the left of the scoreboard. */
	team: 0 | 1;
	/** From 0. */
	index: number;
	x: number;
	y: number;
	/** Where he's walking to. */
	toX: number;
	toY: number;
	vx: number;
	vy: number;
	speed: number;
	/** Radians clockwise from upfield. */
	facing: number;
	/** How far along he is in his stride. */
	stride: number;
	/** Hands on somebody, and on whom. `grip` follows from 0 to 1. */
	engaged: boolean;
	partner: FieldMan | null;
	grip: number;
	/** From standing at 0 to lying at 1. */
	down: number;
	celebrating: boolean;
}

export interface BallOnField {
	x: number;
	y: number;
	/** Yards up while it's in the air. */
	height: number;
	holder: FieldMan | null;
	/** Waiting on the ground for the snap. */
	waiting: boolean;
}

export interface Scene {
	readonly size: TeamSize;
	/** One team, then the other. */
	readonly men: FieldMan[];
	readonly line: number;
	readonly ball: BallOnField | null;
	/** Where a pass is headed. */
	readonly target: { x: number; y: number } | null;
	/** Whether the camera follows the ball. */
	readonly live: boolean;
	/** Whether the men wait for the snap, crouched. */
	readonly set: boolean;
	/** Seconds since it was made. */
	readonly time: number;
	/** The drawing on the grass. It is painted again whenever the key changes. */
	readonly inkKey: string;
	paint(pen: Pen): void;
	/** Counts the times the ball changed hands, after which the camera swings around. */
	readonly turns: number;
	/** The camera jumped to another moment, so it doesn't swing. */
	readonly cut: boolean;
	tick(seconds: number): void;
}

/** Where the pointer is on the field. */
export interface FieldPoint {
	x: number;
	y: number;
	man: FieldMan | null;
}

export interface TeamLook {
	kit: Kit;
	men: readonly Levels[];
}
export interface FieldLook {
	teams: readonly [TeamLook, TeamLook];
	/** Written in the end zones. */
	place: string;
	endZone: string;
}

export const halfWidth = (size: TeamSize) => FIELD_WIDTH[size] / 2;
export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function makeMen(size: TeamSize): FieldMan[] {
	return Array.from({ length: 2 * size }, (_, i) => ({
		team: i < size ? 0 : 1,
		index: i % size,
		x: 0,
		y: -20,
		toX: 0,
		toY: -20,
		vx: 0,
		vy: 0,
		speed: 0,
		facing: i < size ? 0 : Math.PI,
		stride: i * 1.3,
		engaged: false,
		partner: null,
		grip: 0,
		down: 0,
		celebrating: false
	}));
}

const turnBetween = (from: number, to: number) => {
	const d = (to - from) % (2 * Math.PI);
	return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
};

/** Walks everybody toward his place. Hands back how far the last one still has to go. */
export function walk(men: readonly FieldMan[], seconds: number): number {
	let farthest = 0;
	for (const m of men) {
		const dx = m.toX - m.x;
		const dy = m.toY - m.y;
		const left = Math.hypot(dx, dy);
		farthest = Math.max(farthest, left);
		if (m.down > 0.3 || left <= 0.01 || !seconds) continue;
		const step = Math.min(left, clamp(left * 3.2, 0.8, 9) * seconds);
		m.x += (dx / left) * step;
		m.y += (dy / left) * step;
	}
	return farthest;
}

/**
 * Speed, stride and facing after everybody has been moved by `move`. `rest` says which way a man looks who isn't going
 * anywhere.
 */
export function animate(
	men: readonly FieldMan[],
	seconds: number,
	move: () => void,
	rest: (m: FieldMan) => number,
	running: boolean
): void {
	const before = men.map((m) => [m.x, m.y]);
	move();
	const catchUp = (rate: number) => Math.min(1, seconds * rate);
	men.forEach((m, i) => {
		const vx = seconds ? (m.x - before[i][0]) / seconds : 0;
		const vy = seconds ? (m.y - before[i][1]) / seconds : 0;
		m.vx = lerp(m.vx, vx, catchUp(12));
		m.vy = lerp(m.vy, vy, catchUp(12));
		m.speed = Math.min(10, Math.hypot(m.vx, m.vy));
		m.stride += m.speed * seconds * 2.1;
		let want = rest(m);
		if (m.grip >= 0.5 && m.partner) want = Math.atan2(m.partner.x - m.x, m.partner.y - m.y);
		else if (m.speed > 0.9 && running) want = Math.atan2(m.vx, m.vy);
		m.facing += turnBetween(m.facing, want) * catchUp(10);
		m.grip += ((m.engaged ? 1 : 0) - m.grip) * catchUp(9);
	});
}
