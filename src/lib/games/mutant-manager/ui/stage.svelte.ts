import { getContext, setContext } from 'svelte';

/** What the screens were laid out for. The stage is never smaller. */
const WIDTH = 1440;
const HEIGHT = 810;
/** On a screen of another shape it grows one way or the other, as far as 4:3 or 20:9. Past that there are bars. */
const WIDEST = 1800;
const TALLEST = 1080;
/** On a narrow phone it stays large enough to read, and scrolls sideways. */
const PHONE = 600;
const SMALLEST = 0.5;

const between = (low: number, v: number, high: number) => Math.min(high, Math.max(low, v));

/** The size of the stage in its own pixels, and how much it's scaled. */
export class StageSize {
	scale = $state(1);
	width = $state(WIDTH);
	height = $state(HEIGHT);
	/** How much wider and taller it is than the screens were laid out for. */
	wider = $derived(this.width - WIDTH);
	taller = $derived(this.height - HEIGHT);
	/** How much of the width the football field takes, on the screens that have one. */
	field = $derived(772 + Math.round(this.wider * 0.3));

	fit(width: number, height: number): void {
		const whole = Math.min(width / WIDTH, height / HEIGHT);
		this.scale = width < PHONE ? Math.max(whole, SMALLEST) : whole;
		this.width = between(WIDTH, Math.floor(width / this.scale), WIDEST);
		this.height = between(HEIGHT, Math.floor(height / this.scale), TALLEST);
	}

	/** The same for styles. */
	get style(): string {
		const { width, height, wider, taller, field } = this;
		return Object.entries({ width, height, wider, taller, field })
			.map(([name, value]) => `--${name}:${value}px`)
			.join(';');
	}
}

const KEY = Symbol('stage');
export const provideStage = () => setContext(KEY, new StageSize());
export const useStage = () => getContext<StageSize>(KEY);

/** Two teams side by side with their levels between them, down to a bar along the bottom. */
export function matchupSizes({ width, taller }: StageSize, count: number) {
	const side = (width - 104) / 2;
	const figures = 180 + Math.round(taller * 0.5);
	const tall = Math.min(figures + 8, (side / count) * 2.35);
	const row = 27 + Math.floor((taller * 0.5) / 9);
	return {
		/** One of the pictures. */
		tall,
		wide: tall * 0.618,
		/** A row of levels. */
		row,
		style: `--side:${side}px;--figures:${figures}px;--row:${row}px`
	};
}
