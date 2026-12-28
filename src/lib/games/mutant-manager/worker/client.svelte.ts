import type { FromWorker, JobKind, Jobs, ToWorker } from './protocol.js';

interface Waiting {
	resolve: (answer: never) => void;
	reject: (error: Error) => void;
	progress?: (p: never) => void;
}

let worker: Worker | null = null;
let count = 0;
const waiting = new Map<number, Waiting>();

function start(): Worker {
	if (worker) return worker;
	worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
	worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
		const job = waiting.get(data.id);
		if (!job) return;
		if ('progress' in data) return job.progress?.(data.progress as never);
		waiting.delete(data.id);
		if ('error' in data) job.reject(new Error(data.error));
		else job.resolve(data.answer as never);
	};
	worker.onerror = () => {
		for (const job of waiting.values()) job.reject(new Error('The simulator stopped'));
		waiting.clear();
		worker = null;
	};
	return worker;
}

const send = (message: ToWorker) => start().postMessage(message);

export interface Job<K extends JobKind> {
	/** Never settles once it's been stopped. */
	answer: Promise<Jobs[K]['answer']>;
	stop: () => void;
}

export function ask<K extends JobKind>(
	kind: K,
	question: Jobs[K]['ask'],
	progress?: (p: Jobs[K]['progress']) => void
): Job<K> {
	const id = ++count;
	const answer = new Promise<Jobs[K]['answer']>((resolve, reject) => {
		waiting.set(id, { resolve, reject, progress });
	});
	// plain data, whether or not it comes out of a component's state
	send({ id, kind, ask: $state.snapshot(question) } as ToWorker);
	return {
		answer,
		stop: () => {
			if (waiting.delete(id)) send({ id, kind: 'stop' });
		}
	};
}
