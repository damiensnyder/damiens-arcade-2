// The field itself, painted once for each place and drawn by every view.

import type { TeamSize } from '../parts.js';
import { FIELD_LENGTH, halfWidth } from './scene.js';

const FONT = "'Archivo Variable'";
/** Of the canvas, a yard. */
const DOTS = 40;
/** What the painting covers, in yards. Its middle is the middle of the field. */
export const TURF = { width: 48, length: 72, top: 16 };

const W = TURF.width * DOTS;
const H = TURF.length * DOTS;

export interface TurfLook {
	size: TeamSize;
	place: string;
	endZone: string;
}

export async function paintTurf(
	canvas: HTMLCanvasElement,
	{ size, place, endZone }: TurfLook
): Promise<void> {
	const [blades] = await Promise.all([
		grass(),
		document.fonts.load(`900 40px ${FONT}`, place + '0123')
	]);
	canvas.width = W;
	canvas.height = H;
	const c = canvas.getContext('2d')!;
	const half = halfWidth(size);
	const X = (x: number) => (x + TURF.width / 2) * DOTS;
	const Y = (y: number) => (TURF.top - y) * DOTS;
	const box = (x: number, y: number, w: number, h: number) =>
		c.fillRect(X(x), Y(y), w * DOTS, h * DOTS);

	c.fillStyle = '#4f8136';
	c.fillRect(0, 0, W, H);
	for (let y = -FIELD_LENGTH; y < 0; y += 5) {
		c.fillStyle = (y / 5) % 2 ? '#5f9643' : '#518638';
		box(-half, y + 5, 2 * half, 5);
	}
	c.fillStyle = endZone;
	box(-half, 8, 2 * half, 8);
	box(-half, -40, 2 * half, 8);

	// the lines around it, every five yards, and the small ones between
	c.fillStyle = '#f0f2ea';
	c.globalAlpha = 0.95;
	box(-half - 0.5, 8.5, 2 * half + 1, 0.5);
	box(-half - 0.5, -48, 2 * half + 1, 0.5);
	box(-half - 0.5, 8, 0.5, 56);
	box(half, 8, 0.5, 56);
	for (let y = -FIELD_LENGTH; y <= 0; y += 5) {
		const goal = y % FIELD_LENGTH === 0;
		const thick = goal ? 0.2 : 0.09;
		c.globalAlpha = goal ? 0.95 : 0.88;
		box(-half, y + thick, 2 * half, thick * 2);
	}
	c.globalAlpha = 0.85;
	for (let y = 1 - FIELD_LENGTH; y < 0; y++)
		if (y % 5) for (const x of [0.25 - half, -5.4, 4.6, half - 1.05]) box(x, y + 0.07, 0.8, 0.14);

	c.globalAlpha = 0.92;
	c.textBaseline = 'middle';
	const name = place.toUpperCase();
	const HEIGHT = 4.6;
	const SPACE = 20;
	c.letterSpacing = SPACE + 'px';
	c.font = `900 ${HEIGHT * DOTS}px ${FONT}`;
	const long = c.measureText(name).width / DOTS;
	const room = Math.min(32, 2 * half - 3);
	const fit = room / long;
	const height = fit < 0.8 ? HEIGHT * Math.max(0.62, fit / 0.8) : HEIGHT;
	const stretch = Math.min(1.12, (room * HEIGHT) / (long * height));
	c.textAlign = 'center';
	c.font = `900 ${height * DOTS}px ${FONT}`;
	for (const y of [4, -44]) {
		c.save();
		c.translate(X(0), Y(y));
		if (y < -20) c.rotate(Math.PI);
		c.scale(stretch, 1);
		c.fillText(name, SPACE / 2, height * DOTS * 0.05);
		c.restore();
	}
	// yard numbers as on a real field, lying toward the nearer sideline with a digit on each side of the line
	c.letterSpacing = '0px';
	c.font = `900 ${2.7 * DOTS}px ${FONT}`;
	for (let y = -30; y < 0; y += 10)
		for (const side of [-1, 1]) {
			const [tens, ones] = String(Math.min(-y, FIELD_LENGTH + y));
			c.save();
			c.translate(X(side * (half - 4.9)), Y(y));
			c.rotate((-side * Math.PI) / 2);
			c.textAlign = 'right';
			c.fillText(tens, -0.32 * DOTS, 0.13 * DOTS);
			c.textAlign = 'left';
			c.fillText(ones, 0.32 * DOTS, 0.13 * DOTS);
			c.restore();
		}

	c.globalAlpha = 1;
	c.drawImage(blades, 0, 0);
}

let painted: Promise<HTMLCanvasElement> | null = null;
/** Soft patches and short blades of grass, to go over any field. They take longer than all the rest, so they're kept. */
export const grass = () => (painted ??= paintGrass());
export const dropGrass = () => void (painted = null);

const pause = () => new Promise((done) => setTimeout(done));

async function paintGrass(): Promise<HTMLCanvasElement> {
	const canvas = document.createElement('canvas');
	canvas.width = W;
	canvas.height = H;
	const c = canvas.getContext('2d')!;
	let seed = 7;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	for (let i = 0; i < 260; i++) {
		const [x, y] = [random() * W, random() * H];
		const r = (1.2 + random() * 3) * DOTS;
		const shade = random() < 0.5 ? '20,40,8' : '214,226,130';
		const g = c.createRadialGradient(x, y, 0, x, y, r);
		g.addColorStop(0, `rgba(${shade},.04)`);
		g.addColorStop(1, `rgba(${shade},0)`);
		c.fillStyle = g;
		c.fillRect(x - r, y - r, r * 2, r * 2);
	}
	c.lineCap = 'round';
	for (const [color, alpha] of [
		['#1f3d10', 0.076],
		['#dceba0', 0.06],
		['#2a4c15', 0.056]
	] as const) {
		c.strokeStyle = color;
		c.globalAlpha = alpha;
		for (const width of [1.6, 2.4]) {
			await pause();
			c.lineWidth = width;
			c.beginPath();
			for (let i = 0; i < 9000; i++) {
				const [x, y] = [random() * W, random() * H];
				const h = (0.16 + random() * 0.22) * DOTS;
				c.moveTo(x, y);
				c.lineTo(x + (random() - 0.5) * h * 0.7, y - h);
			}
			c.stroke();
		}
	}
	return canvas;
}
