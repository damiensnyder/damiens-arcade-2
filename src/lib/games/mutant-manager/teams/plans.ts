// The kind of lineup a team is built around. It's drawn once for a career and never changes, and the playbook goes by it
// too: who gets the ball is who got the money.

import type { Part } from '../parts.js';
import { drawWeighted, randomFromText } from '../random.js';
import { tendenciesOf, type OffenseStyle } from './tendencies.js';
import type { Group } from './worth.js';

interface Plan {
	/** How much more or less than usual each group costs. */
	money: Record<Group, number>;
	/** The same for the first receiver next to the others. */
	first?: number;
	/** What it pays for. */
	parts: Partial<Record<Group, readonly Part[]>>;
	/** The way of playing that suits it. */
	style: OffenseStyle;
	/** Who gets the ball, by number at 9 a side. */
	stars: readonly number[];
	/** How many points a game better the team is, to make up for a kind of lineup that wins less. */
	talent: number;
}

const PLANS: Plan[] = [
	// a passer
	{
		money: { qb: 2, rb: 0.5, wr: 1.1, te: 0.9, ol: 0.9 },
		parts: { qb: ['arms', 'eyes'], wr: ['legs', 'hands'] },
		style: 'air',
		stars: [3, 4, 5],
		talent: 0
	},
	// a quarterback who runs
	{
		money: { qb: 1.8, rb: 1, wr: 0.6, te: 0.9, ol: 1 },
		parts: { qb: ['hips', 'legs', 'feet'] },
		style: 'option',
		stars: [1],
		talent: -1
	},
	// one back who does it all
	{
		money: { qb: 0.7, rb: 2.4, wr: 0.7, te: 0.8, ol: 0.9 },
		parts: { rb: ['hips', 'legs', 'feet'] },
		style: 'speed',
		stars: [2],
		talent: -1
	},
	// two fast receivers
	{
		money: { qb: 0.9, rb: 0.5, wr: 1.6, te: 0.6, ol: 0.7 },
		parts: { wr: ['legs', 'feet'] },
		style: 'air',
		stars: [3, 4],
		talent: 0.5
	},
	// one receiver above the rest
	{
		money: { qb: 0.9, rb: 0.8, wr: 0.7, te: 0.8, ol: 0.9 },
		first: 3.4,
		parts: { wr: ['hands', 'hips', 'legs'] },
		style: 'short',
		stars: [3],
		talent: 0.8
	},
	// everything through the tight end
	{
		money: { qb: 0.9, rb: 0.7, wr: 0.7, te: 2.5, ol: 0.9 },
		parts: { te: ['hands', 'hips', 'legs'] },
		style: 'mid',
		stars: [5],
		talent: 1.2
	},
	// a line nobody gets past
	{
		money: { qb: 0.8, rb: 1, wr: 0.5, te: 1, ol: 1.9 },
		parts: { ol: ['abs', 'pecs'], rb: ['hips'] },
		style: 'power',
		stars: [2],
		talent: -1.2
	},
	// hardly a line, and somebody to throw to everywhere
	{
		money: { qb: 1, rb: 1.5, wr: 1.3, te: 1.4, ol: 0.35 },
		parts: { rb: ['hands', 'hips'], wr: ['hands', 'hips'] },
		style: 'screen',
		stars: [2, 3, 4, 5],
		talent: 0
	},
	// a heavy backfield
	{
		money: { qb: 0.6, rb: 1.7, wr: 0.5, te: 1.9, ol: 1.3 },
		parts: { rb: ['abs', 'hips'], te: ['abs', 'pecs'] },
		style: 'power',
		stars: [2, 5],
		talent: -0.3
	},
	// nobody stands out
	{
		money: { qb: 0.7, rb: 1, wr: 1, te: 1.5, ol: 1.2 },
		parts: { qb: ['eyes'], te: ['hands'] },
		style: 'smart',
		stars: [],
		talent: 0.7
	}
];

/** How much more often a play is called when it's for one of the plan's stars. */
const callsFor = ({ stars }: Plan) => {
	// one receiver has to be looked for, where a back gets the ball anyway
	const more = stars.length === 1 && stars[0] > 2 ? 6 : 2.5;
	return (star: number | undefined) => (stars.includes(star!) ? more : 1);
};

export function planOf(team: string, seed: number) {
	const random = randomFromText(`${seed}|${team}|plan`);
	const { offense } = tendenciesOf(team);
	const suits = (p: Plan) => (offense[0] === p.style ? 4 : offense.includes(p.style) ? 2.5 : 1);
	const [plan] = drawWeighted(PLANS, 1, suits, random);
	const money = Object.fromEntries(
		Object.entries(plan.money).map(([group, much]) => [group, much * (0.8 + random() * 0.4)])
	) as Plan['money'];
	return { ...plan, money, calls: callsFor(plan) };
}
