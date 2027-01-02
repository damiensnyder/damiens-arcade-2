// The field in 3D, seen from behind and above the offense. Loaded only by whoever has picked it, because three.js is big.

import {
	BufferGeometry,
	CanvasTexture,
	CapsuleGeometry,
	Color,
	DataTexture,
	DirectionalLight,
	Group,
	HalfFloatType,
	HemisphereLight,
	LatheGeometry,
	LinearFilter,
	LinearMipmapLinearFilter,
	LinearSRGBColorSpace,
	Mesh,
	MeshBasicMaterial,
	MeshLambertMaterial,
	MeshToonMaterial,
	OrthographicCamera,
	PCFSoftShadowMap,
	PerspectiveCamera,
	PlaneGeometry,
	RedFormat,
	RingGeometry,
	Scene as World,
	ShaderMaterial,
	SphereGeometry,
	SplineCurve,
	Sprite,
	SpriteMaterial,
	SRGBColorSpace,
	TorusGeometry,
	Vector2,
	Vector3,
	WebGLRenderer,
	WebGLRenderTarget,
	type Material,
	type Object3D
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Levels } from '../parts.js';
import type { Kit } from '../ui/colors.js';
import { INK_LENGTH } from './ink.js';
import { Ground, inkYards, type Renderer } from './renderer.js';
import {
	MAN_SCALE,
	clamp,
	halfWidth,
	lerp,
	type FieldLook,
	type FieldMan,
	type Scene
} from './scene.js';
import { TURF } from './turf.js';

const FONT = "'Archivo Variable'";
const HIDES = ['#97d47c', '#86cb7c', '#a9d97a', '#7fc588', '#92d18c', '#a0cf6e'];
/** Degrees from straight down. */
const TILT = (28.5 * Math.PI) / 180;
const VIEW = 26;
/** From his feet to the ball in his arm, lying down. */
const FALL = 1.35;
/** Yards beside the sidelines, at the line of scrimmage. */
const MARGIN = 2.3;
type Triple = [number, number, number];

interface Limb {
	upper: Group;
	lower: Group;
}
interface Body {
	root: Group;
	torso: Group;
	head: Group;
	leftArm: Limb;
	rightArm: Limb;
	leftLeg: Limb;
	rightLeg: Limb;
	number: Sprite;
	/** How far he's crouched. */
	crouch: number;
	materials: Material[];
}

export class SolidField implements Renderer {
	readonly canvas = document.createElement('canvas');
	private renderer = new WebGLRenderer({
		canvas: this.canvas,
		antialias: false,
		powerPreference: 'high-performance'
	});
	private world = new World();
	private camera = new PerspectiveCamera(VIEW, 1, 5, 260);
	private sun = new DirectionalLight('#fff4de', 2.3);
	private ground = new Ground();
	private look: FieldLook | null = null;
	private lookKey = '';
	private width = 1;
	private height = 1;
	/** How far up the field the camera looks, and how far away it is. */
	private at: [number, number] | null = null;

	private turf = new CanvasTexture(this.ground.turf);
	private ink = new CanvasTexture(this.ground.ink);
	private field: Mesh;
	private drawing: Mesh;
	private pylons: Mesh[] = [];
	private ball = new Group();
	private ring: Mesh;
	private bodies: Body[] = [];

	private sphere = new SphereGeometry(1, 28, 20);
	private smallSphere = new SphereGeometry(1, 16, 12);
	private capsule = new CapsuleGeometry(1, 1, 6, 16);
	private arch = new TorusGeometry(1, 0.13, 8, 18, Math.PI);
	private trunk = makeTrunk();
	private ramp = makeRamp();

	// the picture is drawn into this first, softened a little, and then put on the screen
	private target = new WebGLRenderTarget(16, 16, {
		samples: 4,
		type: HalfFloatType,
		generateMipmaps: true,
		minFilter: LinearMipmapLinearFilter,
		magFilter: LinearFilter
	});
	private screen = new World();
	private screenCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

