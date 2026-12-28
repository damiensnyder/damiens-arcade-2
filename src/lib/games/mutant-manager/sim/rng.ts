import { TAU, cos, log, sin } from './math.js';

/**
 * Mersenne Twister, seeded and read the way Python's random module does it. Games are stored as seeds, and the ones
 * played before the simulator moved here were made with Python's.
 */
export class Rng {
	private mt = new Uint32Array(624);
	private at = 624;
	private spare: number | null = null;

	constructor(seed: number) {
		const mt = this.mt;
		mt[0] = 19650218;
		for (let i = 1; i < 624; i++) mt[i] = Math.imul(1812433253, mt[i - 1] ^ (mt[i - 1] >>> 30)) + i;
		const key = seed >= 4294967296 ? [seed >>> 0, Math.floor(seed / 4294967296)] : [seed >>> 0];
		let i = 1;
		let j = 0;
		for (let k = 624; k; k--) {
			mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1664525)) + key[j] + j;
			if (++i >= 624) {
				mt[0] = mt[623];
				i = 1;
			}
			if (++j >= key.length) j = 0;
		}
		for (let k = 623; k; k--) {
			mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1566083941)) - i;
			if (++i >= 624) {
				mt[0] = mt[623];
				i = 1;
			}
		}
		mt[0] = 0x80000000;
	}

	private next(): number {
		const mt = this.mt;
		if (this.at >= 624) {
			for (let k = 0; k < 624; k++) {
				const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff);
				mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
			}
			this.at = 0;
		}
		let y = mt[this.at++];
		y ^= y >>> 11;
		y ^= (y << 7) & 0x9d2c5680;
		y ^= (y << 15) & 0xefc60000;
		return (y ^ (y >>> 18)) >>> 0;
	}

	/** In [0, 1). */
	random(): number {
		return ((this.next() >>> 5) * 67108864 + (this.next() >>> 6)) / 9007199254740992;
	}

	gauss(mean: number, sd: number): number {
		let z = this.spare;
		this.spare = null;
		if (z === null) {
			const a = this.random() * TAU;
			const r = Math.sqrt(-2 * log(1 - this.random()));
			z = cos(a) * r;
			this.spare = sin(a) * r;
		}
		return mean + z * sd;
	}

	/** A whole number from 0 up to but not including n. */
	below(n: number): number {
		const shift = Math.clz32(n);
		let r: number;
		do r = shift === 32 ? 0 : this.next() >>> shift;
		while (r >= n);
		return r;
	}
}
