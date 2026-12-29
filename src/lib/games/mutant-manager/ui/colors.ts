// Team colors and uniforms, and shades that stay readable on them.

import teams from '../data/team-colors.json';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

export function mix(from: string, to: string, much: number): string {
	const target = channels(to);
	return (
		'#' +
		channels(from)
			.map((v, i) =>
				Math.round(v + (target[i] - v) * much)
					.toString(16)
					.padStart(2, '0')
			)
			.join('')
	);
}

/** How bright a color looks, from 0 to 1. */
export function brightness(color: string): number {
	const [r, g, b] = channels(color).map((v) =>
		v / 255 <= 0.04 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4
	);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const inkOn = (color: string) => (brightness(color) > 0.32 ? '#14181a' : '#ffffff');
export const darker = (color: string, much = 0.2) => mix(color, '#0d1a1c', much);
export const lighter = (color: string, much = 0.15) => mix(color, '#ffffff', much);

// ---------- teams

type Colors = readonly [main: string, second: string];

const PLANET_COLORS: Record<string, Colors> = {
	Mercury: ['#8f8b86', '#1d1b1a'],
	Venus: ['#e8c07a', '#5b2a16'],
	Mars: ['#b23a1e', '#f3d9c4'],
	Jupiter: ['#c98f5a', '#4a2415'],
	Saturn: ['#d9b76a', '#3a2f1c'],
	Uranus: ['#7fd0d8', '#143b47'],
	Neptune: ['#2747b8', '#b7dcff'],
	Pluto: ['#5a4a63', '#e9dfe8']
};
/** Practice squads are gray. */
const PRACTICE: Colors = ['#8b9196', '#15191b'];

interface StoredTeam {
	colors: string[];
	dark: string[];
	home: string[];
	road: string[];
}
const TEAMS = teams as Record<string, StoredTeam>;

export function colorsOf(team: string): Colors {
	return (TEAMS[team]?.colors as unknown as Colors) ?? PLANET_COLORS[team] ?? PRACTICE;
}

/** The team's colors for a component's style. */
export function teamStyle(team: string): string {
	const [main, second] = colorsOf(team);
	return `--main:${main};--on-main:${inkOn(main)};--second:${second};--on-second:${inkOn(second)}`;
}

/** A color to stand a mutant on: the team's, moved far enough that the jersey shows. Neighbors alternate. */
export const laneOf = (team: string, i = 0) => laneFrom(colorsOf(team)[0], i);

export function laneFrom(main: string, i = 0): string {
	const odd = i % 2;
	const b = brightness(main);
	if (b > 0.3) return mix(main, '#0d1417', 0.44 + odd * 0.07);
	return mix(main, '#ffffff', b < 0.035 ? 0.24 + odd * 0.07 : 0.2 + odd * 0.08);
}

/**
 * What a level is written on, and in: the color a team's mutants stand on, darker under 3 and toward the team's second
 * color over 3, but never so far that the number gets hard to read. It's the same in every lane, though those alternate.
 */
export function shadeFor(
	main: string,
	second: string,
	level: number
): { background: string; ink: string } {
	const lane = laneFrom(main);
	const high = brightness(second) > brightness(lane) + 0.08 ? second : '#ffffff';
	const to = level > 3 ? high : '#0b1216';
	const ink = inkOn(lane);
	const letters = brightness(ink) + 0.05;
	let much = level > 3 ? Math.min(0.62, (level - 3) * 0.13) : (4 - level) * 0.1;
	for (;;) {
		const background = mix(lane, to, much);
		const b = brightness(background) + 0.05;
		if (Math.max(letters, b) / Math.min(letters, b) >= 3.1 || much <= 0) return { background, ink };
		much -= 0.05;
	}
}

// ---------- uniforms

export interface Kit {
	jersey: string;
	helmet: string;
	pants: string;
	helmetNumber: string;
	number: string;
	endZone: string;
	/** The team's name plate, and what's written on it. */
	tile: string;
	onTile: string;
}

function kitFrom(list: readonly string[]): Kit {
	const [jersey, helmet, pants, helmetNumber, number, endZone, tile, onTile] = list;
	return { jersey, helmet, pants, helmetNumber, number, endZone, tile, onTile };
}

function wardrobeOf(team: string): { home: Kit; road: Kit; dark: readonly string[] } {
	const stored = TEAMS[team];
	if (stored) return { home: kitFrom(stored.home), road: kitFrom(stored.road), dark: stored.dark };
	const [main, second] = colorsOf(team);
	const ink = Math.abs(brightness(main) - brightness(second)) > 0.16 ? second : inkOn(main);
	return {
		home: kitFrom([main, main, second, ink, ink, mix(main, '#000000', 0.14), main, ink]),
		road: kitFrom([
			...['#f2f1ec', main, main, ink],
			...[brightness(main) > 0.4 ? '#1d2226' : main, main, main, ink]
		]),
		dark: [main, ink]
	};
}

/** What a mutant wears in a picture. */
export type Clothes = Pick<Kit, 'jersey' | 'pants' | 'number'>;

export function clothesOf(team: string): Clothes {
	const [jersey, pants] = colorsOf(team);
	const far = Math.abs(brightness(jersey) - brightness(pants)) > 0.16;
	return { jersey, pants, number: far ? pants : inkOn(jersey) };
}

const isPale = (color: string) => {
	const [r, g, b] = channels(color);
	return (0.3 * r + 0.59 * g + 0.11 * b) / 255 > 0.62;
};
const areFar = (a: string, b: string) => {
	const other = channels(b);
	return channels(a).reduce((sum, v, i) => sum + Math.abs(v - other[i]), 0) > 110;
};
const WHITE = '#f2f1ec';

/**
 * The home team wears its color and the visitors white, unless the home jerseys are pale. Then the visitors wear their
 * own color, or their darkest one if that is pale too. The helmets never look alike.
 */
export function kitsFor(home: string, away: string): { home: Kit; away: Kit } {
	const h = wardrobeOf(home);
	const a = wardrobeOf(away);
	let visitors = a.road;
	if (isPale(h.home.jersey))
		visitors = isPale(a.home.jersey) ? { ...a.road, jersey: a.dark[0], number: a.dark[1] } : a.home;
	if (!areFar(h.home.helmet, visitors.helmet)) {
		const white = areFar(h.home.helmet, WHITE);
		const dark = brightness(visitors.number) < 0.3 ? visitors.number : '#1d2226';
		visitors = {
			...visitors,
			helmet: white ? WHITE : '#1d2226',
			helmetNumber: white ? dark : '#ffffff'
		};
	}
	return { home: h.home, away: visitors };
}

/** How big a part is drawn, from `small` at level 1 to `big` at level 9. */
export const sizeFor = (level: number, small: number, big: number) =>
	small + ((big - small) * (clamp(level, 1, 9) - 1)) / 8;
