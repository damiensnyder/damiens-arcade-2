// What the two ways of drawing the field have in common.

import { MAN_SCALE, type FieldLook, type FieldMan, type Scene } from './scene.js';
import { inkWidth, Pen } from './ink.js';
import { paintTurf } from './turf.js';

export interface Renderer {
	readonly canvas: HTMLCanvasElement;
	/** In pixels of the stage, and how many real ones each of those is. */
	resize(width: number, height: number, pixels: number): void;
	dress(look: FieldLook): Promise<void>;
	/** Hands back whether there was everything to draw it with. */
	draw(scene: Scene, seconds: number): boolean;
	/** The place on the grass under a point of the picture. */
	toField(x: number, y: number): { x: number; y: number };
	/** Where something is in the picture, `up` yards off the ground. */
	toPicture(x: number, y: number, up?: number): { x: number; y: number };
	dispose(): void;
}

const SWING_SECONDS = 1.3;

/** Keeps the painted canvases, and the camera's way around when the ball changes hands. */
export class Ground {
	readonly turf = document.createElement('canvas');
	readonly ink = document.createElement('canvas');
	/** Half way around since it was painted. */
	turned = false;
	private turns: number | null = null;
	private left = 0;
	private inkKey: string | null = null;
	private turfKey = '';
	private painting: Promise<void> = Promise.resolve();

	/** Hands back whether anything changed. */
	async paint({ teams, place, endZone }: FieldLook): Promise<boolean> {
		const size = (teams[0].men.length || 9) as Scene['size'];
		const key = [size, place, endZone].join();
		if (key === this.turfKey) {
			await this.painting;
			return false;
		}
		this.turfKey = key;
		await (this.painting = paintTurf(this.turf, { size, place, endZone }));
		return true;
	}

	/** For another scene on the same grass. */
	reset(): void {
		this.turned = false;
		this.turns = this.inkKey = null;
		this.left = 0;
	}

	/** Paints the drawing on the grass if it's another one. */
	paintInk(scene: Scene): boolean {
		const key = `${scene.size} ${scene.line} ${scene.inkKey}`;
		if (key === this.inkKey) return false;
		this.inkKey = key;
		scene.paint(new Pen(this.ink, scene.size, scene.line));
		return true;
	}

	/**
	 * When the other team gets the ball, the scene is turned half way around and so is the camera, so nothing seems to
	 * move. Then the camera swings back behind the offense. Hands back whether that just happened.
	 */
	turn(scene: Scene): boolean {
		const before = this.turns;
		this.turns = scene.turns;
		if (before === null || before === scene.turns) return false;
		if ((scene.turns - before) % 2) this.turned = !this.turned;
		this.left = scene.cut || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
		return true;
	}

	/** How far around the camera still has to go, in radians. */
	swing(seconds: number): number {
		if (!this.left) return 0;
		this.left = Math.max(0, this.left - seconds / SWING_SECONDS);
		return Math.PI * this.left ** 2 * (3 - 2 * this.left);
	}
}

export const inkYards = (scene: Scene) => inkWidth(scene.size);

const REACH = 25;

/** The man under a point of the picture. */
export function manAt(r: Renderer, scene: Scene, x: number, y: number): FieldMan | null {
	let best: FieldMan | null = null;
	let closest = REACH;
	for (const m of scene.men) {
		const feet = r.toPicture(m.x, m.y, 0.2);
		const head = r.toPicture(m.x, m.y, 2.6 * MAN_SCALE);
		const dx = head.x - feet.x;
		const dy = head.y - feet.y;
		const along = ((x - feet.x) * dx + (y - feet.y) * dy) / (dx * dx + dy * dy || 1);
		const k = Math.min(1, Math.max(0, along));
		const d = Math.hypot(feet.x + dx * k - x, feet.y + dy * k - y);
		if (d < closest) {
			closest = d;
			best = m;
		}
	}
	return best;
}
