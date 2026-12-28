// The world: one league at the top, three below it, and nine more that feed those.

import type { TeamSize } from '../parts.js';

export interface League {
	name: string;
	/** 0 is the lowest. Players see them as Tier III, II and I. */
	tier: Tier;
	/** The league its winner may move up to. */
	above: LeagueId | null;
	/** Who is in it when a career starts. */
	teams: readonly string[];
}
export type Tier = 0 | 1 | 2;

export const LEAGUES = {
	inv: {
		name: 'The Invitational',
		tier: 2,
		above: null,
		teams: [
			'New York',
			'Mexico City',
			'Rio de Janeiro',
			'London',
			'Moscow',
			'Cairo',
			'Tokyo',
			'Delhi',
			'Jakarta'
		]
	},
	pam: {
		name: 'The Pan-America League',
		tier: 1,
		above: 'inv',
		teams: [
			'Los Angeles',
			'San Francisco',
			'Chicago',
			'Boston',
			'Toronto',
			'Atlanta',
			'Dallas',
			'São Paulo',
			'Buenos Aires'
		]
	},
	owc: {
		name: 'The Old World Conference',
		tier: 1,
		above: 'inv',
		teams: [
			'Paris',
			'Madrid',
			'Barcelona',
			'Berlin',
			'Milan',
			'Rome',
			'Istanbul',
			'Tehran',
			'Riyadh',
			'Dubai',
			'Lagos',
			'Johannesburg'
		]
	},
	lfc: {
		name: 'The League of Friendship and Cooperation',
		tier: 1,
		above: 'inv',
		teams: [
			'Beijing',
			'Shanghai',
			'Hong Kong',
			'Seoul',
			'Manila',
			'Bangkok',
			'Singapore',
			'Sydney',
			'Mumbai',
			'Karachi'
		]
	},
	fro: {
		name: 'Frontier Conference',
		tier: 0,
		above: 'pam',
		teams: [
			'Seattle',
			'Portland',
			'Vancouver',
			'Anchorage',
			'Salt Lake City',
			'Denver',
			'Las Vegas',
			'Phoenix',
			'Honolulu'
		]
	},
	gr8: {
		name: 'The Great Eight',
		tier: 0,
		above: 'pam',
		teams: [
			'Philadelphia',
			'Montreal',
			'Detroit',
			'Cleveland',
			'Minneapolis',
			'Washington',
			'Kansas City',
			'Charlotte',
			'Nashville'
		]
	},
	cre: {
		name: 'Crescent Conference',
		tier: 0,
		above: 'pam',
		teams: [
			'Miami',
			'Monterrey',
			'Guadalajara',
			'New Orleans',
			'Havana',
			'Kingston',
			'Santo Domingo',
			'Houston'
		]
	},
	otr: {
		name: 'Liga del Otro Fútbol',
		tier: 0,
		above: 'pam',
		teams: [
			'Bogotá',
			'Lima',
			'Caracas',
			'Santiago',
			'Brasília',
			'Fortaleza',
			'Guatemala',
			'Panama City',
			'Costa Rica'
		]
	},
	cce: {
		name: 'The Concert of Europe',
		tier: 0,
		above: 'owc',
		teams: [
			'Manchester',
			'Dublin',
			'Glasgow',
			'Amsterdam',
			'Lisbon',
			'Munich',
			'Vienna',
			'Prague',
			'Warsaw',
			'Kyiv',
			'Stockholm',
			'Copenhagen'
		]
	},
	slk: {
		name: 'The Silk Road',
		tier: 0,
		above: 'owc',
		teams: [
			'St. Petersburg',
			'Athens',
			'Yerevan',
			'Tel Aviv',
			'Baghdad',
			'Qatar',
			'Tashkent',
			'Kabul'
		]
	},
	exc: {
		name: 'Le Championnat d’Excellence',
		tier: 0,
		above: 'owc',
		teams: [
			'Casablanca',
			'Algiers',
			'Alexandria',
			'Abidjan',
			'Kinshasa',
			'Madagascar',
			'Addis Ababa',
			'Nairobi'
		]
	},
	epf: {
		name: 'Eastern Premier Football',
		tier: 0,
		above: 'lfc',
		teams: ['Osaka', 'Busan', 'Pyongyang', 'Taipei', 'Guangzhou', 'Chengdu', 'Chongqing', 'Wuhan']
	},
	ind: {
		name: 'Indo-Pacific League',
		tier: 0,
		above: 'lfc',
		teams: [
			'Bangalore',
			'Chennai',
			'Kolkata',
			'Dhaka',
			'Kathmandu',
			'Ho Chi Minh City',
			'Hanoi',
			'Kuala Lumpur',
			'Surabaya',
			'Melbourne',
			'Auckland',
			'Fiji'
		]
	}
} as const satisfies Record<
	string,
	{ name: string; tier: Tier; above: string | null; teams: readonly string[] }
