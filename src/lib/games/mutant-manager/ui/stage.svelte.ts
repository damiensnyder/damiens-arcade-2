import { getContext, setContext } from 'svelte';

export const WIDTH = 1440;
export const HEIGHT = 810;

/** How much the stage is scaled, for whatever draws its own pixels. */
export class StageSize {
	scale = $state(1);
}

const KEY = Symbol('stage');
export const provideStage = () => setContext(KEY, new StageSize());
export const useStage = () => getContext<StageSize>(KEY);
