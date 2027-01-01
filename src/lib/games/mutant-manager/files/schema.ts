// What a play or a playbook in a file has to look like. Used for everything that comes from outside: files now, and
// what other players send later.

import { z } from 'zod';
import type { TeamSize } from '../parts.js';
import {
	fromRaw,
	idsOf,
	toRaw,
	type Formation,
	type PlacedMan,
	type PlayModel,
	type RouteStep,
	type Side,
	type Step
} from '../plays/model.js';
import { parsePlay, playerIds, type PlayerId } from '../sim/play.js';
import { playsFor } from '../data/index.js';

const yards = z.number().finite().min(-100).max(100);
const spot = z.tuple([yards, yards]);
const area = z.object({ x0: yards, x1: yards, y0: yards, y1: yards });
const open = z
	.object({ l: z.boolean(), r: z.boolean(), d: z.boolean(), u: z.boolean() })
	.partial()
	.default({});
const playerId = z
	.string()
	.regex(/^p([1-9]|1[01])$/)
	.transform((id) => id as PlayerId);
const coverage = {
	lev: z.enum(['', 'inside', 'outside']).default(''),
	depth: z.enum(['press', 'under', 'off']).default('off'),
	run: z.boolean().default(false)
};
/** Routes used to be able to go off in a named direction. */
const NAMED: Record<string, number> = {
	up: 0,
	upright: 45,
	right: 90,
	downright: 135,
	down: 180,
	downleft: -135,
	left: -90,
	upleft: -45
};
const direction = z
	.union([z.literal('auto'), z.number().finite(), z.string().refine((s) => s in NAMED)])
	.default('auto')
	.transform((d) => (typeof d === 'string' && d !== 'auto' ? NAMED[d] : (d as 'auto' | number)));

const waiting = z.object({ k: z.literal('wait'), t: z.number().min(0).max(20) });
const offense = [
	z.object({
		k: z.literal('route'),
		pts: z.array(spot).max(40),
		// "stop" is from before a route went straight on to the next step
		end: z.enum(['go', 'sit', 'open', 'next', 'stop']),
		dir: direction
	}),
	z.object({
		k: z.literal('block'),
		how: z.enum(['way', 'spot', 'count', 'lead']),
		dir: z.number().finite(),
		pt: spot.nullable(),
		at: z.string().regex(/^([LR][1-5]|C)$/),
		to: z.union([z.literal(''), playerId]).default(''),
		mode: z.enum(['push', 'guard', 'chip']),
		// from before there were chip blocks
		release: z.number().min(0).max(20).optional()
	}),
	z.object({
		k: z.literal('pass'),
		reads: z
			.array(
				z.object({
					to: playerId,
					cond: z.enum(['open', 'pressured', 'clear', 'always']),
					region: area.nullable(),
					open
				})
			)
			.max(40),
		any: z.boolean()
	}),
	z.object({ k: z.literal('handoff'), to: playerId.nullable(), fake: z.boolean().default(false) }),
	z.object({ k: z.literal('take'), here: z.boolean() }),
	waiting
] as const;
const defense = [
	z.object({ k: z.literal('move'), pts: z.array(spot).max(40) }),
	z.object({
		k: z.literal('man'),
		by: z.enum(['left', 'right', 'point', 'ball']).nullable(),
		n: z.number().int().min(1).max(11),
		pt: spot.nullable(),
		...coverage,
		sw: z.boolean().optional()
	}),
	z.object({
		k: z.literal('zone'),
		box: area.nullable(),
		open,
		mode: z.enum(['follow', 'hold']),
		...coverage
	}),
	z.object({ k: z.literal('rush'), dir: z.enum(['', 'left', 'right']) }),
	z.object({ k: z.literal('spy'), run: z.boolean().optional() }),
	waiting
] as const;

const MAX_DEPTH = 6;

function stepsSchema(side: Side, depth = 0): z.ZodType<Step[], z.ZodTypeDef, unknown> {
	const plain =
		side === 'O' ? z.discriminatedUnion('k', offense) : z.discriminatedUnion('k', defense);
	const branch = depth < MAX_DEPTH ? stepsSchema(side, depth + 1) : z.never();
	const option = z.object({
		k: z.literal('option'),
		who: z.enum(['nearest', 'any']),
		region: area.nullable(),
		open,
		frame: z.enum(['field', 'me']),
		then: branch,
		else: branch
	});
	return z
		.array(z.union([plain, option]))
		.max(40)
		.transform((steps) =>
			steps.map((s, i): Step => {
				if (s.k === 'block') {
					const { release, ...block } = s;
					if (!release || s.how === 'lead') return block;
					// a man who was to get the ball next only waits for it
					return steps[i + 1]?.k === 'take' ? { k: 'wait', t: release } : { ...block, mode: 'chip' };
				}
				if (s.k !== 'route') return s as Step;
				const end = s.end !== 'stop' ? s.end : i < steps.length - 1 ? 'next' : 'sit';
				return { ...s, end } as RouteStep;
			})
		);
}
const steps = { O: stepsSchema('O'), D: stepsSchema('D') };

export const label = (max: number) =>
	z
		.string()
		.max(max)
		.refine((s) => s.trim().length > 0 && !/[\u0000-\u001f]/.test(s));

const weight = z.number().finite().min(0).optional();

export function playModelSchema(
	side: Side,
	size: TeamSize
): z.ZodType<PlayModel, z.ZodTypeDef, unknown> {
	const man = z.object({
		align: z.tuple([yards, yards]),
		over: z
			.string()
			.regex(/^(ball|O([1-9]|1[01]))$/)
			.optional(),
		ox: yards.optional(),
		steps: steps[side]
	});
	const players = z
		.object(Object.fromEntries(playerIds(size).map((id) => [id, man])))
		.strict()
		.transform((p) => p as Record<PlayerId, PlacedMan>);
	const model = side === 'O' ? z.object({ ball: playerId, players }) : z.object({ players });
	// and the simulator has to be able to read it
	return model.refine((m) => isReadable(side, m, size));
}

export function isReadable(side: Side, m: PlayModel, size: TeamSize): boolean {
	try {
		if (idsOf(m).length !== size) return false;
		const raw = toRaw(side, m, side === 'D' ? playsFor(size).opener : null);
		return !!parsePlay(raw, side, size) && !!fromRaw(side, raw);
	} catch {
		return false;
	}
}

export function formationsSchema(
	side: Side,
	size: TeamSize
): z.ZodType<Formation[], z.ZodTypeDef, unknown> {
	const play = z.object({ name: label(60), w: weight, m: playModelSchema(side, size) });
	return z.array(z.object({ name: label(60), w: weight, plays: z.array(play).max(100) })).max(100);
}
