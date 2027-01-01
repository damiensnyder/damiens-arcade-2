// What a play leaves behind: where everyone was, and what happened. Players are numbers into `men`.

import type { PlayerId } from './play.js';

export type Outcome =
	| 'td'
	| 'tackle'
	| 'sack'
	| 'incomplete'
	| 'interception'
	| 'fumble'
	| 'out_of_bounds'
	| 'time'
	| 'safety'
	/** Downed in the end zone where he took it from the other team. */
	| 'touchback';

type At = { x: number; y: number };

export type SnapEvent = { t: number } & (
	| ({ type: 'handoff'; from: number; to: number } & At)
	| { type: 'fake'; from: number; to: number }
	| ({ type: 'pitch'; from: number; to: number; flight: number } & At)
	| ({
			type: 'throw';
			from: number;
			to: number;
			flight: number;
			open: boolean;
			lob: boolean;
			pressured: boolean;
			/** To his hot route. */
			hot?: true;
			/** Yards from where it was meant to go. */
			off: number;
			/** Defenders near where it comes down. */
			crowd: number;
	  } & At)
	| ({ type: 'catch' | 'caught pitch'; by: number } & At)
	| { type: 'contested'; winner: number; loser: number }
	| ({
			type: 'incomplete';
			why:
				| 'out of bounds'
				| 'nobody there'
				| 'broken up'
				| 'batted down'
				| 'dropped'
				| 'knocked loose';
			by?: number;
	  } & At)
	| ({ type: 'interception'; by: number; tipped?: true } & At)
	/** Knocked out of his hands, or a backward pass nobody caught. */
	| ({ type: 'fumble'; carrier: number; by?: number; why?: string } & At)
	/** Somebody has a ball that was on the ground. */
	| ({ type: 'recovery'; by: number; falls?: true } & At)
	| { type: 'engage' | 'climb' | 'chip'; blocker: number; defender: number }
	| { type: 'shed' | 'slip'; defender: number; blockers: number[] }
	| { type: 'broken_tackle' | 'fight'; carrier: number; by: number[] }
	| ({ type: 'tackle' | 'sack'; carrier: number; by: number[] } & At)
	/** On the ground, from the tackle that jarred the ball loose or because he fell on it. */
	| { type: 'down'; who: number[]; until: number }
	| { type: 'scramble'; who: number; why?: 'pressure' | 'lane' }
	/** Left the path he was given. */
	| ({ type: 'cut'; who: number } & At)
	| { type: 'read'; who: number; result: boolean }
	| { type: 'touchdown'; by: number }
	| ({ type: 'safety' | 'out_of_bounds'; carrier: number } & At)
	| ({ type: 'time'; carrier: number; sack: boolean } & At)
);

export interface SnapResult {
	men: { side: 'O' | 'D'; id: PlayerId }[];
	/** x, y of each man, then x, y and height of the ball (null: nowhere, or on somebody), every tenth of a second. */
	frames: (number | null)[][];
	/** Who has the ball in each frame. */
	holders: (number | null)[];
	events: SnapEvent[];
	outcome: Outcome;
	/** Gained. */
	yards: number;
	/** The line of scrimmage. The goal line is 0. */
	los: number;
	/** Who came away with it, after an interception or a lost fumble. */
	taker?: number;
	/**
	 * What he did with it. His team is the offense in there and the field is turned around. `los` is where he got it, and
	 * `yards` how far he brought it.
	 */
	then?: SnapResult;
}
