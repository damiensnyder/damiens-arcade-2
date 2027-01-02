// Everything the simulator knows while a play is running.

import type { LooseBall } from './loose.js';
import type { Levels, TeamSize } from '../parts.js';
import { FIELD_WIDTH } from '../parts.js';
import * as C from './constants.js';
import type { SnapEvent, Outcome } from './result.js';
import { hypot, round } from './math.js';
import type { BlockStep, PlayerId, Step } from './play.js';
import type { Forecast } from './route.js';
import type { Rng } from './rng.js';

/** A velocity or a spot. */
export type Vec = readonly [x: number, y: number];

/** What a player remembers while he works on one step. Cleared when he starts the next. */
export interface StepMemory {
	/** Blocker: who he is on, when to look again, whom he was told to take, and where to stand with nobody to block. */
	target?: Player | null;
	retargetAt?: number;
	assigned?: Player | null;
	home?: Vec;
	chipped?: boolean;
	/** Passer: where he started looking, which read he is on and since when, and who has been open since when. */
	dropY?: number;
	read?: number;
	readAt?: number;
	openSince?: Map<number, number>;
	anyOpenSince?: Map<number, number>;
	scrambleCheckAt?: number;
	anyCheckAt?: number;
	/** Faking a handoff, or making one on the move: how far off his man was a moment ago. */
	lastGap?: number;
	/** Finding open space. */
	openCheckAt?: number;
	openSpot?: Vec;
	/** Ball carrier: closest he has been to his next point, and the last heading he picked. */
	pathBest?: { x: number; y: number; yards: number };
	pathCheckAt?: number;
	headingAt?: number;
	heading?: Vec;
	/** Defender: playing the run now, the man he is on in a zone, and the cushion he keeps on each man. */
	playingRun?: boolean;
	man?: number | null;
	cushion?: Map<number, { yards: number; at: number }>;
}

export class Player {
	readonly arms: number;
	readonly hands: number;
	readonly pecs: number;
	readonly abs: number;
	readonly hips: number;
	readonly eyes: number;
	readonly reach: number;
	readonly top: number;
	readonly accel: number;
	readonly catchRadius: number;
	readonly ballRead: number;
	/** How old the picture he acts on is, in ticks and seconds. */
	lagTicks = 0;
	lag = 0;
	vx = 0;
	vy = 0;

	queue: Step[] = [];
	current: Step | null = null;
	startedAt = 0;
	memory: StepMemory = {};

	/** Where the line he is running along starts, and the last point he ran through. */
	legFrom: Vec | null = null;
	cutAt: Vec | null = null;

	/** When he last moved too fast to throw with his feet set. */
	movedAt = -9;

	/** Running with the ball, wherever there is room. */
	runningFree = false;
	/** Has looked to throw on this play. */
	passer = false;
	/** Blocking this tick, the defender he is after and the one he has hold of. */
	blocking = false;
	target: Player | null = null;
	engaged: Player | null = null;
	/** Has come off a double-team to find somebody else. */
	climbed = false;

	/** Defender: chasing the ball for the rest of the play, and since when he has seen a run. */
	pursuing = false;
	runSeenAt: number | null = null;
	/** On the ground until then. */
	downUntil = -1;
	/** Stopped by a chip block until then. */
	stunnedUntil = -1;

	constructor(
		readonly index: number,
		readonly side: 'O' | 'D',
		readonly id: PlayerId,
		levels: Levels,
		public x: number,
		public y: number
	) {
		this.arms = C.scaled(levels.arms);
		this.hands = C.scaled(levels.hands);
		this.pecs = C.scaled(levels.pecs);
		this.abs = C.scaled(levels.abs);
		this.hips = C.scaled(levels.hips);
		this.eyes = C.scaled(levels.eyes);
		this.reach = C.TACKLE_REACH + C.TACKLE_REACH_PER_PECS * this.pecs;
		this.top = C.TOP_SPEED + C.TOP_SPEED_PER_LEGS * C.scaled(levels.legs);
		this.accel = Math.max(2, C.ACCEL * (1 + C.ACCEL_PER_FEET * (C.scaled(levels.feet) - 3)));
		this.catchRadius =
			side === 'D'
				? C.DEFENDER_CATCH_RADIUS
				: C.CATCH_RADIUS + C.CATCH_RADIUS_PER_HANDS * (this.hands - 3);
		this.ballRead = Math.max(0.05, C.BALL_READ - C.BALL_READ_PER_EYES * (this.eyes - 3));
	}

