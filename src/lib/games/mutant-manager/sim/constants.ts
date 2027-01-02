// Everything that can be tuned in the simulator. Distances are yards, times seconds, speeds yards a second.
// Levels 1 to 9 become a scale where 3 is an average body part (see `scaled`), and "per point" below means per point of that.

// --- field and time
export const END_ZONE = 8;
export const FIELD_LENGTH = 40;
export const PLAY_TIME = 8;
export const DT = 0.05;
/** The recording keeps every second tick. */
export const RECORD_EVERY = 2;
export const FRAME_TIME = 0.1;

// --- bodies and movement
export const RADIUS = 0.5;
export const TEAMMATE_GAP = 1.5;
export const OFFENSE_MAX_Y = -0.5;
export const DEFENSE_MIN_Y = 1;
export const TOP_SPEED = 6.48;
export const TOP_SPEED_PER_LEGS = 0.24;
export const ACCEL = 9;
export const ACCEL_PER_FEET = 0.14;
/** The stronger of two overlapping bodies gives less ground. */
export const SHOVE_PER_ABS = 0.05;
/** Cuts: how far from the point a man may come out of one, how hard he brakes for it, and how much of his grip goes into
 *  turning. The rest already goes into getting up to speed again. */
export const CUT_ROOM = 0.6;
export const CUT_BRAKE = 0.85;
export const CUT_LEAN = 0.7;
/** Back onto the line he is running along within about this long, unless he is this far off it. */
export const LINE_TIME = 0.2;
export const LINE_EASE = 0.3;
export const LINE_LOST = 2.5;
/** A passer who may still throw doesn't run flat out. */
export const LOOKING_SPEED = 0.93;

// --- reactions
export const REACTION = 0.19;
export const REACTION_PER_EYES = 0.05;
export const RUN_READ = 0.7;
export const RUN_READ_PER_EYES = 0.1;
export const FAKE_SHOWS = 1.2;
export const FAKE_MESH = 0.1;
export const BITE = 0.95;
export const BITE_PER_EYES = 0.12;
/** A runner this near the line draws everyone within reach sideways, whatever they were told. */
export const CRASH_Y = 2;
export const CRASH_X = 10;

