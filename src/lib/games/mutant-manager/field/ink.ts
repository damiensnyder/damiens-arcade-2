// Drawing on the grass: the line of scrimmage, and routes and zones over it.

import type { TeamSize } from '../parts.js';
import type { Area, Open, Spot } from '../plays/model.js';
import type { Lines } from '../plays/routes.js';
import { DEEPEST } from '../sim/spots.js';
import { END_ZONE, MAN_SCALE, clamp, halfWidth } from './scene.js';

export const YELLOW = '#ffcf33';
const INK = '#26323b';
/** Of the canvas, a yard. */
const DOTS = 30;
/** From the back of one end zone to the back of the other. */
export const INK_LENGTH = 56;
export const inkWidth = (size: TeamSize) => (size === 11 ? 46 : 41);

/** Draws in yards from where the ball is snapped. */
export class Pen {
	private c: CanvasRenderingContext2D;
	private middle: number;
	readonly half: number;

	constructor(
		canvas: HTMLCanvasElement,
		size: TeamSize,
		private line: number
	) {
		const width = inkWidth(size) * DOTS;
		if (canvas.width !== width || canvas.height !== INK_LENGTH * DOTS) {
			canvas.width = width;
			canvas.height = INK_LENGTH * DOTS;
		}
		const c = (this.c = canvas.getContext('2d')!);
		this.middle = width / 2;
		this.half = halfWidth(size);
		c.clearRect(0, 0, canvas.width, canvas.height);
		c.lineCap = c.lineJoin = 'round';
		c.globalAlpha = 1;
		c.fillStyle = YELLOW;
		c.fillRect(this.middle - this.half * DOTS, this.y(0) - 5, 2 * this.half * DOTS, 10);
	}

	private x = (x: number) => this.middle + clamp(x, 0.3 - this.half, this.half - 0.3) * DOTS;
	private y = (y: number) => (END_ZONE - this.line - y) * DOTS;

	/** Where somebody lines up from here, which is never behind the end zone. */
	spot = ([x, y]: Spot): Spot => [x, Math.min(y, DEEPEST - this.line)];

	style(color: string, alpha = 1): this {
		this.c.strokeStyle = this.c.fillStyle = color;
		this.c.globalAlpha = alpha;
		return this;
	}

	path(points: readonly Spot[], width: number, dash: number[] = [], round = false): void {
		const { c } = this;
		const at = points.map(([x, y]): Spot => [this.x(x), this.y(y)]);
		c.lineWidth = width;
		c.setLineDash(dash);
		c.beginPath();
		at.forEach((p, i) => {
			if (!i) c.moveTo(...p);
			else if (!round || i === at.length - 1) c.lineTo(...p);
			else c.arcTo(...p, ...at[i + 1], cornerRadius(at[i - 1], p, at[i + 1]));
		});
		c.stroke();
		c.setLineDash([]);
	}

	curve(from: Spot, by: Spot, to: Spot, width: number): void {
		const { c } = this;
		c.lineWidth = width;
		c.beginPath();
		c.moveTo(this.x(from[0]), this.y(from[1]));
		c.quadraticCurveTo(this.x(by[0]), this.y(by[1]), this.x(to[0]), this.y(to[1]));
		c.stroke();
	}

	/** An arrowhead at the end of a line that came from `from`. */
	head(from: Spot, to: Spot, size: number): void {
		const { c } = this;
		const [x, y] = [this.x(to[0]), this.y(to[1])];
		const angle = Math.atan2(y - this.y(from[1]), x - this.x(from[0]));
		c.beginPath();
		c.moveTo(x - size * Math.cos(angle - 0.65), y - size * Math.sin(angle - 0.65));
		c.lineTo(x, y);
		c.lineTo(x - size * Math.cos(angle + 0.65), y - size * Math.sin(angle + 0.65));
		c.stroke();
	}

	/** A stroke across the end of a line. */
	bar(from: Spot, to: Spot, size: number): void {
		const { c } = this;
		const [x, y] = [this.x(to[0]), this.y(to[1])];
		const angle = Math.atan2(y - this.y(from[1]), x - this.x(from[0]));
		const [dx, dy] = [size * Math.sin(angle), size * Math.cos(angle)];
		c.beginPath();
		c.moveTo(x - dx, y + dy);
		c.lineTo(x + dx, y - dy);
		c.stroke();
	}

