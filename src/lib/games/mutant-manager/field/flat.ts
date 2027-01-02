// The field from straight above. Basic shows every man as a circle with his number, Top-down as a man.

import { brightness, darker, lighter, type Kit } from '../ui/colors.js';
import { skinOf } from '../ui/figure.js';
import { INK_LENGTH } from './ink.js';
import { Ground, inkYards, type Renderer } from './renderer.js';
import {
	END_ZONE,
	MAN_SCALE,
	clamp,
	halfWidth,
	lerp,
	type BallOnField,
	type FieldLook,
	type FieldMan,
	type Scene
} from './scene.js';
import { TURF } from './turf.js';

const GRASS = '#4f8136';
const SHOE = '#1b2023';
const FONT = "'Archivo Variable'";
/** Yards beside the sidelines. */
const MARGIN = 2.3;

export class FlatField implements Renderer {
	readonly canvas = document.createElement('canvas');
	private c = this.canvas.getContext('2d')!;
	private ground = new Ground();
	private look: FieldLook | null = null;
	private width = 0;
	private height = 0;
	private pixels = 1;
	/** Of the picture, a yard. */
	private yard = 20;
	/** The top of the picture, in yards. */
	private top: number | null = null;

	constructor(private dots: boolean) {}

	resize(width: number, height: number, pixels: number): void {
		Object.assign(this, { width, height, pixels: clamp(pixels, 1, 2.5) });
		this.canvas.width = Math.round(width * this.pixels);
		this.canvas.height = Math.round(height * this.pixels);
	}

	async dress(look: FieldLook): Promise<void> {
		this.look = look;
		await this.ground.paint(look);
	}

	toField(x: number, y: number) {
		return { x: (x - this.width / 2) / this.yard, y: (this.top ?? 0) - y / this.yard };
	}

	toPicture(x: number, y: number) {
		return { x: x * this.yard + this.width / 2, y: ((this.top ?? 0) - y) * this.yard };
	}

	dispose(): void {}

	private aim({ line, live, ball }: Scene): number {
		const view = this.height / this.yard;
		const top = Math.min(line + view - 13, 10.2);
		return live && ball ? Math.min(10.2, Math.max(top, ball.y + view * 0.42)) : top;
	}

	draw(scene: Scene, seconds: number): void {
		const { c, ground, look, width, height } = this;
		if (!look) return;
		const s = (this.yard = width / (2 * halfWidth(scene.size) + MARGIN));
		ground.paintInk(scene);
		if (ground.turn(scene) && this.top !== null)
			this.top = scene.cut ? null : height / s - 40 - this.top;
		const to = this.aim(scene);
		this.top = this.top === null ? to : lerp(this.top, to, 1 - Math.exp(-seconds * 3));
		const swing = ground.swing(seconds);
		const [sin, cos] = [Math.sin(swing), Math.cos(swing)];
		const X = (x: number) => this.toPicture(x, 0).x;
		const Y = (y: number) => this.toPicture(0, y).y;
		const place = (x: number, y: number) => {
			const u = X(x) - width / 2;
			const v = Y(y) - height / 2;
			return [width / 2 + u * cos - v * sin, height / 2 + u * sin + v * cos] as const;
		};

		c.setTransform(this.pixels, 0, 0, this.pixels, 0, 0);
		c.imageSmoothingQuality = 'high';
		c.fillStyle = GRASS;
		c.fillRect(0, 0, width, height);
		c.save();
		c.translate(width / 2, height / 2);
		c.rotate(swing);
		c.translate(-width / 2, -height / 2);
		c.save();
		c.translate(X(0), Y(-20));
		if (ground.turned) c.rotate(Math.PI);
		c.drawImage(
			ground.turf,
			(-TURF.width / 2) * s,
			(-TURF.length / 2) * s,
			TURF.width * s,
			TURF.length * s
		);
		c.restore();
		c.fillStyle = '#f08a24';
		const half = halfWidth(scene.size) + 0.25;
		for (const x of [-half, half])
			for (const y of [0, 8, -40, -48]) {
				c.beginPath();
				c.arc(X(x), Y(y), 0.26 * s, 0, 7);
				c.fill();
			}
		const ink = inkYards(scene);
		c.drawImage(ground.ink, X(-ink / 2), Y(END_ZONE), ink * s, INK_LENGTH * s);
		c.restore();

		const { ball, target, time } = scene;
		if (target) {
			c.strokeStyle = '#ffffffcc';
			c.lineWidth = 0.17 * s;
			c.beginPath();
			c.arc(X(target.x), Y(target.y), (0.9 + ((time * 2) % 1) * 0.3) * s, 0, 7);
			c.stroke();
		}
		// whoever is down is under the others, and the men in front over those behind
		const men = [...scene.men].sort((a, b) => +(b.down > 0.4) - +(a.down > 0.4) || a.y - b.y);
		for (const m of men) {
			const [x, y] = place(m.x, m.y);
			const { kit } = look.teams[m.team];
			const hasBall = ball?.holder === m;
			if (this.dots) this.dot(x, y, m, kit, hasBall, time);
			else this.man(x, y, m, kit, hasBall, scene, m.facing + swing);
		}
		if (ball && !ball.holder) this.loose(ball, scene, place(ball.x, ball.y));
	}