	get reaction(): number {
		return Math.max(0, C.REACTION - C.REACTION_PER_EYES * (this.eyes - 3));
	}

	/** The step he is on and the ones after it. */
	get script(): Step[] {
		return this.current ? [this.current, ...this.queue] : this.queue;
	}

	get block(): BlockStep | null {
		return this.current?.op === 'block' ? this.current : null;
	}
}

export interface Ball {
	inAir: boolean;
	fromX: number;
	fromY: number;
	/** Where it comes down, and where it was meant to. */
	x: number;
	y: number;
	aimX: number;
	aimY: number;
	/** Yards between those two. */
	off: number;
	thrownAt: number;
	arrivesAt: number;
	backward: boolean;
	target: Player;
	/** He finishes a cut before he goes to get it. */
	afterCut: boolean;
	passer: Player;
	/** When each player got within reach of where it comes down. */
	reachedAt: Map<number, number>;
	batTried: Set<number>;
}

export interface Giver {
	from: Player;
	how: 'handoff' | 'pitch' | 'pass' | 'air';
}

/** One defender with everyone who is blocking him. */
export interface Engagement {
	blockers: Player[];
	since: number;
	/** When a second man joined. */
	doubledAt: number | null;
	shedAt: number;
	/** Luck in how long this one lasts. */
	spread: number;
	/** How much longer it lasts because somebody else chipped him. */
	helped: number;
	/** How much the gap in Abs counts here. */
	weight: number;
	/** How fast he came in. */
	vx: number;
	vy: number;
	/** Which way a pass rusher works around his blocker. */
	workSide: number | null;
	/** When he was driven far past the line. */
	upfieldSince: number | null;
}

/** The field at one tick. Players act on an old one of these, not on where everybody really is. */
export interface Picture {
	t: number;
	/** x, y, vx, vy of each player in turn. */
	offense: Float64Array;
	defense: Float64Array;
	holder: number | null;
	thrown: boolean;
	/** The ball looks to be run. */
	run: boolean;
	snapTakerRuns: boolean;
	/** The man a fake went to, while it still fools people. */
	fake: number | null;
	/** Set only in the picture of a defender who has fallen for one. */
	fooled: boolean;
	pass: {
		aimX: number;
		aimY: number;
		x: number;
		y: number;
		thrownAt: number;
		arrivesAt: number;
		target: number;
	} | null;
	/** The offense left to right, and which of them count as receivers. */
	order: readonly number[];
}

export class Snap {
	readonly width: number;
	readonly ballX: number;
	/** The line of scrimmage. The goal line is 0 and the end line END_ZONE. */
	readonly los: number;
	t = 0;
	tick = 0;

	offense: Player[] = [];
	defense: Player[] = [];
	players: Player[] = [];
	byId = new Map<PlayerId, Player>();
	/** Where everyone lined up. */
	offenseStart: Vec[] = [];
	defenseStart: Vec[] = [];

	holder: Player | null = null;
	/** Since when he has had hold of it. */
	heldSince = 0;
	snapTaker!: Player;
	center!: Player;
	snapFrom: Vec = [0, 0];
	/** When the snap gets to the man taking it. */
	snapAt = 0;
	/** When the ball leaves the center, and when the man taking it can do something with it. */
	snappedAt = 0;
	readyAt = 0;
	ball: Ball | null = null;

	thrown = false;
	caught = false;
	caughtAt = -9;
	catcher: Player | null = null;
	handedOff = false;
	handedFrom: { player: Player; at: number } | null = null;
	fakeUntil = -1;
	fakeTo: Player | null = null;
	/** Hesitation before a throw, new each play. */
	beat = 0;
	/** How much less room a passer accepts right now. */
	forcing = 0;