	circle([x, y]: Spot, radius: number, width: number, full = false): void {
		const { c } = this;
		c.lineWidth = width;
		c.beginPath();
		c.arc(this.x(x), this.y(y), radius, 0, 7);
		if (full) c.fill();
		else c.stroke();
	}

	/** Around a man. */
	ring = (at: Spot, width = 6) => this.circle(at, 34 * MAN_SCALE, width);

	/** Something to take hold of. */
	knob(at: Spot): void {
		this.c.save();
		this.style(INK);
		this.circle(at, 11, 0, true);
		this.style(YELLOW);
		this.circle(at, 11, 6);
		this.c.restore();
	}

	/** A cross on a spot. */
	cross([x, y]: Spot, picked: boolean): void {
		const { c } = this;
		const [a, b] = [this.x(x), this.y(y)];
		const r = 17;
		c.lineWidth = picked ? 9 : 6;
		c.beginPath();
		c.moveTo(a - r, b - r);
		c.lineTo(a + r, b + r);
		c.moveTo(a + r, b - r);
		c.lineTo(a - r, b + r);
		c.stroke();
		if (picked) this.circle([x, y], 34, 5);
	}

	/** A number beside a man. */
	badge([x, y]: Spot, text: string): void {
		const { c } = this;
		const at: Spot = [x + 1.25, y + 1.1];
		c.save();
		this.style(YELLOW);
		this.circle(at, 19, 0, true);
		c.fillStyle = INK;
		c.font = "900 27px 'Archivo Variable'";
		c.textAlign = 'center';
		c.textBaseline = 'middle';
		c.fillText(text, this.x(at[0]), this.y(at[1]) + 2);
		c.restore();
	}

	area(a: Area, open: Open, picked: boolean, color: string): void {
		const { c } = this;
		const X = (x: number) => this.middle + x * DOTS;
		const x0 = X(open.l ? -this.half : a.x0);
		const x1 = X(open.r ? this.half : a.x1);
		const y0 = this.y(open.u ? 60 : a.y1);
		const y1 = this.y(open.d ? -40 : a.y0);
		c.save();
		c.globalAlpha = picked ? 0.18 : 0.12;
		c.fillStyle = color;
		c.fillRect(x0, y0, x1 - x0, y1 - y0);
		c.globalAlpha = picked ? 1 : 0.55;
		c.strokeStyle = color;
		c.lineWidth = picked ? 6 : 3;
		c.setLineDash(picked ? [] : [14, 12]);
		c.beginPath();
		const side = (closed: boolean, ...[a, b, d, e]: number[]) => {
			if (!closed) return;
			c.moveTo(a, b);
			c.lineTo(d, e);
		};
		side(!open.u, x0, y0, x1, y0);
		side(!open.d, x0, y1, x1, y1);
		side(!open.l, x0, y0, x0, y1);
		side(!open.r, x1, y0, x1, y1);
		c.stroke();
		c.restore();
	}
}

/** Rounds a corner, but never by more than the lines beside it allow. */
function cornerRadius(before: Spot, at: Spot, after: Spot): number {
	const u = [before[0] - at[0], before[1] - at[1]];
	const v = [after[0] - at[0], after[1] - at[1]];
	const [a, b] = [Math.hypot(u[0], u[1]), Math.hypot(v[0], v[1])];
	const angle = Math.acos(clamp((u[0] * v[0] + u[1] * v[1]) / (a * b || 1), -1, 1));
	return Math.min(26, 0.45 * Math.min(a, b) * Math.tan(angle / 2));
}

/** A whole play, the star's lines over the others'. */
export function paintPlay(pen: Pen, { lines, star }: Lines): void {
	for (const onTop of [false, true])
		for (const { id, points, end, otherwise } of lines) {
			if ((id === star) !== onTop) continue;
			const [from, to] = points.slice(-2);
			pen.style(onTop ? YELLOW : '#ffffff', !onTop && end === 'block' ? 0.72 : 1);
			pen.path(
				[pen.spot(points[0]), ...points.slice(1)],
				onTop ? 12 : 8,
				otherwise ? [6, 20] : [],
				true
			);
			if (end === 'arrow') pen.head(from, to, onTop ? 25 : 20);
			else if (end === 'open') pen.circle(to, 11, 0, true);
			else if (end) pen.bar(from, to, 17);
		}
}