	constructor() {
		const { renderer, world, sun } = this;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = PCFSoftShadowMap;
		renderer.outputColorSpace = LinearSRGBColorSpace;
		world.background = new Color('#4f8136');

		const { camera } = sun.shadow;
		Object.assign(camera, { left: -26, right: 26, top: 30, bottom: -30, near: 5, far: 110 });
		sun.shadow.mapSize.set(2048, 2048);
		sun.shadow.bias = -0.0006;
		sun.shadow.normalBias = 0.04;
		sun.castShadow = true;
		world.add(new HemisphereLight('#eaf2fb', '#7f9a5a', 1.15), sun, sun.target);

		for (const texture of [this.turf, this.ink]) {
			texture.colorSpace = SRGBColorSpace;
			texture.anisotropy = 16;
		}
		this.field = new Mesh(
			new PlaneGeometry(TURF.width, TURF.length),
			new MeshLambertMaterial({ map: this.turf })
		);
		this.field.rotation.x = -Math.PI / 2;
		this.field.position.z = 20;
		this.field.receiveShadow = true;
		this.drawing = new Mesh(
			new PlaneGeometry(1, INK_LENGTH),
			new MeshBasicMaterial({ map: this.ink, transparent: true, depthWrite: false })
		);
		this.drawing.rotation.x = -Math.PI / 2;
		this.drawing.position.set(0, 0.03, 20);
		this.drawing.renderOrder = 1;
		world.add(this.field, this.drawing);

		const orange = this.toon('#f08a24');
		for (const z of [0, -8, 40, 48])
			for (const side of [-1, 1]) {
				const p = new Mesh(new CapsuleGeometry(0.17, 0.6, 4, 10), orange);
				p.position.set(side, 0.45, z);
				p.castShadow = true;
				this.pylons.push(p);
			}
		world.add(...this.pylons);

		const leather = new Mesh(this.sphere, this.toon('#9a5024'));
		leather.scale.set(0.18, 0.18, 0.3);
		leather.castShadow = true;
		this.ball.add(leather);
		for (const z of [-0.15, 0.15]) {
			const stripe = new Mesh(
				new TorusGeometry(0.148, 0.022, 6, 18),
				new MeshLambertMaterial({ color: '#fff' })
			);
			stripe.position.z = z;
			this.ball.add(stripe);
		}
		this.ball.scale.setScalar(1.65);
		this.ring = new Mesh(
			new RingGeometry(0.62, 0.8, 36),
			new MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.8, depthWrite: false })
		);
		this.ring.rotation.x = -Math.PI / 2;
		world.add(this.ball, this.ring);
		this.screen.add(new Mesh(new PlaneGeometry(2, 2), finish(this.target)));
	}

	resize(width: number, height: number, pixels: number): void {
		Object.assign(this, { width, height });
		const k = clamp(pixels, 0.6, 1.75);
		const [w, h] = [Math.round(width * k), Math.round(height * k)];
		this.renderer.setSize(w, h, false);
		this.target.setSize(w, h);
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
	}

	async dress(look: FieldLook): Promise<void> {
		if (await this.ground.paint(look)) {
			this.turf.dispose();
			this.turf.needsUpdate = true;
			this.at = null;
		}
		const key = JSON.stringify(look);
		if (key === this.lookKey) return;
		this.lookKey = key;
		for (const body of this.bodies) this.remove(body);
		this.bodies = look.teams.flatMap(({ kit, men }, team) =>
			men.map((levels, i) => this.build(levels, kit, i, team))
		);
		const half = halfWidth(men(look));
		for (const p of this.pylons) p.position.x = Math.sign(p.position.x) * (half + 0.25);
		this.look = look;
	}

	toField(x: number, y: number) {
		const v = new Vector3((x / this.width) * 2 - 1, 1 - (y / this.height) * 2, 0.5);
		v.unproject(this.camera);
		const from = this.camera.position;
		const k = -from.y / (v.y - from.y);
		return { x: from.x + (v.x - from.x) * k, y: -(from.z + (v.z - from.z) * k) };
	}

	toPicture(x: number, y: number, up = 0) {
		const v = new Vector3(x, up, -y).project(this.camera);
		return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
	}

	dispose(): void {
		for (const body of this.bodies) this.remove(body);
		for (const world of [this.world, this.screen])
			world.traverse((o) => {
				if (!(o instanceof Mesh)) return;
				o.geometry.dispose();
				(o.material as Material).dispose();
			});
		for (const g of [this.sphere, this.smallSphere, this.capsule, this.arch, this.trunk])
			g.dispose();
		for (const t of [this.turf, this.ink, this.ramp, this.target]) t.dispose();
		this.renderer.dispose();
	}

	// ---------- the men

	private toon = (color: string) => new MeshToonMaterial({ color, gradientMap: this.ramp });

	/** Molded like a rubber toy: few parts, all round, sized by what he's made of. */
	private build(levels: Levels, kit: Kit, index: number, team: number): Body {
		/** The levels as they were when the figure was designed, from 2 to 5. */
		const size = (level: number) => 2 + (level - 1) * 0.46;
		const abs = size(levels.abs);
		const jersey = this.toon(kit.jersey);
		const helmet = this.toon(kit.helmet);
		const pants = this.toon(kit.pants);
		const shoe = this.toon('#24262b');
		const mask = this.toon(team ? '#3a3d44' : '#d9dce0');
		const skin = this.toon(HIDES[(index * 5 + team * 3 + 1) % HIDES.length]);
		const add = (
			parent: Group,
			geometry: BufferGeometry,
			material: Material,
			at: Triple,
			scale: Triple,
			turn: Triple = [0, 0, 0]
		) => {
			const m = new Mesh(geometry, material);
			m.position.set(...at);
			m.scale.set(...scale);
			m.rotation.set(...turn);
			parent.add(m);
		};
		const root = new Group();
		const group = (parent: Group, ...at: Triple) => {
			const g = new Group();
			g.position.set(...at);
			parent.add(g);
			return g;
		};

		const wide = 0.43 + abs * 0.036;
		const torso = group(root, 0, 0.92, 0);
		add(torso, this.trunk, jersey, [0, 0, 0], [0.9 + abs * 0.06, 0.9, 1.02 + abs * 0.04]);
		add(torso, this.sphere, jersey, [0, 0.57, 0], [wide + 0.16, 0.25, 0.33]);
		add(torso, this.sphere, pants, [0, -0.02, 0], [0.34, 0.2, 0.28]);
		const head = group(torso, 0, 1.02, -0.05);
		add(head, this.sphere, helmet, [0, 0.03, 0.02], [0.385, 0.385, 0.41]);
		add(head, this.sphere, skin, [0, -0.08, -0.16], [0.25, 0.22, 0.25]);
		for (const [y, r] of [
			[-0.07, 0.34],
			[-0.21, 0.315]
		])
			add(head, this.arch, mask, [0, y, -0.13], [r, r * 0.92, r], [-Math.PI / 2, 0, 0]);

		const arm = (side: number): Limb => {
			// he throws with the right
			const r = side > 0 ? 0.1 + size(levels.arms) * 0.018 + abs * 0.006 : 0.105 + abs * 0.015;
			const upper = group(torso, side * (wide + 0.06), 0.56, 0);
			add(upper, this.capsule, skin, [0, -0.2, 0], [r, 0.23, r]);
			const lower = group(upper, 0, -0.4, 0);
			add(lower, this.capsule, skin, [0, -0.15, 0], [r * 0.95, 0.2, r * 0.95]);
			add(lower, this.smallSphere, skin, [0, -0.38, -0.01], [r * 1.25, r * 1.2, r * 1.25]);
			return { upper, lower };
		};
		const leg = (side: number): Limb => {
			const upper = group(root, side * 0.19, 0.92, 0);
			add(upper, this.capsule, pants, [0, -0.21, 0], [0.185, 0.2, 0.195]);
			const lower = group(upper, 0, -0.43, 0);
			add(lower, this.capsule, skin, [0, -0.18, 0], [0.13, 0.2, 0.14]);
			add(lower, this.smallSphere, shoe, [0, -0.42, -0.07], [0.145, 0.11, 0.25]);
			return { upper, lower };
		};
		const limbs = {
			leftArm: arm(-1),
			rightArm: arm(1),
			leftLeg: leg(-1),
			rightLeg: leg(1)
		};
		joinMeshes(root);
		root.scale.setScalar(1.24 * MAN_SCALE);

		const number = new Sprite(
			new SpriteMaterial({
				map: numberTexture(index + 1, kit.helmetNumber),
				transparent: true,
				depthWrite: false
			})
		);
		number.renderOrder = 5;
		number.scale.setScalar(0.98 * MAN_SCALE);
		this.world.add(root, number);
		const materials = [jersey, helmet, pants, shoe, mask, skin];
		return { root, torso, head, ...limbs, number, crouch: 0, materials };
	}

	private remove(body: Body): void {
		this.world.remove(body.root, body.number);
		body.root.traverse((o) => o instanceof Mesh && o.geometry.dispose());
		body.materials.forEach((m) => m.dispose());
		body.number.material.map?.dispose();
		body.number.material.dispose();
	}

	private pose(m: FieldMan, b: Body, { set, time }: Scene, hasBall: boolean): void {
		const run = Math.min(1, m.speed / 5);
		const angle = m.stride * 0.95;
		const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
		const { down, grip } = m;
		const up = 1 - down;
		const S = (b.crouch = lerp(b.crouch, set && m.speed < 0.6 ? 1 : 0, 0.12));
		const { root, torso, head } = b;
		const bounce = m.celebrating ? Math.abs(Math.sin(time * 7)) * 0.55 : Math.abs(cos) * 0.07 * run;
		root.position.set(m.x, bounce * 1.3, -m.y);
		root.rotation.set(0, -m.facing, 0);
		if (down) {
			// the man with the ball always falls the way he's going
			const way = hasBall || m.index % 3 ? 1 : -1;
			root.rotateX(-1.42 * down * way);
			root.position.y += 0.28 * MAN_SCALE * down;
			// his feet go out from under him, so that he comes down where he was tackled and not a man's length past it
			const back = way * FALL * down;
			root.position.x -= Math.sin(m.facing) * back;
			root.position.z += Math.cos(m.facing) * back;
		}
		torso.rotation.set(-(0.08 + run * 0.34 + grip * 0.42 + S * 0.45) * up, sin * 0.16 * run, 0);
		torso.position.y = 0.92 - (S * 0.12 + grip * 0.1);
		head.rotation.x = run * 0.2 + grip * 0.25 + S * 0.38;

		const leg = ({ upper, lower }: Limb, side: number) => {
			const bent = (S + grip * 0.7) * (1 - run);
			upper.rotation.x = side * sin * 0.95 * run + bent * 0.42 + down * side * 0.3;
			upper.rotation.z = -side * (0.05 + (S + grip) * 0.14 + down * 0.25);
			lower.rotation.x = -(Math.max(0, -side * cos) * 1.45 + 0.15) * run - bent * 0.75;
		};
		leg(b.leftLeg, 1);
		leg(b.rightLeg, -1);

		const arm = ({ upper, lower }: Limb, side: number) => {
			let x = -side * sin * run + 0.1;
			let elbow = 1.35 * run + 0.25;
			let z = 0.14;
			if (S > 0.02) {
				x = lerp(x, 0.95, S);
				elbow = lerp(elbow, 0.25, S);
			}
			if (grip > 0.02) {
				x = lerp(x, 1.75, grip);
				elbow = lerp(elbow, 0.35 + 0.25 * Math.sin(time * 9 + m.index), grip);
				z = lerp(z, 0.12, grip);
			}
			if (hasBall && side < 0) {
				x = lerp(x, 0.55, 0.8);
				elbow = 1.75;
				z = 0.1;
			}
			if (m.celebrating) {
				x = 3;
				elbow = 0.15;
				z = -0.35;
			}
			if (down) {
				// the ball is out beside his shoulder, where it can be seen
				const holds = hasBall && side < 0;
				const k = Math.min(1, down * 2);
				x = lerp(x, holds ? 0.3 : 2.2, k);
				elbow = lerp(elbow, holds ? 0.2 : 0.5, k);
				z = lerp(z, holds ? 1.2 : 0.6, k);
			}
			upper.rotation.set(x, 0, -side * z);
			lower.rotation.x = elbow;
		};
		arm(b.leftArm, 1);
		arm(b.rightArm, -1);
	}

	// ---------- a picture

	/** Both sidelines are just inside the picture at the line of scrimmage, and the end zone never leaves it. */
	private aim({ size, line, live, ball }: Scene): [number, number] {
		const half = (VIEW * Math.PI) / 360;
		const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
		const across = 2 * halfWidth(size) + MARGIN;
		const near = across / (2 * Math.tan(half) * this.camera.aspect);
		const below = (d: number) => d * (sin - cos * Math.tan(TILT - half));
		const above = (d: number) => d * (cos * Math.tan(TILT + half) - sin);
		let y = line + 6;
		let distance = near;
		for (let i = 0; i < 4; i++) {
			y = Math.min(line - 12.5 + below(distance), 10.5 - above(distance));
			distance = near + (y - line) * sin;
		}
		if (live && ball) y = Math.min(Math.max(y, ball.y - 6), 10.5 - above(distance));
		return [y, distance];
	}

	draw(scene: Scene, seconds: number): void {
		const { camera, sun, ground } = this;
		if (!this.look || this.bodies.length !== scene.men.length) return;
		if (ground.paintInk(scene)) {
			const { width } = this.ground.ink;
			if (this.ink.userData.width !== width) {
				this.ink.userData.width = width;
				this.ink.dispose();
				this.drawing.scale.x = inkYards(scene);
			}
			this.ink.needsUpdate = true;
		}
		if (ground.turn(scene)) {
			this.field.rotation.z = ground.turned ? Math.PI : 0;
			if (scene.cut) this.at = null;
			else if (this.at) this.at[0] = -40 - this.at[0];
		}
		const to = this.aim(scene);
		const k = 1 - Math.exp(-seconds * 3);
		this.at = this.at ? [lerp(this.at[0], to[0], k), lerp(this.at[1], to[1], k)] : to;
		const [y, distance] = this.at;
		const swing = ground.swing(seconds);
		const [sx, cx] = [Math.sin(swing), Math.cos(swing)];
		const [st, ct] = [Math.sin(TILT), Math.cos(TILT)];
		camera.position.set(distance * st * sx, distance * ct, -y + distance * st * cx);
		camera.up.set(-ct * sx, st, -ct * cx);
		camera.lookAt(0, 0, -y);
		camera.updateMatrixWorld();
		sun.position.set(-13 * cx + 6 * sx, 34, -y + 13 * sx + 6 * cx);
		sun.target.position.set(0, 0, -y);
		const toCamera = new Vector3(st * sx, ct, st * cx);

		const { ball, target, time } = scene;
		scene.men.forEach((m, i) => {
			const b = this.bodies[i];
			this.pose(m, b, scene, ball?.holder === m);
			b.root.updateMatrixWorld(true);
			b.head.getWorldPosition(b.number.position);
			b.number.position.y += 0.04;
			b.number.position.addScaledVector(toCamera, 0.64 * MAN_SCALE);
		});

		this.ball.visible = !!ball;
		if (ball?.holder) {
			const { holder } = ball;
			const { lower } = this.bodies[scene.men.indexOf(holder)].rightArm;
			this.ball.position.set(-0.05, -0.32, -0.14);
			lower.localToWorld(this.ball.position).addScaledVector(toCamera, 0.25);
			this.ball.position.y = Math.max(0.3, this.ball.position.y);
			if (holder.celebrating) this.ball.position.x += 0.55;
			this.ball.rotation.set(0.3, 0.5 - holder.facing, 0);
		} else if (ball) {
			this.ball.position.set(ball.x, ball.waiting ? 0.36 : 0.8 + ball.height * 1.1, -ball.y);
			if (ball.waiting) this.ball.rotation.set(0, 0, 0);
			else if (target)
				this.ball.rotation.set(0, Math.atan2(ball.x - target.x, target.y - ball.y), time * 16);
			else this.ball.rotation.set((ball.x + ball.y) * 2, time * 3, 0);
		}
		this.ring.visible = !!target;
		if (target) {
			this.ring.position.set(target.x, 0.05, -target.y);
			this.ring.scale.setScalar(1.3 + ((time * 2) % 1) * 0.35);
		}
		this.renderer.setRenderTarget(this.target);
		this.renderer.render(this.world, camera);
		this.renderer.setRenderTarget(null);
		this.renderer.render(this.screen, this.screenCamera);
	}
}