>;
export type LeagueId = keyof typeof LEAGUES;
export const LEAGUE_IDS = Object.keys(LEAGUES) as LeagueId[];

/** Where a team in one of the bigger leagues drops back to. */
export const HOME_LEAGUE: Record<string, LeagueId> = {
	'Los Angeles': 'fro',
	'San Francisco': 'fro',
	Chicago: 'gr8',
	Boston: 'gr8',
	Toronto: 'gr8',
	Atlanta: 'cre',
	Dallas: 'cre',
	'São Paulo': 'otr',
	'Buenos Aires': 'otr',
	Paris: 'cce',
	Madrid: 'cce',
	Barcelona: 'cce',
	Berlin: 'cce',
	Milan: 'cce',
	Rome: 'cce',
	Istanbul: 'slk',
	Tehran: 'slk',
	Riyadh: 'slk',
	Dubai: 'slk',
	Lagos: 'exc',
	Johannesburg: 'exc',
	Beijing: 'epf',
	Shanghai: 'epf',
	'Hong Kong': 'epf',
	Seoul: 'epf',
	Manila: 'ind',
	Bangkok: 'ind',
	Singapore: 'ind',
	Sydney: 'ind',
	Mumbai: 'ind',
	Karachi: 'ind',
	'New York': 'gr8',
	'Mexico City': 'cre',
	'Rio de Janeiro': 'otr',
	London: 'cce',
	Moscow: 'slk',
	Cairo: 'exc',
	Tokyo: 'epf',
	Delhi: 'ind',
	Jakarta: 'ind'
};

/** The champion of the top league plays three of them for the Solar System Cup. */
export const PLANETS: readonly string[] = [
	'Mercury',
	'Venus',
	'Mars',
	'Jupiter',
	'Saturn',
	'Uranus',
	'Neptune',
	'Pluto'
];

export const TIER_NAMES = ['III', 'II', 'I'] as const;

/** What a team of nine may cost a season, in millions, by tier. */
const CAPS = [50, 200, 1000];

export function capOf(tier: Tier, size: TeamSize): number {
	return Math.round(((CAPS[tier] * size) / 9) * 10) / 10;
}

export function league(id: LeagueId): League {
	return LEAGUES[id];
}

/** The leagues that send teams up to this one. */
export function feedersOf(id: LeagueId): LeagueId[] {
	return LEAGUE_IDS.filter((k) => LEAGUES[k].above === id);
}

/** A league's name inside a sentence. */
export function inLeague(id: LeagueId): string {
	const { name } = LEAGUES[id];
	return (/^(The|Le|Liga|Eastern)/.test(name) ? '' : 'the ') + name;
}

/** Every team there is. Saved seasons refer to teams by their place in this list, so only ever add to its end. */
export const ALL_TEAMS: readonly string[] = [
	...new Set(LEAGUE_IDS.flatMap((id): readonly string[] => LEAGUES[id].teams)),
	...PLANETS
];
