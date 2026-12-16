/** The 3D view. It is loaded only in the browser. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { jet as jetModel, launcher, missile as missileModel } from './models.ts';
import { gridStep, skinOf, sliceOf, type Point, type Point3, type Solid } from './solids.ts';

export type Camera = 'open' | 'side' | 'top';
/** What stands at the origin. */
export type Home = 'launcher' | 'jet';

export interface Frame {
	home: Home;
	/** Farthest distance and altitude shown, in kilometres. */
	extent: number;
	height: number;
	/** Factor by which altitudes are stretched. */
	stretch: number;
}
export interface Target {
	at: Point3;
	/** Which way it flies, along x and z. */
	heading: [x: number, z: number];
	/** Kilometres per second. */
	speed: number;
}
/** A flight in the upright plane through the launcher and the target. */
export interface Trail {
	colour: string;
	/** Distance and altitude in kilometres at even steps of time. */
	path: Point[];
	step: number;
}
/** A slice that turns around the launcher as its antenna does. */
export interface Sweep {
	colour: string;
	profile: Point[];
	/** Degrees to either side of straight ahead, or 180 for a full circle. */
	half: number;
	/** Seconds for one turn, or for one pass from side to side. */
	period: number;
}

const DEG = Math.PI / 180;
/** Lengths of the models on screen, in pixels. Zooming does not change them, but they shrink when the target is close enough to overlap the model at the origin. */
const PIXELS = { home: 62, target: 60, missile: 38 };

const colourIn = (host: HTMLElement, colour: string) => {
	const name = /^var\((--[\w-]+)\)$/.exec(colour)?.[1];
	return new THREE.Color(name ? getComputedStyle(host).getPropertyValue(name).trim() : colour);
};

/** A thin shell, clear where it faces the viewer and denser towards its rim, so that its shape can be seen. */
function shell(colour: THREE.Color, opacity: number): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		uniforms: { colour: { value: colour }, opacity: { value: opacity } },
		vertexShader: `varying vec3 vNormal; varying vec3 vView;
			void main() { vec4 seen = modelViewMatrix * vec4(position, 1.0); vNormal = normalize(normalMatrix * normal); vView = normalize(-seen.xyz); gl_Position = projectionMatrix * seen; }`,
		fragmentShader: `uniform vec3 colour; uniform float opacity; varying vec3 vNormal; varying vec3 vView;
			void main() { float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.5); gl_FragColor = vec4(colour, opacity * (0.35 + 2.4 * rim));
#include <colorspace_fragment>
			}`,
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide
	});
}

