// A mutant standing, from the front, with every part drawn as big as its level. The picture is 220 by 356.

import type { Levels, Part } from '../parts.js';
import { brightness, darker, lighter, mix, sizeFor, type Clothes } from './colors.js';

const SKINS = [
	...['#8cc877', '#7dbd78', '#a0cd72', '#79b989', '#8bc489', '#99c469'],
	...['#83c06c', '#94ca85', '#75b57f', '#a6cf7e', '#86bd72']
];
export const skinOf = (index: number) => SKINS[index % SKINS.length];

const SHOE = '#1a1f22';

export interface Shape {
	d: string;
	fill?: string;
	stroke?: string;
	width?: number;
	turn?: string;
}
export interface Layer {
	/** What it belongs to, for pointing at it. */
	part: Part | null;
	/** Also stays bright while these are pointed at. */
	with?: readonly Part[];
	shapes: Shape[];
	number?: { y: number; size: number; color: string };
}

const n = (v: number) => +v.toFixed(1);
/** An ellipse as a path. */
const oval = (x: number, y: number, rx: number, ry: number) =>
	`M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0z`;

/** From one end to the other, each with half its width, and how far the muscle swells on the outer and inner side. */
function limb(
	[x0, y0, w0]: number[],
	[x1, y1, w1]: number[],
	outer: number,
	inner: number,
	at: number
): string {
	const dx = x1 - x0;
	const dy = y1 - y0;
	const length = Math.hypot(dx, dy) || 1;
	const p = (t: number, off: number) =>
		`${n(x0 + dx * t - (dy / length) * off)} ${n(y0 + dy * t + (dx / length) * off)}`;
	const w = w0 + (w1 - w0) * at;
	return (
		`M${p(0, w0)}C${p(at * 0.5, w + outer * 1.15)} ${p(at * 1.45, w + outer)} ${p(1, w1)}` +
		`L${p(1, -w1)}C${p(at * 1.45, -w - inner)} ${p(at * 0.5, -w - inner * 1.15)} ${p(0, -w0)}Z`
	);
}

const CX = 110;
const SHOULDER = 92;
const WAIST = 176;
const HIP = 204;
const KNEE = 270;
const ANKLE = 330;
const FACE = 50;

