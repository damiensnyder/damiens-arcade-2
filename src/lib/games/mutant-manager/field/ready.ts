// three.js, the painted grass and the shaders take about a second. So a field is made ahead, on the screen before it's
// needed, and the 3D one is kept for the next game.

import type { FieldView } from '../storage.js';
import type { FieldLook } from './scene.js';
import type { SolidField } from './solid.js';
import { dropGrass, grass } from './turf.js';

/** Before it starts, so that the screen that's being opened comes first. */
const DELAY = 150;

let kept: SolidField | null = null;
let wanted: { view: FieldView; look: FieldLook } | null = null;
let preparing: Promise<void> | null = null;
let hurry = () => {};
/** Some browsers can't do 3D. The screen with the field deals with that, so it isn't tried ahead again. */
let unable = false;

const make = async () => new (await import('./solid.js')).SolidField();

function takeKept(): SolidField | null {
	const field = kept;
	kept = null;
	if (!field?.lost) return field;
	field.dispose();
	return null;
}

/** The one that was kept or is being made, or a new one. */
export async function takeSolid(): Promise<SolidField> {
	wanted = null;
	hurry();
	await preparing;
	return takeKept() ?? make();
}

export function giveBack(field: SolidField): void {
	if (kept || field.lost) return field.dispose();
	field.reset();
	kept = field;
}

/** Gets a field ready while another screen is shown. */
export function prepareField(view: FieldView, look: FieldLook): void {
	wanted = { view, look };
	preparing ??= prepare().finally(() => (preparing = null));
}

async function prepare(): Promise<void> {
	while (wanted) {
		const next = wanted;
		await new Promise<void>((done) => {
			hurry = done;
			setTimeout(done, DELAY);
		});
		// by now it may be another one, or none
		if (wanted !== next) continue;
		wanted = null;
		try {
			if (next.view !== '3d') await grass();
			else if (!unable) {
				const field = takeKept() ?? (await make());
				await field.warmUp(next.look);
				giveBack(field);
			}
		} catch {
			unable = true;
		}
	}
}

/** Nobody is going to need one soon. */
export async function dropFields(): Promise<void> {
	wanted = null;
	hurry();
	await preparing;
	takeKept()?.dispose();
	dropGrass();
}