	engagements = new Map<number, Engagement>();
	/** Pairs that can't lock up again yet, by defender index × 64 + blocker index. */
	private immuneUntil = new Map<number, number>();
	/** Tacklers who have just missed. */
	regripAt = new Map<number, number>();
	fight: { by: Player[]; vx: number; vy: number; endsAt: number } | null = null;

	/** Who is about to give the ball to whom, worked out once and kept until something happens. */
	givers = {
		tick: -1,
		holder: null as Player | null,
		events: -1,
		of: new Map<number, Giver | null>()
	};

	/** Where the passer expects his men to be. */
	forecasts = new Map<number, { tick: number; path: Forecast }>();

	/** Whether the offense blocks for a runner, as of a tick. */
	leading = { tick: -1, now: false };

	/** A ball on the ground. */
	loose: LooseBall | null = null;
	/** Who took the ball from the offense, and whether he went down with it. */
	taker: Player | null = null;
	takerFell = false;
	/** When the whistle blows, whatever is going on. */
	endsAt = C.PLAY_TIME;
	/** On a return: where it began. */
	takenAt: Vec | null = null;

	history: Picture[] = [];
	order: number[] = [];

	events: SnapEvent[] = [];
	result: { outcome: Outcome; carrier: Player | null; x: number; y: number } | null = null;

	constructor(
		readonly size: TeamSize,
		yardsToGo: number,
		readonly rng: Rng
	) {
		this.width = FIELD_WIDTH[size];
		this.ballX = this.width / 2;
		this.los = -yardsToGo;
	}

	log(event: SnapEvent extends infer E ? (E extends unknown ? Omit<E, 't'> : never) : never): void {
		this.events.push({ t: round(this.t, 2), ...event } as SnapEvent);
	}

	give(p: Player): void {
		this.holder = p;
		this.heldSince = this.t;
	}

	/** The picture a player acts on. */
	seenBy(p: Player): Picture {
		return this.history[Math.max(0, this.history.length - 1 - p.lagTicks)];
	}

	isImmune(defender: Player, blocker: Player): boolean {
		return (this.immuneUntil.get(defender.index * 64 + blocker.index) ?? -1) > this.t;
	}

	keepApart(defender: Player, blocker: Player): void {
		this.immuneUntil.set(defender.index * 64 + blocker.index, this.t + C.SHED_IMMUNITY);
	}

	/** The ball has been caught or carried to the line. */
	get runOn(): boolean {
		return this.holder !== null && (this.caught || this.holder.y >= this.los - 1);
	}

	/** How many teammates are already going for a defender. */
	claims(blocker: Player, defender: Player): number {
		let n = 0;
		for (const q of this.offense) if (q !== blocker && q.target === defender && q.blocking) n++;
		return n;
	}

	finish(
		outcome: Outcome,
		carrier: Player | null,
		x = carrier?.x ?? this.ballX,
		y = carrier?.y ?? this.los
	): true {
		if (outcome === 'incomplete') {
			x = this.ballX;
			y = this.los;
		}
		// down or out of bounds in his own end zone
		if (
			(outcome === 'tackle' ||
				outcome === 'sack' ||
				outcome === 'out_of_bounds' ||
				outcome === 'time') &&
			carrier?.side === 'O' &&
			y < -C.FIELD_LENGTH
		) {
			const [fromX, fromY] = this.takenAt ?? [0, 0];
			if (this.takenAt && fromY < C.MOMENTUM - C.FIELD_LENGTH) {
				const touchback = fromY < -C.FIELD_LENGTH;
				this.result = touchback
					? { outcome: 'touchback', carrier, x: fromX, y: -C.TOUCHBACK }
					: { outcome: 'tackle', carrier, x: fromX, y: fromY };
				return true;
			}
			if (outcome === 'sack' || outcome === 'tackle')
				this.log({ type: 'safety', carrier: carrier.index, x: round(x, 1), y: round(y, 1) });
			outcome = 'safety';
		}
		this.result = { outcome, carrier, x, y };
		return true;
	}
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
	return hypot(a.x - b.x, a.y - b.y);
}