	private loose(ball: BallOnField, { target, time }: Scene, [x, y]: readonly [number, number]): void {
		const { c, yard: s } = this;
		const up = Math.max(0, ball.height);
		const size = s * (0.3 + up * 0.028);
		const turn = target
			? Math.atan2(target.x - ball.x, target.y - ball.y)
			: ball.waiting
				? 0
				: (ball.x + ball.y) * 2 + time * 3;
		c.fillStyle = '#0d1f0a55';
		c.beginPath();
		c.ellipse(x + up * s * 0.1, y + up * s * 0.16, size * 0.62, size, turn, 0, 7);
		c.fill();
		this.ball(x, y - up * s * 0.12, size, turn);
	}

	private ball(x: number, y: number, size: number, turn: number): void {
		const { c } = this;
		c.save();
		c.translate(x, y);
		c.rotate(turn);
		c.scale(size, size);
		c.fillStyle = '#9a5024';
		c.beginPath();
		c.moveTo(0, -1.15);
		c.quadraticCurveTo(1.15, 0, 0, 1.15);
		c.quadraticCurveTo(-1.15, 0, 0, -1.15);
		c.fill();
		c.strokeStyle = '#fff';
		c.lineWidth = 0.16;
		c.beginPath();
		c.moveTo(0, -0.42);
		c.lineTo(0, 0.42);
		for (const lace of [-0.28, 0, 0.28]) {
			c.moveTo(-0.16, lace);
			c.lineTo(0.16, lace);
		}
		c.stroke();
		c.restore();
	}

	private number(text: string, size: number, y: number, color: string): void {
		const { c } = this;
		c.fillStyle = color;
		c.font = `900 ${size.toFixed(2)}px ${FONT}`;
		c.textAlign = 'center';
		c.textBaseline = 'middle';
		c.fillText(text, 0, y);
	}

	private dot(x: number, y: number, m: FieldMan, kit: Kit, hasBall: boolean, time: number): void {
		const { c } = this;
		const s = this.yard * MAN_SCALE;
		const r = 0.88 * s;
		const color = kit.jersey;
		const pale = Math.abs(brightness(color) - brightness(GRASS)) < 0.12;
		const hop = m.celebrating ? Math.abs(Math.sin(time * 7)) * 0.5 * s : 0;
		const number = String(m.index + 1);
		c.save();
		c.translate(x, y - hop);
		c.globalAlpha = m.down > 0.4 ? 0.6 : 1;
		c.fillStyle = color;
		c.beginPath();
		c.arc(0, 0, r, 0, 7);
		c.fill();
		c.strokeStyle = pale ? kit.number : darker(color, 0.35);
		c.lineWidth = 0.13 * s;
		c.beginPath();
		c.arc(0, 0, r - 0.06 * s, 0, 7);
		c.stroke();
		this.number(number, (number.length > 1 ? 0.92 : 1.1) * s, 0.07 * s, kit.number);
		c.globalAlpha = 1;
		if (hasBall) this.ball(r * 0.86, -r * 0.72, 0.36 * s, 0.6);
		c.restore();
	}

	private man(
		x: number,
		y: number,
		m: FieldMan,
		kit: Kit,
		hasBall: boolean,
		{ set, time }: Scene,
		facing: number
	): void {
		const { c } = this;
		const S = this.yard * 1.2 * MAN_SCALE;
		const levels = this.look!.teams[m.team].men[m.index];
		/** A little more or less than usual. */
		const more = (level: number) => (2 + (level - 1) * 0.46 - 3.4) * 0.055;
		const skin = skinOf(m.index);
		const run = Math.min(1, m.speed / 5);
		const stride = Math.sin(m.stride * 0.95);
		const { down } = m;
		const crouched = set && m.speed < 0.6;
		const wide = 0.68 * (1 + more(levels.pecs));
		const deep = 0.38 * (1 + more(levels.abs));

		const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
			c.fillStyle = color;
			c.beginPath();
			c.ellipse(x, y, rx, ry, 0, 0, 7);
			c.fill();
		};
		const limb = (points: [number, number][], width: number, color: string) => {
			c.strokeStyle = color;
			c.lineWidth = width;
			c.lineCap = c.lineJoin = 'round';
			c.beginPath();
			points.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
			c.stroke();
		};

		c.save();
		c.translate(x, y);
		c.scale(S, S);
		const hop = m.celebrating ? Math.abs(Math.sin(time * 7)) * 0.5 : 0;
		oval(0.07, 0.13 + hop * 0.3, wide + 0.12, deep + 0.3, '#0d1f0a4d');
		c.translate(0, -hop * 0.35);
		c.rotate(facing);
		// down, he lies with the ball where he was tackled
		c.translate(0, 0.5 * down);

