// How a game is told.

import type { Drive, LoggedSnap } from '../sim/log.js';
import { ordinal, signed } from '../ui/text.js';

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
	if (returned) {
		if (gain > 0) return `${gain}-yard return`;
		if (returned === 'interception') return 'Intercepted';
		return teams ? `Fumble, ${teams.offense} ball` : 'Fumble lost';
	}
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
	return down < 4 ? what : what + ', turnover on downs';
}

/** What a snap was, in the summary. */
export function snapText({ outcome, pass, last, returned, fumbled }: LoggedSnap): string {
	if (returned && last !== null && outcome !== 'fumble' && outcome !== 'safety')
		return outcome === 'touchback' ? 'Touchback' : `#${last + 1}`;
	switch (outcome) {
		case 'sack':
			return 'Sacked';
		case 'interception':
			return 'Interception';
		case 'incomplete':
			return 'Pass incomplete';
		case 'fumble':
			return 'Fumble lost';
		case 'safety':
			return 'Safety';
	}
	if (last === null) return pass ? 'Pass' : 'Run';
	if (fumbled) return `Fumble, kept by #${last + 1}`;
	return `${pass ? 'Pass to' : 'Run by'} #${last + 1}`;
}

/** Who scored, or was downed for a safety, and what it came to. */
export const scorerText = (who: string, points: number) => `${who}, ${signed(points)}`;

export function driveText({ snaps, over }: Drive): string {
	const end = snaps.at(-1);
	if (!end) return 'About to start';
	if (!over) return 'In progress';
	switch (end.outcome) {
		case 'td':
			return `Touchdown, ${scorerText(`#${end.last! + 1}`, end.points)}`;
		case 'interception':
			return 'Interception';
		case 'fumble':
			return 'Fumble lost';
		case 'safety':
			return `Safety, ${scorerText(`#${end.last! + 1}`, end.points)}`;
		default:
			return 'Turnover on downs';
	}
}