// --- blocking
export const CONTACT = 1;
export const DOUBLE_TEAM_REACH = 0.6;
export const SHED = 0.8;
/** A guard block lasts this many times as long as any other. */
export const GUARD_HOLD = 1.2;
export const SHED_PER_ABS = 1.8;
export const SHED_PER_HIPS = 0.3;
export const SHED_MIN = 0.25;
export const SHED_MAX = 5;
export const SHED_SPREAD = 0.3;
export const SHED_IMMUNITY = 1;
export const SECOND_BLOCKER = 0.9;
export const SECOND_BLOCKER_PER_ABS = 0.3;
/** Near the ball Abs count in full. A block anywhere else counts the gap this much. */
export const BOX_X = 6;
export const BOX_Y = 3;
export const OPEN_FIELD_ABS = 0.3;
/** How squarely a blocker stands in the way: 1 is head on, 0 beside, -1 behind. */
export const FRONT_OFFSET = 0.3;
export const FRONT_FULL = 0.5;
export const FRONT_NONE = -0.35;
export const SIDE_LEAK = 0.6;
export const SIDE_PUSH = 0.6;
export const RUN_PUSH_PER_ABS = 2.2;
export const RUSH_PUSH = 1.4;
export const RUSH_PUSH_PER_ABS = 0.75;
export const RUSH_PUSH_MIN = 0.5;
export const RUSH_PUSH_MAX = 2.5;
export const RUSH_MOMENTUM = 0.5;
export const RUSH_MOMENTUM_TIME = 0.25;
export const RUSH_WORK_ANGLE = 70;
export const RUSH_SIDE_OFFSET = 1.8;
export const GUARD_ANTICIPATE = 0.5;
export const MIRROR_TIME = 0.25;
export const MIRROR_SPEED = 0.5;
/** A push block drives its man back, but he gets around it sooner. */
export const PUSH = 1.5;
export const PUSH_MAX = 3;
export const PUSH_HOLD = 0.85;
export const PUSH_HOLD_PASSER = 0.65;
export const PUSH_DRIVE_PASSER = 0.4;
export const PUSH_SWIM = 0.7;
export const PUSH_AROUND = 3;
/** A chip block: how long it stops a man, for two equally strong ones, and how hard it knocks him back. */
export const CHIP = 0.3;
export const CHIP_PER_ABS = 0.06;
export const CHIP_MIN = 0.15;
export const CHIP_MAX = 0.45;
export const CHIP_SHOVE = 1.5;
/** He leaves it once he can't get to his man within this long, or has been after him for so long. */
export const CHIP_WITHIN = 1.2;
export const CHIP_LIMIT = 1.5;
export const RUN_HOLD = 2.2;
/** On a run, a man more than this far past the line gets away from his blockers within this long, in seconds. */
export const UPFIELD = 5;
export const UPFIELD_HOLD = 0.5;
export const RETARGET = 0.25;
export const CLAIMED_PENALTY = 2.5;
export const DEEP_PENALTY = 6;
export const SWITCH_GAIN = 1;
/** "Block L2" counts defenders this close to the line... */
export const COUNT_DEPTH = 3;
/** ...and he has to be this near. If not, anyone this deep in front of the blocker will do. */
export const COUNT_REACH = 5;
export const COUNT_FALLBACK_DEPTH = 6;
export const COUNT_OVER = 0.5;
/** Two push blockers on one man: after this long, the one farther from the runner goes on to somebody else. */
export const CLIMB_AFTER = 0.2;
export const CLIMB_ACROSS = 0.5;
export const CLIMB_THREAT = 1;
export const CLIMB_RANGE = 12;

// --- lead blocking
export const LEAD_SIDE = 1;
export const LEAD_MINE = 0.6;
export const LEAD_CLAIMED = 2.5;
export const LEAD = { look: 0.5, up: 0, limit: 9, range: 9, ahead: 2.5 };
/** Lead blockers who lined up wide go farther upfield. */
export const LEAD_WIDE_X = 6;
export const LEAD_WIDE = { look: 1, up: 2, limit: 12, range: 14, ahead: 5 };

// --- the snap and handoffs
export const SNAP_SPEED = 12;
/** This long after the snap, however far back he is, he has the ball and can move or hand it off. */
export const SNAP_HANDS = 0.2;
export const HANDOFF_RANGE = 1.5;
/** On a reverse, with both men on the move. */
export const REVERSE_RANGE = 2.3;
export const CLEAR_OUT_TIME = 0.5;

// --- passing
export const BALL_SPEED = 17;
export const BALL_SPEED_PER_ARMS = 2.3;
export const MAX_THROW = 21.875;
export const MAX_THROW_PER_ARMS = 9.375;
export const LOB = 0.7;
export const LONGEST_FLIGHT = 4;
/** The least time from getting hold of the ball to letting go of it. */
export const WINDUP = 0.3;
/** The least time from the snap to a throw. His feet take longer to get ready than his hands. */
export const SNAP_THROW = 0.9;
/** As far as he can toss it back to somebody without setting his feet. */
export const TOSS = 8;
/** A passer sets his feet before he throws (he slows down to this), unless a free defender is this close. */
export const SET_SPEED = 1;
export const SET_TIME = 0.25;
export const SET_SPACE = 2.3;
/** One this close, and he looks for his hot routes. */
export const HOT_SPACE = 4;
/** One this close, and he doesn't finish his drop either. */
export const DROP_SPACE = 1.7;
/** On the move: how much speed and range a throw loses for each yard a second away from the target, and how much wider it
 *  goes for each yard a second in any direction. */
