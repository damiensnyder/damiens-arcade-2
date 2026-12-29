<!-- Shows a scene, and keeps it moving. -->
<script lang="ts">
	import type { FieldView } from '../storage.js';
	import { useStage } from '../ui/stage.svelte.js';
	import { FlatField } from './flat.js';
	import { manAt, type Renderer } from './renderer.js';
	import type { FieldLook, FieldPoint, Scene } from './scene.js';

	interface Props {
		scene: Scene;
		look: FieldLook;
		view: FieldView;
		/** All that's over the field on the stage. */
		above?: number;
		cursor?: string;
		/** Hands back whether to go on following the pointer. */
		onpress?: (at: FieldPoint) => boolean | void;
		onmove?: (at: FieldPoint) => void;
		onrelease?: () => void;
	}
	let {
		scene,
		look,
		view,
		above = 0,
		cursor = 'default',
		onpress,
		onmove,
		onrelease
	}: Props = $props();

	const stage = useStage();
	const width = $derived(stage.field);
	const height = $derived(stage.height - above);
	let holder: HTMLDivElement;
	let renderer = $state.raw<Renderer | null>(null);
	let following = false;

	$effect(() => {
		let gone = false;
		let made: Renderer | null = null;
		const start = (r: Renderer) => {
			if (gone) return r.dispose();
			holder.replaceChildren(r.canvas);
			renderer = made = r;
		};
		const flat = () => start(new FlatField(view === 'basic'));
		if (view === '3d')
			import('./solid.js')
				.then(({ SolidField }) => start(new SolidField()))
				.catch((e) => {
					// some browsers can't do 3D
					console.error(e);
					flat();
				});
		else flat();
		return () => {
			gone = true;
			renderer = null;
			made?.dispose();
		};
	});

	$effect(() => {
		renderer?.resize(width, height, stage.scale * Math.min(devicePixelRatio, 2));
	});

	$effect(() => {
		void renderer?.dress(look);
	});

	$effect(() => {
		let last = 0;
		let frame = requestAnimationFrame(function next(now) {
			const seconds = last ? Math.min(0.05, (now - last) / 1000) : 0;
			last = now;
			scene.tick(seconds);
			renderer?.draw(scene, seconds);
			frame = requestAnimationFrame(next);
		});
		return () => cancelAnimationFrame(frame);
	});

	function locate(e: PointerEvent): FieldPoint {
		const box = holder.getBoundingClientRect();
		const x = ((e.clientX - box.left) / box.width) * width;
		const y = ((e.clientY - box.top) / box.height) * height;
		return { ...renderer!.toField(x, y), man: manAt(renderer!, scene, x, y) };
	}
</script>

<!-- Everything that can be done on the field can also be done beside it. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={holder}
	style:width="{width}px"
	style:height="{height}px"
	style:cursor
	style:touch-action={onpress ? 'none' : undefined}
	onpointerdown={(e) => {
		if (!renderer || !onpress?.(locate(e))) return;
		following = true;
		holder.setPointerCapture(e.pointerId);
	}}
	onpointermove={(e) => following && onmove?.(locate(e))}
	onpointerup={() => {
		if (following) onrelease?.();
		following = false;
	}}
	onpointercancel={() => {
		if (following) onrelease?.();
		following = false;
	}}
></div>

<style>
	div {
		overflow: hidden;
		background: #4f8136;
	}

	div :global(canvas) {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
