// What each team is like: how it plays, and the rules its playbook is made by.

export type OffenseStyle =
	| 'power'
	| 'speed'
	| 'air'
	| 'short'
	| 'screen'
	| 'option'
	| 'trick'
	| 'odd'
	| 'star'
	| 'smart'
	| 'cross'
	| 'mid';
export type DefenseStyle = 'man' | 'zone' | 'cover' | 'blitz' | 'run';

/** Formations and plays go by their keys in the library here, which stay the same when a name changes. */
export interface Tendencies {
	/** What the team leans to, the main thing first. */
	offense: OffenseStyle[];
	defense: DefenseStyle;
	/** How many formations of each, and plays in each. */
	formations?: number;
	plays?: number;
	defenses?: number;
	defensePlays?: number;
	/** Formations it keeps to, and ones it likes. */
	only?: string[];
	onlyDefense?: string[];
	likes?: string[];
	/** Weights on kinds of play, in place of the style's. */
	kinds?: Record<string, number>;
	defenseKinds?: Record<string, number>;
	/** Whose plays it wants, by number. */
	stars?: number[];
	/** Everything goes to one man, picked for each career. */
	oneStar?: boolean;
	/** Plays always in the book, as formation/play. */
	must?: string[];
	mustDefense?: string[];
	/** One idea, drawn up from many formations. */
	oneConcept?: boolean;
	/** Likes plays where more than one man may throw. */
	throwers?: boolean;
	/** Gives everybody the ball. */
	spreadsBall?: boolean;
	/** Keeps to plays that ask little of its Brains. */
	simple?: boolean;
	/** Every defense has some of this in it. */
	onlyKind?: string;
	/** How many points a game better its lineup is, to make up for a way of playing that wins less. It can go by tier. */
	talent?: number | readonly number[];
}