export const ARM_PER_RETREAT = 0.06;
export const ERROR_PER_SPEED = 0.07;
/** Softer throws a passer also weighs, and how much farther downfield one has to be worth it. */
export const TOUCH_SPEEDS = [20, 15];
export const TOUCH_GAIN = 1;
export const RELEASE_HEIGHT = 2;
export const CATCH_HEIGHT = 1.5;
export const GRAVITY = 10.7;
export const READ_DWELL = 0.4;
export const SEE_OPEN = 0.05;
export const PASS_BEAT = 0.2;
export const ANY_RECOGNIZE = 0.5;
export const ANY_RECOGNIZE_PER_EYES = 0.02;
/** How old a passer's picture of the defense is. He knows where his own men are going. */
export const SEE_LAG = 0.33;
export const SEE_LAG_PER_EYES = 0.11;
export const OPEN_MARGIN = 0;
export const OPEN_MARGIN_PER_ARMS = 0.04;
export const OPEN_MARGIN_PER_HANDS = 0.06;
export const OPEN_MARGIN_MIN = -0.5;
/** The longer a ball hangs, the more room he wants to see: this much more for each second over that. */
export const OPEN_MARGIN_DEEP = 0.3;
export const DEEP_FLIGHT = 0.7;
/**
 * A deep ball to a man who is wide open comes down behind him by this share of how far it may drift, all of it once it
 * hangs this much longer than DEEP_FLIGHT. He isn't wide open if a defender could be there within this long after it.
 */
export const UNDERTHROW = 0.6;
export const UNDERTHROW_RAMP = 0.5;
export const UNDERTHROW_ROOM = 0.2;
export const OPEN_CONTEST_RADIUS = 0.8;
export const PATH_BLOCK_RADIUS = 0.8;
export const DEFENDER_TURN = 0.5;
export const POCKET_RADIUS = 4;
export const POCKET_SPEED = 0.45;
/** A free rusher this close, and he'll take a tighter window... */
export const PANIC_RADIUS = 2.3;
/** ...and one this close makes him run for it. */
export const FLEE_RADIUS = 1;
export const PANIC_MARGIN = 0.6;
export const SCRAMBLE_GAIN = 6;
export const PASSER_BACK_LIMIT = 1.5;
export const PITCH_SPEED = 12;
export const PITCH_DROP = 0.02;
export const PITCH_DROP_PER_HANDS = 0.006;
/** Yards a backward pass lands off its spot, by its length and the thrower's Arms. */
export const LATERAL = {
	error: 0.4,
	base: 0.2,
	perYard: 0.04,
	perArms: 0.33,
	longYards: 8,
	longYardsPerArms: 3,
	longPerYard: 0.05
};

/** How often a throw to an open man can't be caught, by the thrower's Arms and the distance. */
export const MISS = {
	short: { level1: 0.15, level9: 0.05 },
	long: { level1: 0.4, level9: 0.2 },
	shortYards: 5,
	shortCut: 0.05,
	longYards: 23.4375,
	longYardsPerArms: 4.6875,
	past: 9,
	reach: 1.7,
	chase: 1.59,
	chasePower: 1.27,
	chaseArms: 1.19,
	still: 0.15,
	fullSpeed: 8
};
/** A passer aims inside the lines by as much as the ball may drift. One that drifts just out is high, not gone. */
export const AIM_INSIDE_MIN = 0.5;
export const AIM_INSIDE_MAX = 2.5;
export const HIGH_BALL = 1.5;
export const HIGH_BALL_BACK = 0.5;
export const PRESSURE_RADIUS = 2.5;
export const PRESSURE_FULL_RADIUS = 1;
export const PRESSURE_ERROR = 1.2;
export const PRESSURE_OFF_PATH = 0.25;
export const PRESSURE_COS_FULL = 0.87;
export const PRESSURE_COS_OFF = 0.5;