export function drawFigure(
	levels: Levels,
	clothes: Clothes,
	index: number,
	numbered = true
): Layer[] {
	const { jersey, pants, number } = clothes;
	const skin = skinOf(index);
	const shade = darker(skin, 0.17);
	const line = darker(skin, 0.34);
	const jerseyShade = darker(jersey);
	const seam = brightness(jersey) > 0.45 ? darker(jersey, 0.3) : lighter(jersey, 0.1);
	const pantsShade = darker(pants, 0.18);

	const brains = sizeFor(levels.brains, 0.8, 1.36);
	const eyes = sizeFor(levels.eyes, 0.72, 1.5);
	const throwing = sizeFor(levels.arms, 0.7, 1.5);
	const hands = sizeFor(levels.hands, 0.74, 1.55);
	const chest = sizeFor(levels.pecs, 0.8, 1.27);
	const abs = sizeFor(levels.abs, 0.74, 1.36);
	const hips = sizeFor(levels.hips, 0.8, 1.3);
	const legs = sizeFor(levels.legs, 0.74, 1.42);
	const feet = sizeFor(levels.feet, 0.74, 1.5);

	const sleeveL = Math.max(17 * chest, 5 + 11.5 * throwing);
	const sleeveR = Math.max(17 * chest, 16);
	const cw = 43 * chest;
	const ww = 27 * abs;
	const hw = 31 * hips;
	const stance = Math.max(17 * Math.max(0.95, hips * 0.96), 13.5 * legs);

	// pants to the knee, a bare calf and a short sock
	const leg = (q: number): Layer[] => {
		const x = CX + q * stance;
		const kx = CX + q * (stance + 5);
		const ax = CX + q * (stance + 7);
		const tw = 15.5 * legs;
		const kw = 10.5 * legs;
		const cf = 9.5 * legs;
		const [thin, thick] = [1.5 * legs, 5.5 * legs];
		const turn = `rotate(${-q * 9} ${n(ax)} ${ANKLE})`;
		return [
			{
				part: 'legs',
				shapes: [
					{
						d: limb(
							[kx, KNEE - 4, kw * 0.92],
							[ax, ANKLE, 6.4 * legs],
							q > 0 ? thin : thick,
							q > 0 ? thick : thin,
							0.34
						),
						fill: skin
					},
					{
						d: limb(
							[kx + 3.2 * legs, KNEE - 2, kw * 0.42],
							[ax + 2.6 * legs, ANKLE, 2.8 * legs],
							1,
							3 * legs,
							0.34
						),
						fill: shade
					},
					{
						d: `M${n(ax - 7.4 * legs)} ${ANKLE - 17}h${n(14.8 * legs)}l-.8 19h${n(-13.2 * legs)}z`,
						fill: jersey
					},
					{ d: oval(x, HIP - 4, tw * 1.02, tw * 0.9), fill: pants },
					{
						d: limb(
							[x, HIP - 6, tw * 1.02],
							[kx, KNEE + 3, kw],
							q > 0 ? legs : 6 * legs,
							q > 0 ? 6 * legs : legs,
							0.36
						),
						fill: pants
					},
					{
						d: limb(
							[x + tw * 0.5, HIP + 6, tw * 0.42],
							[kx + kw * 0.5, KNEE + 3, kw * 0.42],
							0,
							q > 0 ? 6 * legs : 1,
							0.36
						),
						fill: pantsShade
					},
					{
						d: `M${n(kx - kw)} ${KNEE - 3}q${n(kw)} 5 ${n(kw * 2)} 0v7q${n(-kw)} 5 ${n(-kw * 2)} 0z`,
						fill: jersey
					}
				]
			},
			{
				part: 'feet',
				shapes: [
					{
						d:
							`M${n(ax - 9.5 * feet - q)} ${n(ANKLE + 17 * feet)}q${n(-feet)} ${n(-13 * feet)} ` +
							`${n(6.5 * feet)} ${n(-17.5 * feet)}h${n(7 * feet)}q${n(7 * feet)} ${n(4.5 * feet)} ` +
							`${n(6.5 * feet)} ${n(17.5 * feet)}z`,
						fill: SHOE,
						turn
					},
					{
						d:
							`M${n(ax - 6 * feet)} ${n(ANKLE + 5 * feet)}h${n(10 * feet)}` +
							`M${n(ax - 6.5 * feet)} ${n(ANKLE + 9 * feet)}h${n(11 * feet)}`,
						stroke: '#ffffffb0',
						width: n(1.5 * feet),
						turn
					}
				]
			}
		];
	};

	// his right arm, on the left here, is the one that throws, so only that one grows
	const arm = (q: number): Layer[] => {
		const a = q < 0 ? throwing : 0.95;
		const X = (d: number) => n(CX + q * d);
		const Y = (d: number) => n(SHOULDER + d);
		const sx = cw + 4;
		const ex = cw + 12 + 3.5 * a;
		const wx = cw + 14 + 4 * a;
		const uw = 11.5 * a;
		const W = (d: number) => n(CX + q * (wx + d * hands));
		const H = (d: number) => n(SHOULDER + 107 + d * hands);
		const side = (k0: number, k1: number) =>
			`M${X(sx + uw * 0.7 * k1)} ${Y(12)}` +
			`C${X(sx + (uw + 1.5 * a) * k1)} ${Y(30)} ${X(ex + 8 * a * k1)} ${Y(44)} ${X(ex + 8.5 * a * k1)} ${Y(56)}` +
			`C${X(ex + 11.5 * a * k1)} ${Y(68)} ${X(wx + 8 * a * k1)} ${Y(88)} ${X(wx + 6 * a * k1)} ${Y(107)}` +
			`L${X(wx + 6 * a * k0)} ${Y(107)}` +
			`C${X(wx + 9 * a * k0)} ${Y(88)} ${X(ex + 11 * a * k0)} ${Y(74)} ${X(ex + 8.5 * a * k0)} ${Y(58)}` +
			`C${X(ex + 9 * a * k0)} ${Y(46)} ${X(sx + (uw + 3 * a) * k0)} ${Y(38)} ${X(sx + uw * k0)} ${Y(12)}Z`;
		const right = q > 0;
		return [
			{
				part: right ? null : 'arms',
				shapes: [
					{ d: side(-1, 1), fill: skin },
					{ d: right ? side(0.18, 1) : side(-1, -0.12), fill: shade },
					{
						d:
							`M${X(wx - 7 * a)} ${Y(95)}L${X(wx + 7.3 * a)} ${Y(95)}` +
							`L${X(wx + 6.8 * a)} ${Y(106)}L${X(wx - 6.5 * a)} ${Y(106)}Z`,
						fill: SHOE
					}
				]
			},
			{
				part: 'hands',
				shapes: [
					{
						d:
							`M${W(-6)} ${H(-3)}C${W(-10)} ${H(3)} ${W(-10.5)} ${H(14)} ${W(-6)} ${H(19)}` +
							`Q${W(-1)} ${H(22)} ${W(5)} ${H(20)}C${W(11.5)} ${H(17)} ${W(11)} ${H(3)} ${W(6)} ${H(-3)}Z`,
						fill: skin
					},
					{
						d: right
							? `M${W(6)} ${H(-3)}C${W(11)} ${H(3)} ${W(11.5)} ${H(17)} ${W(5)} ${H(20)}` +
								`Q${W(3)} ${H(21)} ${W(1)} ${H(21)}Q${W(7)} ${H(8)} ${W(2)} ${H(-3)}Z`
							: `M${W(-6)} ${H(-3)}C${W(-10)} ${H(3)} ${W(-10.5)} ${H(14)} ${W(-6)} ${H(19)}` +
								`Q${W(-3)} ${H(21)} ${W(-1)} ${H(21)}Q${W(-6)} ${H(8)} ${W(-2)} ${H(-3)}Z`,
						fill: shade
					},
					{
						d:
							`M${W(-5)} ${H(11)}Q${W(-8)} ${H(9)} ${W(-7.5)} ${H(4)}M${W(-4.5)} ${H(12.5)}L${W(7)} ${H(11)}` +
							`M${W(-1)} ${H(13)}V${H(19)}M${W(3)} ${H(12.5)}V${H(18.5)}`,
						stroke: line,
						width: n(1.4 * hands)
					}
				]
			}
		];
	};

	const pelvis: Layer = {
		part: 'hips',
		shapes: [
			{
				d:
					`M${n(CX - ww * 0.98)} ${WAIST - 2}C${n(CX - ww)} ${WAIST + 10} ${n(CX - hw)} ${WAIST + 12} ${n(CX - hw - 1)} ${HIP + 4}` +
					`Q${n(CX - hw * 0.6)} ${HIP + 20} ${CX} ${HIP + 17}Q${n(CX + hw * 0.6)} ${HIP + 20} ${n(CX + hw + 1)} ${HIP + 4}` +
					`C${n(CX + hw)} ${WAIST + 12} ${n(CX + ww)} ${WAIST + 10} ${n(CX + ww * 0.98)} ${WAIST - 2}Z`,
				fill: pants
			},
			{
				d:
					`M${n(CX + hw + 1)} ${HIP + 4}C${n(CX + hw)} ${WAIST + 12} ${n(CX + ww)} ${WAIST + 10} ${n(CX + ww * 0.98)} ${WAIST - 2}` +
					`h${n(-ww * 0.42)}C${n(CX + ww * 0.62)} ${WAIST + 14} ${n(CX + hw * 0.55)} ${HIP} ${n(CX + hw * 0.5)} ${HIP + 17}` +
					`Q${n(CX + hw * 0.9)} ${HIP + 14} ${n(CX + hw + 1)} ${HIP + 4}Z`,
				fill: pantsShade
			},
			{
				d: `M${n(CX - ww * 1.02)} ${WAIST + 1}q${n(ww)} 8 ${n(ww * 2.04)} 0v6q${n(-ww)} 8 ${n(-ww * 2.04)} 0z`,
				fill: SHOE
			}
		]
	};

	const abdomen = [34, 22, 10].map((d) => {
		const out = ww * (0.62 - d * 0.002);
		return (
			`M${n(CX - out)} ${WAIST - d - 1}Q${n(CX - ww * 0.34)} ${WAIST - d + 2.5} ${CX - 4} ${WAIST - d}` +
			`M${n(CX + out)} ${WAIST - d - 1}Q${n(CX + ww * 0.34)} ${WAIST - d + 2.5} ${CX + 4} ${WAIST - d}`
		);
	});
	const stomach: Layer = {
		part: 'abs',
		shapes: [
			{
				d:
					`M${n(CX - cw * 0.8)} ${SHOULDER + 42}C${n(CX - cw * 0.74)} ${SHOULDER + 62} ${n(CX - ww - 1.5)} ${WAIST - 24} ${n(CX - ww - 1)} ${WAIST + 4}` +
					`q${n(ww + 1)} 8 ${n(ww * 2 + 2)} 0C${n(CX + ww + 1.5)} ${WAIST - 24} ${n(CX + cw * 0.74)} ${SHOULDER + 62} ${n(CX + cw * 0.8)} ${SHOULDER + 42}Z`,
				fill: jersey
			},
			{
				d:
					`M${n(CX + ww + 1)} ${WAIST + 4}C${n(CX + ww + 1.5)} ${WAIST - 24} ${n(CX + cw * 0.74)} ${SHOULDER + 62} ${n(CX + cw * 0.8)} ${SHOULDER + 42}` +
					`h${n(-cw * 0.3)}C${n(CX + cw * 0.46)} ${SHOULDER + 62} ${n(CX + ww * 0.5)} ${WAIST - 24} ${n(CX + ww * 0.5)} ${WAIST + 7}Z`,
				fill: jerseyShade
			},
			{
				d: `M${CX} ${SHOULDER + 62}V${WAIST - 2}${abdomen.join('')}`,
				stroke: seam,
				width: n(0.5 + 1.4 * abs)
			}
		]
	};

	const neck = 13 + 5 * (chest - 1);
	const torso: Layer = {
		part: 'pecs',
		shapes: [
			{
				d:
					`M${n(CX - neck)} ${SHOULDER - 17}C${n(CX - neck - 8)} ${SHOULDER - 9} ${n(CX - cw * 0.72)} ${SHOULDER - 12} ${n(CX - cw - 6)} ${SHOULDER - 3}` +
					`C${n(CX - cw - sleeveL * 0.95)} ${SHOULDER + 1} ${n(CX - cw - sleeveL * 1.12)} ${SHOULDER + 18} ${n(CX - cw - sleeveL)} ${SHOULDER + 33}` +
					`L${n(CX - cw - 1)} ${SHOULDER + 34}Q${n(CX - cw * 0.95)} ${SHOULDER + 54} ${n(CX - cw * 0.74)} ${SHOULDER + 62}` +
					`Q${n(CX - cw * 0.4)} ${SHOULDER + 71} ${CX} ${SHOULDER + 63}Q${n(CX + cw * 0.4)} ${SHOULDER + 71} ${n(CX + cw * 0.74)} ${SHOULDER + 62}` +
					`Q${n(CX + cw * 0.95)} ${SHOULDER + 54} ${n(CX + cw + 1)} ${SHOULDER + 34}L${n(CX + cw + sleeveR)} ${SHOULDER + 33}` +
					`C${n(CX + cw + sleeveR * 1.12)} ${SHOULDER + 18} ${n(CX + cw + sleeveR * 0.95)} ${SHOULDER + 1} ${n(CX + cw + 6)} ${SHOULDER - 3}` +
					`C${n(CX + cw * 0.72)} ${SHOULDER - 12} ${n(CX + neck + 8)} ${SHOULDER - 9} ${n(CX + neck)} ${SHOULDER - 17}Z`,
				fill: jersey
			},
			{
				d:
					`M${n(CX + cw + 1)} ${SHOULDER + 34}L${n(CX + cw + sleeveR)} ${SHOULDER + 33}` +
					`C${n(CX + cw + sleeveR * 1.12)} ${SHOULDER + 18} ${n(CX + cw + sleeveR * 0.95)} ${SHOULDER + 1} ${n(CX + cw + 6)} ${SHOULDER - 3}` +
					`q${n(3 * chest)} 18 ${n(-6 * chest)} 30Q${n(CX + cw * 0.8)} ${SHOULDER + 50} ${n(CX + cw * 0.42)} ${SHOULDER + 66.5}` +
					`Q${n(CX + cw * 0.98)} ${SHOULDER + 64} ${n(CX + cw + 1)} ${SHOULDER + 34}Z`,
				fill: jerseyShade
			},
			{
				d:
					`M${n(CX - cw * 0.74)} ${SHOULDER + 62}Q${n(CX - cw * 0.4)} ${SHOULDER + 71} ${CX} ${SHOULDER + 63}` +
					`Q${n(CX + cw * 0.4)} ${SHOULDER + 71} ${n(CX + cw * 0.74)} ${SHOULDER + 62}`,
				stroke: seam,
				width: n(2.2 * chest)
			},
			{
				d:
					`M${n(CX - cw - sleeveL * 1.03)} ${SHOULDER + 27}L${n(CX - cw - 1)} ${SHOULDER + 29}V${SHOULDER + 34}L${n(CX - cw - sleeveL)} ${SHOULDER + 33}Z` +
					`M${n(CX + cw + sleeveR * 1.03)} ${SHOULDER + 27}L${n(CX + cw + 1)} ${SHOULDER + 29}V${SHOULDER + 34}L${n(CX + cw + sleeveR)} ${SHOULDER + 33}Z`,
				fill: pants
			}
		],
		...(numbered
			? {
					number: {
						y: n(SHOULDER + 26 + 19 * Math.min(1.12, chest)),
						size: n(50 * Math.min(1.15, chest)),
						color: number
					}
				}
			: {})
	};

	// a heavy brow over small eyes, and a square jaw. The skull above the brow is what grows with Brains
	const skull = 21 * brains;
	const top = 25 * brains;
	const head: Layer = {
		part: null,
		with: ['brains', 'eyes'],
		shapes: [
			{
				d: `M${n(CX - neck)} ${SHOULDER - 32}V${SHOULDER - 14}Q${CX} ${SHOULDER + 2} ${n(CX + neck)} ${SHOULDER - 14}V${SHOULDER - 32}Z`,
				fill: shade
			},
			{
				d:
					`M${n(CX - neck - 3)} ${SHOULDER - 17}Q${CX} ${SHOULDER + 5} ${n(CX + neck + 3)} ${SHOULDER - 17}` +
					`l-1.5 4.5Q${CX} ${SHOULDER + 9} ${n(CX - neck - 1.5)} ${SHOULDER - 12.5}Z`,
				fill: pants
			},
			{
				d: `M${CX - 21.5} ${FACE + 8}h43q1.5 0 1.5 1.5v3.5q0 1.5 -1.5 1.5h-43q-1.5 0 -1.5 -1.5v-3.5q0 -1.5 1.5 -1.5z`,
				fill: '#8d979c'
			},
			{
				d:
					`M${CX - 18} ${FACE - 3}L${CX - 17} ${FACE + 13}Q${CX - 16} ${FACE + 22} ${CX - 8} ${FACE + 26}H${CX + 8}` +
					`Q${CX + 16} ${FACE + 22} ${CX + 17} ${FACE + 13}L${CX + 18} ${FACE - 3}Z`,
				fill: skin
			},
			{
				d:
					`M${CX + 18} ${FACE - 3}L${CX + 17} ${FACE + 13}Q${CX + 16} ${FACE + 22} ${CX + 8} ${FACE + 26}H${CX + 1}` +
					`Q${CX + 9} ${FACE + 17} ${CX + 8} ${FACE - 3}Z`,
				fill: shade
			}
		]
	};
	const stitches = [-0.56, -0.28, 0, 0.28, 0.56].map((t) => {
		const y = FACE - top * (0.7 - 0.15 * Math.abs(t));
		return `M${n(CX + skull * t)} ${n(y - 3.4)}v6.8`;
	});
	const cranium: Layer = {
		part: 'brains',
		shapes: [
			{
				d:
					`M${CX - 18.5} ${FACE + 1}C${n(CX - skull - 1)} ${FACE - 5} ${n(CX - skull - 1.5)} ${n(FACE - top * 0.95)} ${n(CX - skull * 0.56)} ${n(FACE - top)}` +
					`Q${CX} ${n(FACE - top * 1.13)} ${n(CX + skull * 0.56)} ${n(FACE - top)}` +
					`C${n(CX + skull + 1.5)} ${n(FACE - top * 0.95)} ${n(CX + skull + 1)} ${FACE - 5} ${CX + 18.5} ${FACE + 1}Z`,
				fill: skin
			},
			{
				d:
					`M${n(CX + skull * 0.56)} ${n(FACE - top)}C${n(CX + skull + 1.5)} ${n(FACE - top * 0.95)} ${n(CX + skull + 1)} ${FACE - 5} ${CX + 18.5} ${FACE + 1}` +
					`H${CX + 8}C${n(CX + skull * 0.7)} ${FACE - 8} ${n(CX + skull * 0.66)} ${n(FACE - top * 0.8)} ${n(CX + skull * 0.56)} ${n(FACE - top)}Z`,
				fill: shade
			},
			{
				d:
					`M${n(CX - skull * 0.78)} ${n(FACE - top * 0.58)}Q${CX} ${n(FACE - top * 0.8)} ${n(CX + skull * 0.78)} ${n(FACE - top * 0.58)}` +
					stitches.join(''),
				stroke: line,
				width: 1.8
			}
		]
	};

	const w = 4.3 * eyes;
	const eh = 3 * eyes;
	const eye = (q: number): Shape[] => {
		const x = CX + q * 8.3;
		return [
			{
				d:
					`M${n(x - w)} ${FACE + 2}H${n(x + w)}Q${n(x + w * 0.8)} ${n(FACE + 2 + eh * 1.5)} ${n(x)} ${n(FACE + 2 + eh * 1.6)}` +
					`Q${n(x - w * 0.8)} ${n(FACE + 2 + eh * 1.5)} ${n(x - w)} ${FACE + 2}Z`,
				fill: '#f7f6ea'
			},
			{ d: oval(CX + q * 7.9, FACE + 2 + eh * 0.72, 1.55 * eyes, 1.55 * eyes), fill: SHOE }
		];
	};
	const gaze: Layer = {
		part: 'eyes',
		shapes: [
			...eye(-1),
			...eye(1),
			{
				d:
					`M${CX - 17.5} ${FACE - 1.5}L${CX - 2.5} ${FACE + 2.2}H${CX + 2.5}L${CX + 17.5} ${FACE - 1.5}V${FACE - 5.5}` +
					`Q${CX} ${FACE - 2} ${CX - 17.5} ${FACE - 5.5}Z`,
				fill: line
			}
		]
	};
	const mouth: Layer = {
		part: null,
		with: ['brains'],
		shapes: [
			{ d: `M${CX - 2.5} ${FACE + 11.5}h5.5l-1.3 2.5h-3z`, fill: line },
			{ d: `M${CX - 7} ${FACE + 18.5}q7 -1.2 13.5 .4`, stroke: line, width: 2 }
		]
	};

	return [
		...[...leg(-1), ...leg(1), pelvis],
		...[...arm(1), ...arm(-1), stomach, torso],
		...[head, cranium, gaze, mouth]
	];
}