const TEAMS: Record<string, Tendencies> = {
	'New York': { offense: ['short'], defense: 'man', kinds: { quick: 2.5, in: 0.3 }, stars: [3, 4] },
	Moscow: {
		offense: ['power'],
		defense: 'run',
		only: [
			'Heavy',
			'I form',
			'Deep line',
			'Unbalanced',
			'Twin backs',
			'Tight toss',
			'Full house',
			'Wing T',
			'Offset I'
		],
		formations: 4,
		kinds: { in: 4, out: 0.5, deep: 0.1 },
		talent: 2
	},
	Tokyo: {
		offense: ['smart'],
		defense: 'zone',
		formations: 9,
		plays: 4,
		defenses: 7,
		defensePlays: 4,
		talent: 2
	},
	'Rio de Janeiro': { offense: ['trick'], defense: 'cover', kinds: { trick: 4, option: 1.5 } },
	Chicago: { offense: ['power'], defense: 'run', likes: ['Heavy', 'I form', 'Deep line'] },
	'San Francisco': { offense: ['short'], defense: 'zone', kinds: { quick: 2, cross: 1.6 } },
	Atlanta: { offense: ['speed'], defense: 'man', kinds: { out: 2.5, deep: 2.5 } },
	'Buenos Aires': { offense: ['smart'], defense: 'man', defenseKinds: { man: 6, zone: 0 } },
	Detroit: {
		offense: ['power'],
		defense: 'blitz',
		defenseKinds: { 'blitz,zone': 4 },
		likes: ['Pro', 'Twins right']
	},
	'Kansas City': {
		offense: ['mid'],
		defense: 'zone',
		kinds: { mid: 2.5, qbrun: 2.5, option: 1.5, deep: 1.5, in: 0.3 },
		talent: 2
	},
	Seattle: { offense: ['smart'], defense: 'man' },
	Portland: {
		offense: ['odd'],
		defense: 'cover',
		only: [
			'Unbalanced',
			'Gate',
			'QB wide',
			'Screen',
			'Twins left',
			'Double double',
			'Wide line',
			'Tower',
			'Nub trips'
		],
		formations: 5,
		talent: 3
	},
	Vancouver: { offense: ['screen'], defense: 'zone', kinds: { screen: 3, cross: 3, deep: 0 } },
	Anchorage: {
		offense: ['power'],
		defense: 'run',
		only: ['Heavy', 'I form', 'Deep line', 'Unbalanced', 'Pro', 'Wing T', 'Barge', 'Condensed'],
		formations: 4,
		kinds: { in: 4 },
		talent: -2
	},
	Phoenix: { offense: ['option'], defense: 'man', kinds: { deep: 0.3, mid: 0.4 } },
	'Salt Lake City': { offense: ['smart'], defense: 'zone', defenseKinds: { zone: 6, blitz: 0 } },
	Denver: { offense: ['air'], defense: 'zone', kinds: { pa: 4, deep: 3 } },
	'Las Vegas': { offense: ['trick'], defense: 'blitz', kinds: { trick: 4, deep: 3 }, talent: 3 },
	Honolulu: { offense: ['power'], defense: 'run', likes: ['Unbalanced', 'Heavy'] },
	Kingston: { offense: ['speed'], defense: 'man', kinds: { out: 4, deep: 4, in: 0 } },
	'New Orleans': { offense: ['air'], defense: 'cover', kinds: { deep: 5 } },
	Monterrey: { offense: ['smart'], defense: 'zone', formations: 6 },
	'Santo Domingo': {
		offense: ['trick'],
		defense: 'zone',
		throwers: true,
		only: [
			'Tricks',
			'QB wide',
			'Fake reverse',
			'Double double',
			'Screen',
			'Gate',
			'Option',
			'Fly',
			'Pony'
		],
		formations: 5
	},
	Houston: {
		offense: ['air'],
		defense: 'man',
		only: [
			'Empty',
			'Spread',
			'Double double',
			'Trips right',
			'Trips left',
			'Double slot',
			'Empty bunch',
			'Wide trips',
			'Quads right'
		],
		formations: 4,
		kinds: { in: 0, out: 0.2, qbrun: 0, option: 0 }
	},
	Bogotá: {
		offense: ['smart'],
		defense: 'man',
		formations: 1,
		plays: 9,
		only: [
			'Pro',
			'Twins right',
			'I form',
			'Spread',
			'Option',
			'F1 option',
			'Tight toss',
			'Trips left',
			'Ace',
			'Pistol wing',
			'Split gun',
			'Wing T'
		]
	},
	Santiago: {
		offense: ['power'],
		defense: 'cover',
		onlyDefense: ['Drop eight', 'Zones', 'Pass it off', 'Quarters'],
		defenseKinds: { cover: 6 }
	},
	Fortaleza: { offense: ['trick'], defense: 'cover', kinds: { trick: 5 } },
	Milan: {
		offense: ['power'],
		defense: 'zone',
		kinds: { in: 3, quick: 1.5, trick: 0, deep: 0.3 },
		defenses: 5
	},
	Barcelona: {
		offense: ['short'],
		defense: 'zone',
		kinds: { quick: 5, screen: 2, cross: 2, deep: 0, in: 0.1, out: 0.1, trick: 0, qbrun: 0 },
		spreadsBall: true
	},
	Dubai: { offense: ['star'], defense: 'man', stars: [1, 2, 4], formations: 3 },
	Lagos: {
		offense: ['speed'],
		defense: 'man',
		formations: 2,
		plays: 5,
		defenses: 2,
		defensePlays: 5,
		simple: true,
		talent: 5
	},
	Amsterdam: { offense: ['smart'], defense: 'zone', spreadsBall: true, formations: 6 },
	Glasgow: { offense: ['power'], defense: 'blitz', defenseKinds: { blitz: 6 } },
	Munich: { offense: ['smart'], defense: 'zone', kinds: { trick: 0, option: 0.3 } },
	Kabul: {
		offense: ['speed'],
		defense: 'run',
		mustDefense: ['Five up front/Give ground, then swarm', 'Five up front/Goal line']
	},
	Yerevan: { offense: ['short'], defense: 'cover', defenseKinds: { disguise: 6 } },
	Qatar: { offense: ['star'], defense: 'zone', oneStar: true },
	Nairobi: { offense: ['air'], defense: 'man', kinds: { deep: 6 } },
	Madagascar: {
		offense: ['odd'],
		defense: 'zone',
		only: ['Islands', 'The ring', 'Long tail'],
		formations: 3,
		plays: 9
	},
	Kinshasa: {
		offense: ['power'],
		defense: 'run',
		stars: [2],
		kinds: { in: 4, out: 2 },
		talent: -3
	},
	Beijing: { offense: ['power'], defense: 'zone', kinds: { in: 4, trick: 0, deep: 0.3 } },
	Seoul: { offense: ['short'], defense: 'man', kinds: { quick: 4 } },
	Karachi: { offense: ['air'], defense: 'blitz', kinds: { deep: 4 } },
	Sydney: {
		offense: ['option'],
		defense: 'man',
		only: [
			'Option',
			'F1 option',
			'I form',
			'Fake reverse',
			'Twin backs',
			'Flexbone',
			'Pistol wing',
			'Split gun'
		],
		formations: 4,
		kinds: { option: 6 }
	},
	Osaka: { offense: ['short'], defense: 'zone', oneConcept: true, talent: 6 },
	Chongqing: { offense: ['smart'], defense: 'blitz', onlyKind: 'blitz' },
	Pyongyang: {
		offense: ['power'],
		defense: 'run',
		only: ['The wall'],
		formations: 1,
		plays: 9,
		talent: [0, 6, 6]
	},
	Fiji: { offense: ['trick'], defense: 'cover', kinds: { trick: 5, out: 2 } },
	Hanoi: {
		offense: ['short'],
		defense: 'cover',
		mustDefense: ['Drop eight/Empty middle, then not'],
		defenseKinds: { cover: 3, disguise: 4 }
	},
	Bangalore: { offense: ['smart'], defense: 'zone', formations: 9, plays: 9 },
	Auckland: { offense: ['power'], defense: 'run', kinds: { in: 4 } },
	'Mexico City': { offense: ['speed', 'screen'], defense: 'zone', talent: 2 },
	London: { offense: ['smart', 'air'], defense: 'zone' },
	Cairo: { offense: ['power', 'star'], defense: 'run' },
	Delhi: { offense: ['short', 'trick'], defense: 'blitz', kinds: { cross: 2 } },
	Jakarta: { offense: ['screen', 'speed'], defense: 'cover', kinds: { mid: 1.6 } },
	'Los Angeles': { offense: ['air', 'star'], defense: 'cover' },
	Boston: { offense: ['short', 'smart'], defense: 'zone', talent: -2 },
	Toronto: { offense: ['smart', 'screen'], defense: 'zone' },
	Dallas: { offense: ['air', 'power'], defense: 'blitz' },
	'São Paulo': { offense: ['smart', 'speed'], defense: 'man', formations: 6 },
	Paris: { offense: ['short', 'trick'], defense: 'cover', talent: 2 },
	Madrid: { offense: ['star', 'air'], defense: 'zone', stars: [3, 4] },
	Berlin: { offense: ['odd', 'option'], defense: 'blitz' },
	Rome: { offense: ['power'], defense: 'run', likes: ['Deep line', 'Heavy'] },
	Istanbul: { offense: ['option', 'smart'], defense: 'man' },
	Tehran: { offense: ['smart', 'trick'], defense: 'cover', kinds: { pa: 2.2 } },
	Riyadh: { offense: ['air', 'star'], defense: 'man' },
	Johannesburg: { offense: ['power', 'speed'], defense: 'run' },
	Shanghai: { offense: ['air', 'smart'], defense: 'blitz' },
	'Hong Kong': {
		offense: ['short', 'speed'],
		defense: 'man',
		likes: ['Bunch', 'Tight toss'],
		talent: 2
	},
	Manila: { offense: ['speed', 'trick'], defense: 'cover' },
	Bangkok: { offense: ['screen', 'trick'], defense: 'blitz' },
	Singapore: { offense: ['short'], defense: 'zone', kinds: { trick: 0, option: 0.2 } },
	Mumbai: { offense: ['trick', 'short'], defense: 'man', kinds: { pa: 2 } },
	Philadelphia: {
		offense: ['power', 'option'],
		defense: 'blitz',
		kinds: { qbrun: 2.5 },
		must: ['Tight toss/QB sneak']
	},
	Montreal: { offense: ['screen', 'trick'], defense: 'zone' },
	Cleveland: { offense: ['power'], defense: 'run' },
	Minneapolis: { offense: ['air'], defense: 'cover' },
	Washington: { offense: ['smart', 'power'], defense: 'man', formations: 6 },
	Charlotte: { offense: ['speed', 'short'], defense: 'zone' },
	Nashville: { offense: ['power', 'screen'], defense: 'run', formations: 3 },
	Miami: { offense: ['speed', 'air'], defense: 'man', talent: -3 },
	Guadalajara: { offense: ['short', 'star'], defense: 'man', stars: [3, 4, 2] },
	Havana: { offense: ['trick', 'screen'], defense: 'zone', talent: -2 },
	Lima: { offense: ['smart', 'short'], defense: 'cover' },
	Caracas: { offense: ['air', 'trick'], defense: 'blitz' },
	Brasília: {
		offense: ['odd', 'smart'],
		defense: 'zone',
		likes: ['Double double', 'Unbalanced', 'Gate'],
		talent: 2
	},
	Guatemala: { offense: ['speed', 'power'], defense: 'run' },
	'Panama City': { offense: ['option', 'short'], defense: 'zone' },
	'Costa Rica': { offense: ['screen', 'short'], defense: 'cover' },
	Manchester: { offense: ['power', 'short'], defense: 'blitz', talent: 2 },
	Dublin: { offense: ['trick', 'option'], defense: 'blitz' },
	Lisbon: { offense: ['air', 'short'], defense: 'cover', talent: -2 },
	Vienna: { offense: ['smart', 'short'], defense: 'zone', kinds: { cross: 1.8, mid: 1.8 } },
	Prague: { offense: ['odd', 'trick'], defense: 'cover' },
	Warsaw: { offense: ['power', 'smart'], defense: 'run' },
	Kyiv: { offense: ['option', 'speed'], defense: 'blitz', talent: -2 },
	Stockholm: { offense: ['short', 'air'], defense: 'zone', formations: 3, talent: 2 },
	Copenhagen: { offense: ['screen', 'smart'], defense: 'zone' },
	'St. Petersburg': { offense: ['smart', 'trick'], defense: 'cover' },
	Athens: { offense: ['smart', 'air'], defense: 'man' },
	'Tel Aviv': { offense: ['short', 'star'], defense: 'blitz' },
	Baghdad: {
		offense: ['speed', 'smart'],
		defense: 'run',
		likes: ['Twin backs', 'Fake reverse'],
		talent: -2
	},
	Tashkent: { offense: ['cross'], defense: 'zone', kinds: { cross: 4, mid: 2 }, talent: 2 },
	Casablanca: { offense: ['air', 'star'], defense: 'man', stars: [4] },
	Algiers: { offense: ['power', 'speed'], defense: 'blitz' },
	Alexandria: { offense: ['air', 'smart'], defense: 'cover', formations: 6 },
	Abidjan: { offense: ['speed', 'option'], defense: 'man' },
	'Addis Ababa': { offense: ['short', 'speed'], defense: 'cover' },
	Busan: { offense: ['speed', 'short'], defense: 'zone' },
	Taipei: { offense: ['short', 'odd'], defense: 'man', likes: ['Bunch', 'Empty'] },
	Guangzhou: { offense: ['screen', 'speed'], defense: 'blitz' },
	Chengdu: { offense: ['power', 'screen'], defense: 'cover' },
	Wuhan: { offense: ['option', 'cross'], defense: 'zone' },
	Chennai: { offense: ['short', 'power'], defense: 'zone', formations: 3 },
	Kolkata: { offense: ['trick', 'smart'], defense: 'man' },
	Dhaka: { offense: ['speed', 'screen'], defense: 'blitz', likes: ['Bunch', 'Screen'], talent: -2 },
	Kathmandu: { offense: ['power', 'odd'], defense: 'run', likes: ['Deep line', 'Unbalanced'] },
	'Ho Chi Minh City': { offense: ['speed', 'trick'], defense: 'blitz' },
	'Kuala Lumpur': {
		offense: ['air', 'short'],
		defense: 'zone',
		likes: ['Twin backs', 'Twins right', 'Double double']
	},
	Surabaya: { offense: ['power', 'speed'], defense: 'blitz' },
	Melbourne: { offense: ['short', 'smart'], defense: 'man', formations: 6 },
	Mercury: { offense: ['speed'], defense: 'man' },
	Venus: { offense: ['star', 'short'], defense: 'cover' },
	Mars: { offense: ['power'], defense: 'blitz' },
	Jupiter: { offense: ['power', 'air'], defense: 'run' },
	Saturn: { offense: ['odd', 'trick'], defense: 'zone' },
	Uranus: { offense: ['trick', 'screen'], defense: 'cover' },
	Neptune: { offense: ['air', 'smart'], defense: 'zone' },
	Pluto: { offense: ['smart', 'option'], defense: 'man' }
};