// --- the ball in the air and the catch
/** Everyone runs to where the ball was meant to go until this long into its flight. */
export const BALL_READ = 0.3;
export const BALL_READ_PER_EYES = 0.05;
export const CATCH_RADIUS = 1.5;
export const CATCH_RADIUS_PER_HANDS = 0.12;
export const DEFENDER_CATCH_RADIUS = 1;
export const CATCH = 0.985;
export const CATCH_PER_HANDS = 0.015;
export const CATCH_PENALTY_CUT = 0.2;
export const CATCH_STRIDE = 0.04;
export const CATCH_REACH = 0.18;
export const SHORT_THROW = 15;
export const CATCH_SPEED = 0.7;
export const STRIDE_PER_OFF = 0.2;
export const BAT_RADIUS = 0.9;
export const BAT_HEIGHT = 2.7;
export const BAT = 0.2;
export const BAT_PER_HANDS = 0.03;
export const BAT_TIPPED = 0.1;
export const BAT_END = 1.5;
export const CONTEST_RANGE = 2.2;
export const CONTEST_FULL = 0.43;
/** A contested catch: each defender near the ball wins it with chance 1 / (1 + e^-z), z the sum of these. */
export const CONTEST = {
	base: 0.8,
	perYard: 1.5,
	perHands: 0.6,
	perArms: 0.18,
	perLowArms: 0.4,
	perOff: 0.7,
	offMax: 3,
	perDefenderHands: 0.2,
	perDefenderPecs: 0.12,
	path: 0.7,
	pathYards: 0.5,
	lowHands: 0.45,
	lowHandsYards: 1.3,
	crowd: 0.4,
	closer: 0.6
};
export const PICK_RATE = 1.25;
export const PICK_CROWD = 0.1;
export const PICK_FREE = 0.35;
export const PICK_FREE_PER_HANDS = 0.05;
export const PICK_CONTEST = 0.05;
export const PICK_CONTEST_PER_HANDS = 0.06;
export const PICK_CONTEST_FIRST = 0.1;
export const KNOCK_TIME = 0.5;
export const KNOCK_REACH = 1.1;
export const KNOCK = 0.12;
export const KNOCK_PER_PECS = 0.05;
export const KNOCK_PER_HANDS = 0.06;
export const KNOCK_GANG = 0.08;

// --- coverage
export const CUSHION = 2;
export const CUSHION_PER_SPEED = 3;
export const CUSHION_CLOSE = 3;
export const PRESS_WAIT = 0.6;
export const DOWNHILL_STEP = 0.5;
export const ANTICIPATE = 0.12;
export const ANTICIPATE_PER_EYES = 0.04;
export const ANTICIPATE_SIDEWAYS = 0.8;
/** A man covering a back who hasn't left the backfield: how far outside of him he stays if that is where he is, and how
 *  far ahead of a back moving sideways he looks, in seconds. */
export const BACK_OUTSIDE = 3;
export const BACK_LEAD = 0.5;
export const PURSUIT_LEAD = 1;
export const PURSUIT_LEAD_YARDS = 8;

// --- running with the ball
export const LOOKAHEAD = 3;
export const THREAT_CAP = 2;
export const ENGAGED_EXTRA = 0.5;
export const BAIL_RADIUS = 1.8;
export const BAIL_AHEAD = 4;
export const PATH_CONE = 60;
export const PATH_PULL = 0.6;
export const PATH_ARRIVE = 1.5;
/** The same for a runner with a cut to make, and how far from the point he may come out of it. */
export const PATH_CUT_ARRIVE = 1.2;
export const PATH_CUT_ROOM = 1.6;
export const PATH_GIVE_UP = 1.5;
export const PATH_BOXED = 2;
export const PATH_OPEN_FIELD = 2;
export const DAYLIGHT_STEPS = 10;
export const DAYLIGHT_HEADINGS = 13;
export const DAYLIGHT_ROOM = 0.15;
export const DAYLIGHT_LEAN = 0.7;
export const OPEN_SPACE = 4;