		// legs: both under him standing still, one ahead and one behind when he runs
		const leg = 0.15 * (1 + more(levels.legs) * 1.6);
		const foot = 0.13 * (1 + more(levels.feet) * 1.5);
		for (const side of [-1, 1]) {
			const reach = down ? 0.62 * down + 0.1 : -side * stride * 0.62 * run + (crouched ? 0.22 : 0);
			const at = side * (0.24 + down * 0.14);
			limb(
				[
					[at, 0.06],
					[at, reach + (reach > 0 ? 0.1 : -0.02)]
				],
				leg * 2,
				kit.pants
			);
			const toe = down ? 0.42 * down : reach > 0 ? 0.06 : -0.14;
			oval(at, reach + toe, foot, foot * 1.75, SHOE);
		}

		// arms: swinging, out in front on a block, or wrapped around the ball
		const hand = 0.15 * (1 + more(levels.hands) * 1.8);
		for (const side of [-1, 1]) {
			const thick = side > 0 ? 0.135 * (1 + more(levels.arms) * 1.8) : 0.135;
			const shoulder = side * (wide - 0.12);
			const swing = side * stride * run;
			const [elbow, end]: [number, number][] =
				down > 0.3
					? [
							[wide + 0.22, -0.3],
							[wide + 0.26, -0.7]
						]
					: m.celebrating
						? [
								[wide + 0.3, -0.2],
								[wide + 0.44, -0.56]
							]
						: hasBall && side > 0
							? [
									[wide + 0.12, -0.2],
									[0.36, -0.56]
								]
							: m.grip > 0.35
								? [
										[wide + 0.06, -0.36],
										[0.36 + 0.05 * Math.sin(time * 9 + m.index), -0.92]
									]
								: crouched
									? [
											[wide + 0.02, -0.3],
											[0.4, -0.72]
										]
									: [
											[wide + 0.16, 0.04 + swing * 0.34],
											[wide + 0.02 - 0.2 * run, -0.42 - 0.06 * run + swing * 0.5]
										];
			const color = side > 0 ? darker(skin) : skin;
			elbow[0] *= side;
			end[0] *= side;
			limb([[shoulder, -0.02], elbow, end], thick * 2, color);
			oval(end[0], end[1], hand * 1.05, hand * 1.05, color);
			limb(
				[
					[shoulder, 0],
					[shoulder + (elbow[0] - shoulder) * 0.42, elbow[1] * 0.4]
				],
				thick * 2 + 0.12,
				darker(kit.jersey)
			);
		}
		if (hasBall) this.ball(0.56, -0.5, 0.25, 0.55);

		// shoulders, with the far side in shade
		const pads = () => {
			c.beginPath();
			c.moveTo(-wide * 0.5, -deep * 1.02);
			c.quadraticCurveTo(0, -deep * 1.3, wide * 0.5, -deep * 1.02);
			c.quadraticCurveTo(wide * 1.06, -deep * 0.92, wide, 0.04);
			c.quadraticCurveTo(wide * 0.94, deep * 1.02, wide * 0.4, deep * 1.1);
			c.quadraticCurveTo(0, deep * 1.28, -wide * 0.4, deep * 1.1);
			c.quadraticCurveTo(-wide * 0.94, deep * 1.02, -wide, 0.04);
			c.quadraticCurveTo(-wide * 1.06, -deep * 0.92, -wide * 0.5, -deep * 1.02);
		};
		pads();
		c.fillStyle = darker(kit.jersey, 0.24);
		c.fill();
		c.save();
		pads();
		c.clip();
		c.rotate(-facing);
		oval(-0.13, -0.15, wide * 1.02, wide * 0.96, kit.jersey);
		c.restore();

		// helmet, with the face mask showing which way he looks
		const head = -0.12 - run * 0.12 - m.grip * 0.1;
		c.strokeStyle = m.team ? '#30363b' : '#d4d9dc';
		c.lineWidth = 0.1;
		c.beginPath();
		c.arc(0, head - 0.07, 0.5, -2.3, -0.84);
		c.stroke();
		oval(0, head, 0.5, 0.515, darker(kit.helmet, 0.42));
		oval(0, head, 0.455, 0.47, darker(kit.helmet, 0.16));
		c.save();
		c.beginPath();
		c.ellipse(0, head, 0.455, 0.47, 0, 0, 7);
		c.clip();
		c.translate(0, head);
		c.rotate(-facing);
		oval(-0.08, -0.1, 0.45, 0.45, lighter(kit.helmet, 0.07));
		c.restore();
		c.translate(0, head);
		c.rotate(-facing);
		c.scale(1 / S, 1 / S);
		this.number(String(m.index + 1), 0.66 * S, 0.045 * S, kit.helmetNumber);
		c.restore();
	}
}