export function createStage(host: HTMLElement, marker: HTMLElement, events: { move: (at: Point3) => void; drag: (on: boolean) => void }) {
	const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
	renderer.setPixelRatio(Math.min(2, devicePixelRatio));
	const labels = new CSS2DRenderer();
	labels.domElement.className = 'labels';
	host.append(renderer.domElement, labels.domElement);

	const scene = new THREE.Scene();
	const sun = new THREE.DirectionalLight('#ffffff', 2.4);
	sun.position.set(0.4, 1, 0.6);
	scene.add(new THREE.HemisphereLight('#ffffff', '#5a625c', 1.9), sun);
	const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 5000);
	const controls = new OrbitControls(camera, renderer.domElement);
	// A finger moving up or down scrolls the page; sideways turns the view.
	renderer.domElement.style.touchAction = 'pan-y';

	/** `plane` turns with the target, so that slices and flights always lie in its direction. */
	const layers = { grid: new THREE.Group(), skins: new THREE.Group(), level: new THREE.Group(), plane: new THREE.Group(), trails: new THREE.Group(), sweeps: new THREE.Group(), stem: new THREE.Group() };
	scene.add(...Object.values(layers));

	const size = new THREE.Vector2(1, 1);
	let frame: Frame = { home: 'launcher', extent: 10, height: 10, stretch: 1 };
	let target: Target = { at: [5, 2, 0], heading: [-1, 0], speed: 0 };
	/** Animation time in seconds, for the antennas and for the missiles. */
	let turning = 0;
	let flying = 0;
	let waiting = 0;
	/** Models with the length each has on screen. */
	const models = new Map<THREE.Object3D, number>();

	const up = (y: number) => y * frame.stretch;
	const lift = ([x, y, z]: Point3): Point3 => [x, up(y), z];
	const draw = () => {
		waiting = 0;
		const perPixel = (2 * Math.tan((camera.fov / 2) * DEG)) / size.y;
		const apart = Math.hypot(...lift(target.at)) / (camera.position.length() * perPixel);
		const fit = Math.min(1, Math.max(0.5, (apart * 1.6) / (PIXELS.home + PIXELS.target)));
		for (const [model, pixels] of models) model.scale.setScalar(Math.max(1e-6, camera.position.distanceTo(model.position) * perPixel * pixels * fit));
		renderer.render(scene, camera);
		labels.render(scene, camera);
	};
	const redraw = () => {
		waiting ||= requestAnimationFrame(draw);
	};
	controls.addEventListener('change', redraw);

	function release(root: THREE.Object3D) {
		root.traverse((part) => {
			if (part instanceof CSS2DObject) part.element.remove();
			else if (part instanceof THREE.Mesh) {
				part.geometry.dispose();
				(part.material as THREE.Material).dispose();
			}
		});
	}
	function empty(group: THREE.Group) {
		for (const child of [...group.children]) {
			release(child);
			group.remove(child);
		}
	}
	function line(points: Point3[], colour: THREE.Color, width: number, opacity = 1, dashed = false): Line2 {
		const geometry = new LineGeometry();
		geometry.setPositions(points.flatMap(lift));
		const dash = frame.extent / 70;
		const material = new LineMaterial({ color: colour, linewidth: width, transparent: true, opacity, dashed, dashSize: dash, gapSize: dash * 0.7, depthWrite: false });
		material.resolution.copy(size);
		const made = new Line2(geometry, material);
		if (dashed) made.computeLineDistances();
		return made;
	}
	function label(text: string, at: Point3, className = 'tick'): CSS2DObject {
		const element = document.createElement('span');
		element.className = className;
		element.textContent = text;
		const made = new CSS2DObject(element);
		made.position.set(...lift(at));
		return made;
	}
	const ring = (radius: number, y = 0) => Array.from({ length: 129 }, (_, i): Point3 => [radius * Math.cos((i / 64) * Math.PI), y, radius * Math.sin((i / 64) * Math.PI)]);
	const sheet = (colour: THREE.Color, opacity: number) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
	/** A flat outline standing in x and y, or lying in x and z. */
	function flat(outline: Point3[], level: boolean): THREE.BufferGeometry {
		const geometry = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, y, z]) => new THREE.Vector2(x, level ? z : up(y)))));
		if (level) geometry.rotateX(Math.PI / 2);
		return geometry;
	}

	// ---- what stands at the origin, and the target
	const truck = launcher();
	const own = jetModel('#8f9aa3');
	models.set(truck.body, PIXELS.home).set(own, PIXELS.home);
	const plane = jetModel('#c3ccd2');
	models.set(plane, PIXELS.target);
	const handle = new CSS2DObject(marker);
	scene.add(truck.body, own, plane, handle);

	function grid() {
		empty(layers.grid);
		const ink = colourIn(host, 'var(--ink-3)');
		const { extent, height, home } = frame;
		const step = gridStep(extent, 4);
		const floor = new THREE.Mesh(new THREE.CircleGeometry(extent * 1.02, 96).rotateX(-Math.PI / 2), sheet(colourIn(host, 'var(--ink-3)'), home === 'launcher' ? 0.13 : 0.05));
		floor.renderOrder = -10;
		layers.grid.add(floor);
		for (let radius = step; radius <= extent * 1.001; radius += step) {
			layers.grid.add(line(ring(radius), ink, 1, 0.55));
			for (const side of [1, -1]) layers.grid.add(label(`${+radius.toFixed(2)} km`, [0, 0, side * radius]));
		}
		for (let i = 0; i < 6; i++) {
			const angle = (i * Math.PI) / 6;
			const [x, z] = [extent * Math.cos(angle), extent * Math.sin(angle)];
			layers.grid.add(line([[-x, 0, -z], [x, 0, z]], ink, 1, 0.22));
		}
		if (home === 'launcher') {
			const rise = gridStep(height, 3);
			layers.grid.add(line([[0, 0, 0], [0, height, 0]], ink, 1, 0.8));
			for (let y = rise; y <= height * 1.001; y += rise) layers.grid.add(label(`${+y.toFixed(2)} km up`, [0, y, 0], 'tick up'));
		}
		truck.body.visible = home === 'launcher';
		own.visible = home === 'jet';
	}

	let solidsNow: Solid[] = [];
	function solids() {
		for (const layer of [layers.skins, layers.level, layers.plane]) empty(layer);
		solidsNow.forEach((solid, order) => {
			const colour = colourIn(host, solid.colour);
			if (solid.skin > 0) {
				const strips = skinOf(solid);
				const rows = strips[0].length;
				const index: number[] = [];
				for (let i = 0; i + 1 < strips.length; i++) {
					for (let j = 0; j + 1 < rows; j++) {
						const at = i * rows + j;
						index.push(at, at + 1, at + rows, at + 1, at + rows + 1, at + rows);
					}
				}
				const geometry = new THREE.BufferGeometry();
				geometry.setAttribute('position', new THREE.Float32BufferAttribute(strips.flat().flatMap(lift), 3));
				geometry.setIndex(index);
				geometry.computeVertexNormals();
				const skin = new THREE.Mesh(geometry, shell(colour, solid.skin));
				skin.renderOrder = order;
				layers.skins.add(skin);
			}
			if (solid.kind === 'dome') {
				const reach = Math.max(...solid.profile.map(([x]) => x));
				const [, highest] = solid.profile.reduce((best, point) => (point[1] > best[1] ? point : best));
				const rim = Math.max(...solid.profile.filter(([, y]) => y > highest * 0.999).map(([x]) => x));
				const widest = solid.profile.find(([x]) => x === reach)!;
				layers.skins.add(line(ring(reach, widest[1]), colour, 1.6, 0.9, solid.dashed));
				if (rim > reach * 0.05) layers.skins.add(line(ring(rim, highest), colour, 1.2, 0.5, solid.dashed));
			}
			const { faces, edges } = sliceOf(solid);
			const into = solid.kind === 'dome' ? layers.plane : layers.level;
			for (const face of faces) {
				const mesh = new THREE.Mesh(flat(face, solid.kind !== 'dome'), sheet(colour, solid.face));
				mesh.renderOrder = 100 + order;
				into.add(mesh);
			}
			for (const points of edges) {
				const edge = line(points, colour, 2.2, 1, solid.dashed);
				edge.renderOrder = 200 + order;
				into.add(edge);
			}
		});
	}

	let sweepsNow: { sweep: Sweep; body: THREE.Group }[] = [];
	let sweepsRaw: Sweep[] = [];
	function sweeps() {
		empty(layers.sweeps);
		sweepsNow = sweepsRaw.map((sweep) => {
			const colour = colourIn(host, sweep.colour);
			const outline = sweep.profile.map(([x, y]): Point3 => [x, y, 0]);
			const body = new THREE.Group();
			const blade = new THREE.Mesh(flat(outline, false), sheet(colour, 0.26));
			blade.renderOrder = 300;
			body.add(blade, line([...outline, outline[0]], colour, 1.5, 0.9));
			layers.sweeps.add(body);
			return { sweep, body };
		});
	}
	let trailsNow: { trail: Trail; flown: Line2; body: THREE.Group }[] = [];
	let trailsRaw: Trail[] = [];
	function trails() {
		for (const { body } of trailsNow) {
			models.delete(body);
			scene.remove(body);
			release(body);
		}
		empty(layers.trails);
		trailsNow = trailsRaw.map((trail) => {
			const colour = colourIn(host, trail.colour);
			const points = trail.path.map(([x, y]): Point3 => [x, y, 0]);
			const flown = line(points, colour, 3.5);
			flown.renderOrder = 310;
			layers.trails.add(line(points, colour, 1.5, 0.4, true), flown);
			const body = missileModel(colour);
			models.set(body, PIXELS.missile);
			scene.add(body);
			return { trail, flown, body };
		});
	}

	const bearing = () => Math.atan2(target.at[2], target.at[0]);
	/** Updates the position of everything that moves. */
	function place() {
		const turn = -bearing();
		layers.plane.rotation.y = turn;
		layers.trails.rotation.y = turn;
		const drift = trailsNow.length ? Math.min(flying, Math.max(...trailsNow.map(({ trail }) => (trail.path.length - 1) * trail.step))) * target.speed : 0;
		const at: Point3 = [target.at[0] + target.heading[0] * drift, target.at[1], target.at[2] + target.heading[1] * drift];
		plane.position.set(...lift(at));
		plane.rotation.y = Math.atan2(-target.heading[1], target.heading[0]);
		handle.position.copy(plane.position);
		empty(layers.stem);
		if (frame.home === 'launcher' || Math.abs(at[1]) > 0.05) {
			const ink = colourIn(host, 'var(--ink)');
			layers.stem.add(line([[at[0], 0, at[2]], at], ink, 1.2, 0.7), line([[0, 0, 0], [at[0], 0, at[2]]], ink, 1.2, 0.5, true));
		}
		for (const { sweep, body } of sweepsNow) {
			const turns = turning / sweep.period;
			const swing = Math.abs(((turns * 2) % 2) - 1) * 2 - 1;
			body.rotation.y = sweep.half >= 180 ? -turns * 2 * Math.PI : swing * sweep.half * DEG;
		}
		if (sweepsNow[0]) truck.antenna.rotation.y = sweepsNow[0].body.rotation.y;
		for (const { trail, flown, body } of trailsNow) {
			const step = Math.min(trail.path.length - 1, flying / trail.step);
			const whole = Math.min(trail.path.length - 2, Math.floor(step));
			const [from, to] = [trail.path[whole], trail.path[whole + 1]];
			const [x, y] = [from[0] + (to[0] - from[0]) * (step - whole), from[1] + (to[1] - from[1]) * (step - whole)];
			body.position.set(x * Math.cos(turn), up(y), -x * Math.sin(turn));
			body.rotation.set(0, turn, Math.atan2(up(to[1] - from[1]), to[0] - from[0]), 'YXZ');
			flown.geometry.instanceCount = Math.max(0, Math.floor(step));
		}
		redraw();
	}

	/** Looks at the whole scene from one of the set directions. */
	function aim(view: Camera) {
		const { extent, height, home } = frame;
		const tall = home === 'launcher' ? up(height) : extent * 0.2;
		const pitch = { open: home === 'launcher' ? 22 : 38, side: 2, top: 89.9 }[view] * DEG;
		const yaw = (view === 'open' ? (home === 'launcher' ? 24 : 62) : 0) * DEG;
		const centre = new THREE.Vector3(home === 'jet' ? extent * 0.36 : 0, view === 'top' || home === 'jet' ? 0 : tall * 0.36, 0);
		const half = Math.tan((camera.fov / 2) * DEG);
		const across = (home === 'jet' ? 0.98 : 1.06) * extent;
		const rise = Math.sin(pitch) * across * 0.86 + Math.cos(pitch) * tall * 0.6;
		const distance = Math.max(across / (half * camera.aspect), rise / half);
		camera.position.copy(centre).add(new THREE.Vector3(Math.sin(home === 'jet' ? -yaw : yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance));
		controls.target.copy(centre);
		// Keeps the camera above the ground that a launcher stands on.
		controls.maxPolarAngle = home === 'launcher' ? Math.PI / 2 - 0.01 : Math.PI;
		limits();
	}
	function limits() {
		controls.minDistance = frame.extent * 0.12;
		controls.maxDistance = frame.extent * 9;
		camera.near = frame.extent / 150;
		camera.far = frame.extent * 24;
		camera.updateProjectionMatrix();
		controls.update();
		redraw();
	}

	function everything() {
		grid();
		solids();
		sweeps();
		trails();
		place();
	}

	// ---- dragging: the jet slides at its own height, and its handle moves it up and down
	const ray = new THREE.Raycaster();
	let axis: 'level' | 'up' | null = null;
	function drag(event: PointerEvent) {
		const bounds = host.getBoundingClientRect();
		ray.setFromCamera(new THREE.Vector2(((event.clientX - bounds.left) / bounds.width) * 2 - 1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2), camera);
		const at = plane.position;
		const facing = axis === 'up' ? new THREE.Vector3(camera.position.x - at.x, 0, camera.position.z - at.z).normalize() : new THREE.Vector3(0, 1, 0);
		const found = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(facing, at), new THREE.Vector3());
		if (!found || found.distanceTo(controls.target) > frame.extent * 6) return;
		events.move(axis === 'up' ? [target.at[0], found.y / frame.stretch, target.at[2]] : [found.x, target.at[1], found.z]);
	}
	marker.addEventListener('pointerdown', (event) => {
		axis = (event.target as HTMLElement).closest('[data-axis="up"]') ? 'up' : 'level';
		marker.setPointerCapture(event.pointerId);
		marker.addEventListener('pointermove', drag);
		events.drag(true);
	});
	for (const end of ['pointerup', 'pointercancel'] as const) {
		marker.addEventListener(end, () => {
			marker.removeEventListener('pointermove', drag);
			if (axis) events.drag(false);
			axis = null;
		});
	}

	let ready = false;
	let preset: Camera = 'open';
	const resize = new ResizeObserver(() => {
		const { clientWidth: width, clientHeight: height } = host;
		if (!width || !height) return;
		size.set(width, height);
		renderer.setSize(width, height);
		labels.setSize(width, height);
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
		scene.traverse((part) => {
			if (part instanceof Line2) (part.material as LineMaterial).resolution.copy(size);
		});
		if (!ready) aim(preset);
		ready = true;
		redraw();
	});
	resize.observe(host);
	const theme = new MutationObserver(everything);
	theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });

	return {
		frame(next: Frame) {
			const grown = next.extent / frame.extent;
			frame = next;
			everything();
			// Keeps the angle that the reader turned to, and moves the camera in or out with the scale.
			camera.position.multiplyScalar(grown);
			controls.target.multiplyScalar(grown);
			limits();
		},
		look(view: Camera) {
			preset = view;
			aim(view);
		},
		solids(next: Solid[]) {
			solidsNow = next;
			solids();
			redraw();
		},
		sweeps(next: Sweep[]) {
			sweepsRaw = next;
			sweeps();
			place();
		},
		trails(next: Trail[]) {
			trailsRaw = next;
			trails();
			place();
		},
		target(next: Target) {
			target = next;
			place();
		},
		at(turned: number, flown: number) {
			turning = turned;
			flying = flown;
			place();
		},
		dispose() {
			cancelAnimationFrame(waiting);
			resize.disconnect();
			theme.disconnect();
			controls.dispose();
			release(scene);
			renderer.dispose();
			renderer.domElement.remove();
			labels.domElement.remove();
		}
	};
}
export type Stage = ReturnType<typeof createStage>;