const men = (look: FieldLook) => look.teams[0].men.length as Scene['size'];

function makeTrunk(): BufferGeometry {
	const outline = [
		[0, -0.04],
		[0.2, -0.03],
		[0.29, 0.04],
		[0.33, 0.18],
		[0.36, 0.36],
		[0.4, 0.54],
		[0.36, 0.7],
		[0.2, 0.81],
		[0, 0.84]
	].map(([x, y]) => new Vector2(x, y));
	const g = new LatheGeometry(new SplineCurve(outline).getPoints(22), 28);
	g.scale(1, 1, 0.8);
	g.computeVertexNormals();
	return g;
}

/** Few, soft steps from shade to light. */
function makeRamp(): DataTexture {
	const ramp = new DataTexture(new Uint8Array([140, 176, 218, 250, 255, 255]), 6, 1, RedFormat);
	ramp.minFilter = ramp.magFilter = LinearFilter;
	ramp.needsUpdate = true;
	return ramp;
}

function numberTexture(n: number, color: string): CanvasTexture {
	const size = 128;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const c = canvas.getContext('2d')!;
	c.font = `900 ${size * 0.8}px ${FONT}`;
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.fillStyle = color;
	c.fillText(String(n), size / 2, size * 0.54);
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

/** Joins the pieces that move together and have the same color, so that 22 men stay quick to draw. */
function joinMeshes(group: Group): void {
	const pieces = new Map<Material, Mesh[]>();
	for (const child of [...group.children] as Object3D[]) {
		if (child instanceof Mesh) {
			const list = pieces.get(child.material);
			if (list) list.push(child);
			else pieces.set(child.material, [child]);
		} else if (child instanceof Group) joinMeshes(child);
	}
	for (const [material, meshes] of pieces) {
		const parts = meshes.map((m) => {
			m.updateMatrix();
			return m.geometry.clone().applyMatrix4(m.matrix);
		});
		group.remove(...meshes);
		const joined = new Mesh(mergeGeometries(parts), material);
		parts.forEach((g) => g.dispose());
		joined.castShadow = true;
		group.add(joined);
	}
}

function finish(target: WebGLRenderTarget): ShaderMaterial {
	return new ShaderMaterial({
		uniforms: { picture: { value: target.texture } },
		depthTest: false,
		depthWrite: false,
		vertexShader: `
			varying vec2 at;
			void main() {
				at = uv;
				gl_Position = vec4(position.xy, 0., 1.);
			}`,
		fragmentShader: `
			varying vec2 at;
			uniform sampler2D picture;
			void main() {
				vec3 c = mix(texture2D(picture, at).rgb, textureLod(picture, at, 1.).rgb, .16);
				c = clamp(c, 0., 1.);
				c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
				gl_FragColor = vec4(c, 1.);
			}`
	});
}