export function tendenciesOf(team: string): Tendencies {
	return TEAMS[team];
}

/** How many points a game better than most its lineup and its play calling have to be in a tier. */
export function talentOf(team: string, tier: number): number {
	const { talent = 0 } = tendenciesOf(team);
	return typeof talent === 'number' ? talent : talent[tier];
}

type Leaning = { formations: Record<string, number>; kinds: Record<string, number> };

/** How much each style likes a formation, and a kind of play. */
export const OFFENSE_STYLES: Record<OffenseStyle, Leaning> = {
	power: {
		formations: {
			Heavy: 4,
			'I form': 4,
			'Twins right': 2,
			Pro: 2.5,
			Unbalanced: 3,
			'Tight toss': 2,
			'Twin backs': 3,
			'Deep line': 3,
			'Full house': 3.5,
			'Wing T': 3.5,
			'Offset I': 3,
			Barge: 3,
			Ace: 2,
			Condensed: 2
		},
		kinds: {
			in: 4,
			out: 2,
			pa: 1.4,
			draw: 0.8,
			qbrun: 1,
			quick: 0.7,
			mid: 0.5,
			cross: 0.4,
			screen: 0.4,
			deep: 0.4,
			option: 0.4,
			trick: 0.15
		}
	},
	speed: {
		formations: {
			'Tight toss': 4,
			'F1 option': 3,
			Option: 2,
			Spread: 2,
			'Double double': 2.5,
			'Fake reverse': 3,
			'Trips right': 2.5,
			'Twin backs': 1.5,
			Fly: 4,
			Flexbone: 2.5,
			Pony: 2.5,
			'Pistol wing': 2,
			'Wide bunch': 2,
			'Wide line': 2
		},
		kinds: {
			out: 4,
			deep: 2.4,
			screen: 1.4,
			option: 1.2,
			qbrun: 1,
			quick: 1,
			pa: 1,
			cross: 0.8,
			trick: 0.6,
			mid: 0.5,
			in: 0.4,
			draw: 0.5
		}
	},
	air: {
		formations: {
			Empty: 4,
			Spread: 3.5,
			'Trips right': 3,
			'Trips left': 3,
			Bunch: 2,
			'Double double': 3,
			'Twins left': 2,
			Pro: 1.5,
			'Double slot': 3.5,
			'Wide trips': 3,
			'Empty bunch': 3,
			'Quads right': 2.5,
			Stacks: 2.5,
			Ace: 1.5
		},
		kinds: {
			deep: 4,
			mid: 2.2,
			pa: 2,
			cross: 1.2,
			quick: 0.9,
			draw: 0.7,
			screen: 0.6,
			trick: 0.3,
			in: 0.35,
			out: 0.3,
			qbrun: 0.2,
			option: 0.1
		}
	},
	short: {
		formations: {
			Spread: 4,
			Empty: 3,
			Bunch: 4,
			'Trips left': 3,
			'Trips right': 3,
			'Twins left': 2.5,
			'F1 option': 1.5,
			Stacks: 3.5,
			'Empty bunch': 3,
			'Stack right': 3,
			'Wide bunch': 2.5,
			'Double slot': 2.5,
			Tower: 2
		},
		kinds: {
			quick: 4,
			cross: 2,
			mid: 1.8,
			screen: 1.2,
			pa: 0.8,
			draw: 0.8,
			out: 0.5,
			in: 0.4,
			deep: 0.4,
			qbrun: 0.2,
			option: 0.2,
			trick: 0.15
		}
	},
	screen: {
		formations: {
			Screen: 5,
			'Trips right': 3,
			Bunch: 3,
			Spread: 2,
			'Trips left': 3,
			'Fake reverse': 1.5,
			Unbalanced: 1.5,
			Tower: 3.5,
			'Wide bunch': 3.5,
			'Quads right': 3,
			'Stack right': 2.5,
			'Split gun': 2
		},
		kinds: {
			screen: 4,
			quick: 2,
			cross: 1.6,
			out: 1.4,
			draw: 1,
			mid: 1,
			pa: 0.7,
			in: 0.5,
			deep: 0.4,
			trick: 0.4,
			qbrun: 0.3,
			option: 0.3
		}
	},
	option: {
		formations: {
			Option: 6,
			'F1 option': 6,
			'I form': 2.5,
			'Twin backs': 2,
			'Fake reverse': 2,
			Pro: 1,
			Flexbone: 6,
			'Pistol wing': 4,
			'Split gun': 3,
			Pony: 3,
			'Full house': 2
		},
		kinds: {
			option: 4,
			qbrun: 2.4,
			in: 1.6,
			out: 1.8,
			pa: 1.2,
			trick: 0.5,
			draw: 0.6,
			quick: 0.5,
			mid: 0.4,
			cross: 0.3,
			screen: 0.4,
			deep: 0.4
		}
	},
	trick: {
		formations: {
			Tricks: 5,
			'Fake reverse': 4,
			'QB wide': 3,
			Gate: 2,
			'Double double': 2.5,
			Screen: 1.5,
			Option: 1,
			Fly: 3.5,
			Pony: 2.5,
			Tower: 2.5,
			'Nub trips': 2,
			'Wide line': 1.5
		},
		kinds: {
			trick: 4,
			out: 1.2,
			pa: 1.5,
			option: 0.8,
			deep: 0.8,
			screen: 0.8,
			quick: 0.7,
			cross: 0.6,
			mid: 0.6,
			in: 0.4,
			draw: 0.4,
			qbrun: 0.4
		}
	},
	odd: {
		formations: {
			Unbalanced: 4,
			Gate: 4,
			'QB wide': 4,
			'Deep line': 3,
			Screen: 3,
			'Twins left': 3,
			'Double double': 2,
			'Wide line': 4,
			Tower: 3.5,
			'Quads right': 3,
			'Nub trips': 3,
			Barge: 2.5,
			Condensed: 2.5
		},
		kinds: {
			trick: 1.5,
			out: 1.2,
			in: 1,
			qbrun: 1.2,
			quick: 1,
			mid: 1,
			deep: 0.8,
			screen: 1,
			pa: 1,
			cross: 0.8,
			option: 0.8,
			draw: 0.8
		}
	},
	star: {
		formations: {
			Spread: 2.5,
			Pro: 2.5,
			'Trips right': 2,
			'Trips left': 2,
			'I form': 1.5,
			'Twins right': 2,
			'Fake reverse': 1.5,
			'F1 option': 1.5,
			'Pistol wing': 2,
			'Split gun': 2,
			Ace: 2,
			Barge: 1.5,
			'Wide trips': 1.5
		},
		kinds: {
			deep: 1.6,
			quick: 1.4,
			out: 1.4,
			mid: 1.4,
			cross: 1.2,
			pa: 1.2,
			in: 1,
			screen: 1,
			draw: 0.6,
			qbrun: 0.8,
			option: 0.6,
			trick: 0.5
		}
	},
	smart: {
		formations: {
			Pro: 3,
			'Trips right': 2,
			Bunch: 2,
			Spread: 2,
			'Twins right': 2.5,
			'I form': 2,
			'Trips left': 2,
			'Twin backs': 1.5,
			'Tight toss': 1.5,
			'Twins left': 1.5,
			Empty: 1.2,
			Ace: 2.5,
			'Offset I': 2,
			Condensed: 2,
			'Split gun': 2,
			'Stack right': 1.5,
			'Wing T': 1.5,
			'Nub trips': 1.5
		},
		kinds: {
			in: 1,
			out: 1,
			draw: 0.8,
			quick: 1.2,
			mid: 1.3,
			deep: 1,
			cross: 1.2,
			screen: 1,
			pa: 1.4,
			qbrun: 0.4,
			option: 0.5,
			trick: 0.3
		}
	},
	cross: {
		formations: {
			'Trips right': 3,
			Empty: 2.5,
			'Twins right': 2.5,
			'Trips left': 2.5,
			Bunch: 3,
			Heavy: 1,
			'Double double': 2,
			Spread: 2,
			Stacks: 3,
			'Stack right': 2.5,
			Condensed: 2.5,
			'Double slot': 2
		},
		kinds: {
			cross: 4,
			mid: 1.8,
			quick: 1.2,
			pa: 1,
			out: 0.7,
			in: 0.7,
			draw: 0.6,
			screen: 0.6,
			deep: 0.6,
			trick: 0.2,
			qbrun: 0.2,
			option: 0.2
		}
	},
	mid: {
		formations: {
			Spread: 3,
			'Trips right': 2.5,
			Option: 2.5,
			'Twins right': 2,
			Pro: 2,
			'Trips left': 2,
			'Nub trips': 2.5,
			'Wide trips': 2,
			'Pistol wing': 2,
			Pony: 1.5
		},
		kinds: {
			mid: 3,
			deep: 1.2,
			cross: 1.2,
			pa: 1.4,
			quick: 0.8,
			qbrun: 1,
			draw: 0.8,
			out: 0.4,
			in: 0.4,
			screen: 0.5,
			option: 0.8,
			trick: 0.3
		}
	}
};

