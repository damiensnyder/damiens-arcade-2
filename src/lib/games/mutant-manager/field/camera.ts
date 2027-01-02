// Where the picture is taken from, apart from the renderers, so that what stands in for the field while it loads lies right
// where the field will be.

import { clamp, halfWidth, type Scene } from './scene.js';

/** Degrees from straight down. */
export const TILT = (28.5 * Math.PI) / 180;
export const VIEW = 26;
/** Yards beside the sidelines. In 3D that's at the line of scrimmage. */
export const MARGIN = 2.3;

type Seen = Pick<Scene, 'size' | 'line' | 'live' | 'ball'>;

/**
 * How far up the field the camera looks in 3D, and how far away it is. Both sidelines are just inside the picture at the
 * line of scrimmage, and the end zone never leaves it.
 */
export function aimSolid({ size, line, live, ball }: Seen, aspect: number): [number, number] {
	const half = (VIEW * Math.PI) / 360;
	const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
	const across = 2 * halfWidth(size) + MARGIN;
	const near = across / (2 * Math.tan(half) * aspect);
	const below = (d: number) => d * (sin - cos * Math.tan(TILT - half));
	const above = (d: number) => d * (cos * Math.tan(TILT + half) - sin);
	let y = line + 6;
	let distance = near;
	for (let i = 0; i < 4; i++) {
		y = Math.min(line - 12.5 + below(distance), 10.5 - above(distance));
		distance = near + (y - line) * sin;
	}
	if (live && ball) y = Math.min(Math.max(y, ball.y - 6), 10.5 - above(distance));
	return [y, distance];
}

/** The top of the picture from straight above, in yards. `view` is how many fit in it. */
export function aimFlat({ line, live, ball }: Seen, view: number): number {
	const top = Math.min(line + view - 13, 10.2);
	return live && ball ? clamp(ball.y + view * 0.42, top, 10.2) : top;
}
