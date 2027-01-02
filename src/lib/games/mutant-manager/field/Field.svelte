<!-- Shows a scene, and keeps it moving. -->
<script lang="ts">
	import type { FieldView } from '../storage.js';
	import { useStage } from '../ui/stage.svelte.js';
	import { MARGIN, TILT, VIEW, aimFlat, aimSolid } from './camera.js';
	import { FlatField } from './flat.js';
	import { giveBack, takeSolid } from './ready.js';
	import { manAt, type Renderer } from './renderer.js';
	import { halfWidth, type FieldLook, type FieldPoint, type Scene } from './scene.js';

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
	/** Until then plain stripes and lines stand in for it. */
	let drawn = $state(false);
	let following = false;

	$effect(() => {
		let gone = false;
		const start = (r: Renderer) => {
			holder.replaceChildren(r.canvas);
			renderer = r;
		};
		let letGo = () => {};
		const flat = () => start(new FlatField(view === 'basic'));
		if (view === '3d')
			takeSolid()
				.then((solid) => {
					if (gone) return giveBack(solid);
					letGo = () => giveBack(solid);
					start(solid);
				})
				.catch((e) => {
					// some browsers can't do 3D
					console.error(e);
					if (!gone) flat();
				});
		else flat();
		return () => {
			gone = true;
			renderer = null;
			drawn = false;
			letGo();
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
			if (renderer?.draw(scene, seconds)) drawn = true;
			frame = requestAnimationFrame(next);
		});
		return () => cancelAnimationFrame(frame);
	});

	/** Lays the stand-in right where the field will be. It starts half a yard past the end zone. */
	const plane = $derived.by(() => {
		let yard: number;
		let middle: number;
		let depth = 0;
		if (view === '3d') {
			const [y, distance] = aimSolid(scene, width / height);
			depth = height / 2 / Math.tan((VIEW * Math.PI) / 360);
			[yard, middle] = [depth / distance, y];
		} else {
			yard = width / (2 * halfWidth(scene.size) + MARGIN);
			middle = aimFlat(scene, height / yard) - height / yard / 2;
		}
		const above = (8.5 - middle) * yard;
		return {
			yard: yard + 'px',
			width: 2 * halfWidth(scene.size) + 1,
			top: height / 2 - above + 'px',
			origin: `50% ${above}px`,
			turn: depth ? `perspective(${depth}px) rotateX(${TILT}rad)` : 'none'
		};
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
	class="field"
	style:width="{width}px"
	style:height="{height}px"
	style:cursor
	style:touch-action={onpress ? 'none' : undefined}
	onpointerdown={(e) => {
		if (!renderer || !onpress?.(locate(e))) return;
		following = true;
		e.currentTarget.setPointerCapture(e.pointerId);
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
>
	{#if !drawn}
		<div
			class="plain"
			style:--yard={plane.yard}
			style:--end={look.endZone}
			style:width="calc({plane.width} * var(--yard))"
			style:top={plane.top}
			style:transform-origin={plane.origin}
			style:transform="translateX(-50%) {plane.turn}"
		></div>
	{/if}
	<div class="picture" class:drawn bind:this={holder}></div>
</div>

<style>
	.field {
		position: relative;
		overflow: hidden;
		background: #4f8136;
	}

	.plain {
		position: absolute;
		left: 50%;
		height: calc(57 * var(--yard));
		border: calc(var(--yard) / 2) solid #f0f2ea;
		background:
			linear-gradient(
				var(--end) calc(8 * var(--yard)),
				transparent calc(8 * var(--yard)) calc(48 * var(--yard)),
				var(--end) calc(48 * var(--yard))
			),
			linear-gradient(
					#f0f2ea calc(0.1 * var(--yard)),
					#5f9643 calc(0.1 * var(--yard)) calc(4.9 * var(--yard)),
					#f0f2ea calc(4.9 * var(--yard)) calc(5.1 * var(--yard)),
					#518638 calc(5.1 * var(--yard)) calc(9.9 * var(--yard)),
					#f0f2ea calc(9.9 * var(--yard))
				)
				0 calc(8 * var(--yard)) / 100% calc(10 * var(--yard));
		background-origin: padding-box;
	}

	.picture {
		position: absolute;
		inset: 0;
		visibility: hidden;
	}

	.picture.drawn {
		visibility: visible;
	}

	.picture :global(canvas) {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
