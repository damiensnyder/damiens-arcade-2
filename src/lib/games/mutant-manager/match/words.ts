// How a game is told.

import type { Drive, LoggedSnap } from '../sim/log.js';
import { ordinal } from '../ui/text.js';

export const downText = ({
	down,
	yardsToGo,
	returned
}: Pick<LoggedSnap, 'down' | 'yardsToGo' | 'returned'>) =>
	returned ? 'Return' : `${ordinal(down)} & ${Math.max(1, Math.round(yardsToGo))}`;

/** What it came to, big above the plays. With teams it says whose touchdown and whose ball it is. */
export function resultText(
	{
		outcome,
		points,
		yards,
		down,
		returned
	}: Pick<LoggedSnap, 'outcome' | 'points' | 'yards' | 'down' | 'returned'>,
	teams?: { offense: string; defense: string; mine: boolean }
): string {
	const gain = Math.round(yards);
	switch (outcome) {
		case 'td':
			return points && teams && !teams.mine ? `${teams.offense} touchdown` : 'Touchdown!';
		case 'interception':
			return 'Intercepted';
		case 'fumble':
			return teams ? `Fumble, ${teams.defense} ball` : 'Fumble lost';
		case 'safety':
			return 'Safety';
		case 'touchback':
			return 'Touchback';
	}
	if (returned) return gain > 0 ? `Returned ${gain}` : 'No return';
	const loss = gain < 0;
	const what =
		outcome === 'incomplete'
			? 'Incomplete'
			: outcome === 'sack'
				? loss
					? `Sacked, loss of ${-gain}`
					: 'Sacked'
				: gain > 0
					? `Gain of ${gain}`
					: loss
						? `Loss of ${-gain}`
						: 'No gain';
	if (down < 4) return what;
	return what + (outcome === 'incomplete' || gain <= 0 ? ' on 4th' : ', stopped on 4th');
}

/** What a snap was, in the summary. */
export function snapText({ outcome, pass, last, returned }: LoggedSnap): string {
	if (returned && last !== null && outcome !== 'fumble' && outcome !== 'safety')
		return outcome === 'touchback' ? 'Touchback' : `No. ${last + 1}`;
	switch (outcome) {
		case 'sack':
			return 'Sacked';
		case 'interception':
			return 'Pass intercepted';
		case 'incomplete':
			return 'Pass incomplete';
		case 'fumble':
			return 'Fumble lost';
		case 'safety':
			return 'Safety';
	}
	if (last === null) return pass ? 'Pass' : 'Run';
	return `${pass ? 'Pass to' : 'Run by'} No. ${last + 1}`;
}

export function driveText({ snaps, over }: Drive): string {
	const end = snaps.at(-1);
	if (!end) return 'About to start';
	if (!over) return 'In progress';
	if (end.points > 0) return `Touchdown, No. ${end.last! + 1}, +${end.points}`;
	switch (end.outcome) {
		case 'interception':
			return 'Intercepted';
		case 'fumble':
			return 'Fumble lost';
		case 'safety':
			return 'Safety';
		default:
			return 'Stopped on 4th';
	}
}