/** The same picture with everything but one part faded into the background. */
export function pointAt(layers: Layer[], part: Part, background: string): Layer[] {
	const fade = (color: string | undefined) =>
		color && (/^#[0-9a-f]{6}$/i.test(color) ? mix(color, background, 0.62) : color);
	return layers.map((layer) =>
		layer.part === part || layer.with?.includes(part)
			? layer
			: {
					...layer,
					shapes: layer.shapes.map((s) => ({ ...s, fill: fade(s.fill), stroke: fade(s.stroke) })),
					number: layer.number && { ...layer.number, color: fade(layer.number.color)! }
				}
	);
}

/** Where a line from its label meets each part. */
export function anchorsOf(levels: Levels): Record<Part, readonly [x: number, y: number]> {
	const cw = 43 * sizeFor(levels.pecs, 0.8, 1.27);
	const arm = sizeFor(levels.arms, 0.7, 1.5);
	const skull = sizeFor(levels.brains, 0.8, 1.36);
	const hips = sizeFor(levels.hips, 0.8, 1.3);
	return {
		brains: [110 - 12 * skull, 50 - 17 * skull],
		eyes: [119, 55],
		arms: [110 - cw - 13 - 6 * arm, 138],
		hands: [110 + cw + 24, 208],
		pecs: [110 + cw * 0.75, 112],
		abs: [122, 162],
		hips: [110 - 24 * hips, 200],
		legs: [110 + 22 * sizeFor(levels.legs, 0.74, 1.42), 246],
		feet: [110 - 26 * Math.max(1, hips), 340]
	};
}