export const DEFENSE_STYLES: Record<DefenseStyle, Leaning> = {
	man: {
		formations: {
			'Pass it off': 5,
			Stacked: 3,
			'Crowd the line': 2,
			'Five up front': 1.5,
			Lopsided: 1,
			Press: 5,
			'Wide nine': 2,
			Quarters: 1
		},
		kinds: { man: 4, run: 1.2, blitz: 1, cover: 0.8, disguise: 0.8, zone: 0.3 }
	},
	zone: {
		formations: {
			Zones: 6,
			Stacked: 2,
			'Drop eight': 2,
			'Pass it off': 1,
			Lopsided: 1.5,
			'Five up front': 1.5,
			Quarters: 5,
			Amoeba: 1.5,
			'Wide nine': 1.5
		},
		kinds: { zone: 4, cover: 1.2, run: 1, disguise: 1, blitz: 0.7, man: 0.4 }
	},
	cover: {
		formations: {
			'Drop eight': 6,
			Zones: 3,
			'Pass it off': 3,
			Stacked: 1,
			'Crowd the line': 0.8,
			Quarters: 5,
			Press: 1.5
		},
		kinds: { cover: 4, zone: 1.4, disguise: 1.4, man: 1.1, run: 0.6, blitz: 0.25 }
	},
	blitz: {
		formations: {
			'Crowd the line': 6,
			Lopsided: 5,
			Stacked: 2,
			'Five up front': 1.5,
			Zones: 1.2,
			Amoeba: 6,
			'Wide nine': 3,
			Press: 1.5
		},
		kinds: { blitz: 4, man: 0.9, run: 1, disguise: 1, zone: 0.6, cover: 0.3 }
	},
	run: {
		formations: {
			'Five up front': 6,
			Stacked: 4,
			Lopsided: 2,
			'Crowd the line': 1.5,
			Zones: 0.8,
			'Wide nine': 3,
			Amoeba: 1.5,
			Press: 1.5
		},
		kinds: { run: 4, man: 1, blitz: 1, zone: 0.8, disguise: 0.5, cover: 0.35 }
	}
};
