// Arithmetic that comes out the same everywhere. A game is replayed from its seed, possibly in another browser or on
// the server, and one different last digit can turn into a different play. JavaScript only promises exact results for
// + - * / and sqrt, so the rest is written out here (after fdlibm).

const PIO2_1 = 1.57079632673412561417;
const PIO2_1T = 6.07710050650619224932e-11;
export const TAU = 2 * Math.PI;

function kernelSin(x: number, y: number): number {
	const z = x * x;
	const w = z * z;
	const r =
		8.33333333332248946124e-3 +
		z * (-1.98412698298579493134e-4 + z * 2.75573137070700676789e-6) +
		z * w * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10);
	const v = z * x;
	return x - (z * (0.5 * y - v * r) - y - v * -1.66666666666666324348e-1);
}

function kernelCos(x: number, y: number): number {
	const z = x * x;
	const w = z * z;
	const r =
		z *
			(4.16666666666666019037e-2 +
				z * (-1.38888888888741095749e-3 + z * 2.48015872894767294178e-5)) +
		w *
			w *
			(-2.75573143513906633035e-7 +
				z * (2.0875723212981748279e-9 + z * -1.13596475577881948265e-11));
	const hz = 0.5 * z;
	const s = 1 - hz;
	return s + (1 - s - hz + (z * r - x * y));
}

/** Quarter turns in x, and what is left over in two parts. Good for the small angles a play uses. */
function reduce(x: number): [n: number, hi: number, lo: number] {
	const n = Math.round(x / (Math.PI / 2));
	const r = x - n * PIO2_1;
	const w = n * PIO2_1T;
	const hi = r - w;
	return [n & 3, hi, r - hi - w];
}

export function sin(x: number): number {
	if (Math.abs(x) <= Math.PI / 4) return kernelSin(x, 0);
	const [n, a, b] = reduce(x);
	return n === 0
		? kernelSin(a, b)
		: n === 1
			? kernelCos(a, b)
			: n === 2
				? -kernelSin(a, b)
				: -kernelCos(a, b);
}

export function cos(x: number): number {
	if (Math.abs(x) <= Math.PI / 4) return kernelCos(x, 0);
	const [n, a, b] = reduce(x);
	return n === 0
		? kernelCos(a, b)
		: n === 1
			? -kernelSin(a, b)
			: n === 2
				? -kernelCos(a, b)
				: kernelSin(a, b);
}

const ATAN_HI = [
	4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1,
	1.570796326794896558
];
const ATAN_LO = [
	2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17,
	6.12323399573676603587e-17
];

function atan(x: number): number {
	const neg = x < 0;
	let a = Math.abs(x);
	let id = -1;
	if (a >= 0.4375) {
		if (a < 1.1875) {
			if (a < 0.6875) {
				id = 0;
				a = (2 * a - 1) / (2 + a);
			} else {
				id = 1;
				a = (a - 1) / (a + 1);
			}
		} else if (a < 2.4375) {
			id = 2;
			a = (a - 1.5) / (1 + 1.5 * a);
		} else {
			id = 3;
			a = -1 / a;
		}
	}
	const z = a * a;
	const w = z * z;
	const s1 =
		z *
		(3.33333333333329318027e-1 +
			w *
				(1.42857142725034663711e-1 +
					w *
						(9.09088713343650656196e-2 +
							w *
								(6.66107313738753120669e-2 +
									w * (4.97687799461593236017e-2 + w * 1.62858201153657823623e-2)))));
	const s2 =
		w *
		(-1.99999999998764832476e-1 +
			w *
				(-1.1111110405462355788e-1 +
					w *
						(-7.69187620504482999495e-2 +
							w * (-5.83357013379057348645e-2 + w * -3.6531572744216915527e-2))));
	const r = id < 0 ? a - a * (s1 + s2) : ATAN_HI[id] - (a * (s1 + s2) - ATAN_LO[id] - a);
	return neg ? -r : r;
}

export function atan2(y: number, x: number): number {
	if (x === 0) return y === 0 ? 0 : y > 0 ? Math.PI / 2 : -Math.PI / 2;
	if (y === 0) return x > 0 ? 0 : Math.PI;
	const z = atan(Math.abs(y / x));
	const r = x > 0 ? z : Math.PI - (z - 1.2246467991473531772e-16);
	return y > 0 ? r : -r;
}

/** 2 to a whole power, exact in the range used here. */
function pow2(k: number): number {
	let r = 1;
	for (let b = k < 0 ? 0.5 : 2, n = Math.abs(k); n; n >>= 1, b *= b) if (n & 1) r *= b;
	return r;
}