// --- tackling
export const TACKLE_REACH = 1.25;
export const TACKLE_REACH_PER_PECS = 0.15;
export const BACKFIELD_REACH = 1.3;
export const ENGAGED_TACKLE_REACH = 1;
export const ARM_TACKLE_RADIUS = 0.8;
export const MISS_TACKLE = 0.3;
export const MISS_PER_HIPS = 0.1;
export const MISS_PER_PECS = 0.06;
export const MISS_MIN = 0.03;
export const MISS_MAX = 0.65;
export const MISS_RUN = 0.04;
export const MISS_AFTER_CATCH = 1;
export const MISS_ARM_TACKLE = 0.35;
export const MISS_FROM_SIDE = 0.12;
export const MISS_SIDE_COS_NONE = 0.75;
export const MISS_SIDE_COS_FULL = 0.25;
export const GANG = 0.4;
export const REGRIP = 0.6;
export const STUMBLE = 0.6;
export const STUMBLE_PER_HIPS = 0.03;
/** A tackled runner fights on for a yard or two. */
export const FIGHT = {
	yards: 0.8,
	perHips: 0.3,
	perAbs: 0.3,
	perPecs: 0.3,
	perDefenderAbs: 0.1,
	max: 4,
	speed: 0.55,
	/** More with only one man on him, and not in front of him: he falls forward, and faster. */
	fall: 1.8,
	fallSpeed: 0.35,
	/** From where a tackler is beside him to where he's in front of him. */
	fallCosFull: 0.4,
	fallCosNone: 0.6
};
/** The ball is this far ahead of a runner, so he scores with it before he is over the line himself. */
export const BALL_AHEAD = 0.6;
export const FUMBLE = 0.012;
export const FUMBLE_PER_PECS = 0.005;
export const FUMBLE_PER_HANDS = 0.005;
export const FUMBLE_GANG = 0.008;
export const FUMBLE_SACK = 0.03;
export const FUMBLE_MIN = 0.002;
export const FUMBLE_MAX = 0.08;

/** A level from 1 to 9 on the scale the formulas use, where 3 is average. */
export function scaled(level: number): number {
	return 3 + (level - 5) * (2 / 3);
}

// --- a ball on the ground

/** Nobody can pick it up before this. */
export const LOOSE_LIVE = 0.5;
/** How long a man needs to see that it's out, on top of his reaction time. */
export const LOOSE_NOTICED = 0.1;
/** What it keeps of the speed of the man who lost it, and how hard it is knocked any which way. */
export const LOOSE_KEEPS = 0.4;
export const LOOSE_KICK = 8;
/** Seconds to fall, then hops: how many, the time and height of each but for what it has shrunk by, and how far it turns. */
export const LOOSE_FALL = 0.3;
export const LOOSE_HOPS = 4;
export const LOOSE_HOP = 0.6;
export const LOOSE_PEAK = 1.3;
export const LOOSE_SHRINKS = 0.8;
export const LOOSE_TURN = 80;
/** How long it takes to lose most of its speed, off the ground and on it. */
export const LOOSE_FLIES = 2;
export const LOOSE_ROLLS = 0.9;
/** This many from each team go for it. The others stay this far behind it. */
export const LOOSE_CHASERS = 4;
export const LOOSE_BACK = 4;
/** Getting hold of it. With nobody from the other team this near, he picks it up and runs, a little slower at first. */
export const LOOSE_REACH = 0.9;
export const LOOSE_GRAB = 0.8;
export const LOOSE_GRAB_PER_HANDS = 0.06;
export const LOOSE_GRAB_CROWD = 0.12;
export const LOOSE_SPACE = 3;
export const LOOSE_STOOPS = 0.4;
/** The nearest man has it after this long in any case. The play goes on for at least this long after it is picked up. */
export const LOOSE_LONGEST = 6;
export const LOOSE_TIME = 5;
/** A man who was in the tackle needs this long to get up. */
export const GET_UP = 1.2;

// --- after a turnover

/** Yards to go after the ball is downed in the end zone it was taken in, as at the start of any other drive. */
export const TOUCHBACK = 30;
/** Taken this close to his own goal line, he can't be blamed for being carried over it. */
export const MOMENTUM = 5;
