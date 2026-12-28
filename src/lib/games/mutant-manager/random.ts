// Repeatable randomness for everything around the game itself: a career's number decides its teams, their players and
// playbooks and who meets whom, so none of that has to be saved. (Plays have their own, in sim/rng.ts.)

export type Random = () => number;

export function hash(text: string): number {
	let h = 7;
	for (const c of text) h = (h * 31 + c.codePointAt(0)!) >>> 0;
	return (h % 2147483646) + 1;
}

export function randomFrom(seed: number): Random {
	return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** A second kind, for playbooks. */
export function randomFromText(text: string): Random {
	let h = 2166136261;
	for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
	return () => {
		h = (h + 0x6d2b79f5) >>> 0;
		let t = Math.imul(h ^ (h >>> 15), h | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function shuffle<T>(list: readonly T[], random: Random): T[] {
	const a = [...list];
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

/** `n` of a list, likelier the more they weigh. */
export function drawWeighted<T>(
	list: readonly T[],
	n: number,
	weight: (x: T) => number,
	random: Random
): T[] {
	const left = list.map((x): [T, number] => [x, weight(x)]).filter((x) => x[1] > 0);
	const out: T[] = [];
	while (out.length < n && left.length) {
		let t = random() * left.reduce((s, x) => s + x[1], 0);
		let i = 0;
		while (i < left.length - 1 && (t -= left[i][1]) > 0) i++;
		out.push(left.splice(i, 1)[0][0]);
	}
	return out;
}

const FIRST_NAMES = [
	...['Abel', 'Augie', 'Barnaby', 'Boyd', 'Cass', 'Chester', 'Dale', 'Desmond', 'Elroy', 'Emmett'],
	...['Floyd', 'Gil', 'Harlan', 'Horace', 'Ike', 'Jarvis', 'Kermit', 'Lyle', 'Mack', 'Milo'],
	...['Norbert', 'Odell', 'Orville', 'Quincy', 'Roscoe', 'Silas', 'Sterling', 'Thad', 'Virgil'],
	'Wendell'
];
const LAST_NAMES = [
	...['Ashpit', 'Barrow', 'Bilgewater', 'Cinder', 'Clamp', 'Dredge', 'Drumm', 'Fallow', 'Fetter'],
	...['Gallstone', 'Gorse', 'Grindle', 'Hackett', 'Hollowell', 'Husk', 'Ironmonger', 'Kettle'],
	...['Lurch', 'Marrow', 'Mudd', 'Nettles', 'Ogden', 'Pickaxe', 'Pitchford', 'Ragsdale'],
	...[
		'Scrimshaw',
		'Slate',
		'Stitch',
		'Tallow',
		'Thistle',
		'Underhill',
		'Vickers',
		'Wormwood',
		'Yoke'
	]
];

export function mutantNames(random: Random, n: number): string[] {
	const names = new Set<string>();
	while (names.size < n) {
		const first = FIRST_NAMES[Math.floor(random() * FIRST_NAMES.length)];
		names.add(`${first} ${LAST_NAMES[Math.floor(random() * LAST_NAMES.length)]}`);
	}
	return [...names];
}