export function exp(x: number): number {
	if (x < -700) return 0;
	if (x > 700) return Infinity;
	const k = Math.round(x * 1.442695040888963387);
	const hi = x - k * 6.9314718036912381649e-1;
	const lo = k * 1.90821492927058770002e-10;
	const r = hi - lo;
	const t = r * r;
	const c =
		r -
		t *
			(1.66666666666666019037e-1 +
				t *
					(-2.77777777770155933842e-3 +
						t *
							(6.61375632143793436117e-5 +
								t * (-1.6533902205465251539e-6 + t * 4.13813679705723846039e-8))));
	return (1 - (lo - (r * c) / (2 - c) - hi)) * pow2(k);
}

export function log(x: number): number {
	let k = 0;
	let m = x;
	while (m >= Math.SQRT2) {
		m /= 2;
		k++;
	}
	while (m < Math.SQRT1_2) {
		m *= 2;
		k--;
	}
	const f = m - 1;
	const s = f / (2 + f);
	const z = s * s;
	const w = z * z;
	const r =
		w * (3.999999999940941908e-1 + w * (2.222219843214978396e-1 + w * 1.531383769920937332e-1)) +
		z *
			(6.66666666666673513e-1 +
				w *
					(2.857142874366239149e-1 + w * (1.818357216161805012e-1 + w * 1.479819860511658591e-1)));
	const hfsq = 0.5 * f * f;
	return (
		k * 6.9314718036912381649e-1 - (hfsq - (s * (hfsq + r) + k * 1.90821492927058770002e-10) - f)
	);
}

export function pow(x: number, y: number): number {
	return x <= 0 ? (y === 0 ? 1 : 0) : y === 2 ? x * x : exp(y * log(x));
}

const bits = new DataView(new ArrayBuffer(8));
const SPLIT = 134217729;

/** Length of (x, y), corrected for rounding the way Python's math.hypot is, so games recorded before the port replay the same. */
export function hypot(x: number, y: number): number {
	x = Math.abs(x);
	y = Math.abs(y);
	const max = x > y ? x : y;
	if (max === 0) return 0;
	bits.setFloat64(0, max);
	const e = (bits.getUint32(0) >>> 20) - 1022;
	if (e < -1000) return max;
	bits.setUint32(0, (1023 - e) << 20);
	bits.setUint32(4, 0);
	const scale = bits.getFloat64(0);
	let sum = 1;
	let lost1 = 0;
	let lost2 = 0;
	for (let i = 0; i < 2; i++) {
		const v = (i ? y : x) * scale;
		const p = v * v;
		const t = v * SPLIT;
		const hi = t - (t - v);
		const lo = v - hi;
		lost1 += lo * lo - (p - hi * hi - 2 * hi * lo);
		const s = sum + p;
		lost2 += p - (s - sum);
		sum = s;
	}
	let h = Math.sqrt(sum - 1 + (lost1 + lost2));
	const p = -h * h;
	const t = h * SPLIT;
	const hi = t - (t - h);
	const lo = h - hi;
	lost1 -= lo * lo - (-p - hi * hi - 2 * hi * lo);
	const s = sum + p;
	lost2 += p - (s - sum);
	h += (s - 1 + (lost1 + lost2)) / (2 * h);
	return h / scale;
}

export function radians(deg: number): number {
	return deg * (Math.PI / 180);
}

export function clamp(v: number, lo: number, hi: number): number {
	return v < lo ? lo : v > hi ? hi : v;
}

/** A sum that keeps what each addition rounds off. */
export function sum(values: readonly number[]): number {
	let s = 0;
	let c = 0;
	for (const x of values) {
		const t = s + x;
		c += Math.abs(s) >= Math.abs(x) ? s - t + x : x - t + s;
		s = t;
	}
	return s + c;
}

/** Rounds to `digits` decimals, exact halves to the even digit. */
export function round(v: number, digits = 0): number {
	const k = digits === 2 ? 100 : digits === 1 ? 10 : digits === 0 ? 1 : 10 ** digits;
	const x = v * k;
	const f = x - Math.floor(x);
	if (Math.abs(f - 0.5) > 1e-6) return Math.round(x) / k;
	const twice = v * 2 ** (digits + 1);
	if (!Number.isInteger(twice)) return Number(v.toFixed(digits));
	const lo = Math.floor(x);
	return (lo % 2 === 0 ? lo : lo + 1) / k;
}
