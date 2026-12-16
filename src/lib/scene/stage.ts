/** The 3D view behind the air defence and radar pages. Loaded only in the browser. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { gridStep, type Point, type Point3, type Solid } from './solids.ts';

/** Which plane the bodies are cut along, and so where the jet can be dragged. */
export type Cut = 'side' | 'top';
export type Camera = 'open' | 'side' | 'top';

export interface Frame {
	cut: Cut;
	/** Farthest distance and altitude shown, in kilometres. */
	extent: number;
	height: number;
	/** How many times taller than life altitudes are drawn. */
	stretch: number;
}

export interface Trail {
	colour: string;
	/** Kilometres in the cut plane at even steps of time. */
	path: Point[];
	step: number;
	hit: boolean;
}

/** A slice that turns around the axis as an antenna does. */
export interface Sweep {
	colour: string;
	profile: Point[];
	/** Degrees either side of the jet; 180 for a full circle. */
	half: number;
	/** Seconds for one turn, or for one pass from side to side. */
	period: number;
}

const colourIn = (host: HTMLElement, colour: string) => {
	const name = /^var\((--[\w-]+)\)$/.exec(colour)?.[1];
	return new THREE.Color(name ? getComputedStyle(host).getPropertyValue(name).trim() : colour);
};

export function createStage(host: HTMLElement, marker: HTMLElement, onmove: (across: number, up: number) => void) {
	const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
	renderer.setPixelRatio(Math.min(2, devicePixelRatio));
	const labels = new CSS2DRenderer();
	labels.domElement.className = 'labels';
	host.append(renderer.domElement, labels.domElement);

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 5000);
	const controls = new OrbitControls(camera, renderer.domElement);
	controls.enableDamping = false;
	// A finger moving up or down scrolls the page; sideways turns the view.
	renderer.domElement.style.touchAction = 'pan-y';

	const world = new THREE.Group();
	const layers = { grid: new THREE.Group(), solids: new THREE.Group(), sweeps: new THREE.Group(), trails: new THREE.Group(), jet: new THREE.Group() };
	world.add(...Object.values(layers));
	scene.add(world);

	const jet = new CSS2DObject(marker);
	layers.jet.add(jet);
	const size = new THREE.Vector2(1, 1);
	let frame: Frame = { cut: 'side', extent: 10, height: 10, stretch: 1 };
	let view: Camera = 'open';
	let place: Point = [0, 0];
	let waiting = 0;

	const draw = () => {
		waiting = 0;
		renderer.render(scene, camera);
		labels.render(scene, camera);
	};
	const redraw = () => {
		waiting ||= requestAnimationFrame(draw);
	};
	controls.addEventListener('change', redraw);

	function empty(group: THREE.Group) {
		for (const child of [...group.children]) {
			child.traverse((part) => {
				if (part instanceof CSS2DObject) part.element.remove();
				else if (part instanceof THREE.Mesh || part instanceof THREE.Points) {
					part.geometry.dispose();
					(part.material as THREE.Material).dispose();
				}
			});
			group.remove(child);
		}
	}
	function line(points: Point3[], colour: THREE.Color, width: number, opacity = 1, dashed = false): Line2 {
		const geometry = new LineGeometry();
		geometry.setPositions(points.flat());
		const dash = frame.extent / 60;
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
		made.position.set(...at);
		return made;
	}
	const paint = (colour: THREE.Color, opacity: number) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
	/** A flat outline lies in x and y, or in x and z when the cut is level. */
	function flat(outline: Point3[], level: boolean): THREE.BufferGeometry {
		const geometry = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, y, z]) => new THREE.Vector2(x, level ? -z : y))));
		if (level) geometry.rotateX(-Math.PI / 2);
		return geometry;
	}
	function skinOf(strips: Point3[][]): THREE.BufferGeometry {
		const rows = strips[0].length;
		const index: number[] = [];
		for (let i = 0; i + 1 < strips.length; i++) {
			for (let j = 0; j + 1 < rows; j++) {
				const at = i * rows + j;
				index.push(at, at + 1, at + rows, at + 1, at + rows + 1, at + rows);
			}
		}
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(strips.flat(2), 3));
		geometry.setIndex(index);
		return geometry;
	}

	/** Places the camera so that the whole frame fits. */
	function aim() {
		const { extent, height, stretch, cut } = frame;
		const pitch = cut === 'top' ? { open: 48, side: 12, top: 89.9 }[view] : { open: 24, side: 0.01, top: 89.9 }[view];
		const tall = cut === 'top' ? 0 : height * stretch;
		const target = cut === 'top' ? new THREE.Vector3(extent * 0.45, 0, 0) : new THREE.Vector3(0, view === 'top' ? 0 : tall * 0.42, view === 'top' ? -extent * 0.45 : 0);
		const halfUp = Math.tan((camera.fov * DEG) / 2);
		const halfAcross = halfUp * camera.aspect;
		const lean = Math.sin(pitch * DEG);
		// Half of what has to fit, across and up the screen.
		const across = cut === 'top' ? extent * 0.62 : extent * 1.03;
		const up = cut === 'top' ? extent * (0.3 + 0.62 * lean) : tall * 0.62 * Math.cos(pitch * DEG) + extent * (view === 'open' ? 0.36 : 0.62) * lean;
		const distance = Math.max(across / halfAcross, up / halfUp) + (view === 'open' ? extent * 0.12 : 0);
		controls.minAzimuthAngle = cut === 'top' ? -Infinity : -1.35;
		controls.maxAzimuthAngle = cut === 'top' ? Infinity : 1.35;
		controls.maxPolarAngle = Math.PI / 2;
		controls.minDistance = extent * 0.15;
		controls.maxDistance = distance * 3;
		camera.far = distance * 6;
		camera.near = extent / 200;
		// A nose radar is looked at from behind the jet, so that ahead is to the right and away.
		camera.position.copy(target).add(new THREE.Vector3(0, Math.sin(pitch * DEG), Math.cos(pitch * DEG)).multiplyScalar(distance));
		camera.updateProjectionMatrix();
		controls.target.copy(target);
		controls.update();
		redraw();
	}

	function grid() {
		empty(layers.grid);
		const ink = colourIn(host, 'var(--ink-3)');
		const { extent, height, cut } = frame;
		const step = gridStep(extent);
		for (let ring = step; ring <= extent * 1.001; ring += step) {
			const circle = Array.from({ length: 97 }, (_, i): Point3 => [ring * Math.cos((i / 48) * Math.PI), 0, ring * Math.sin((i / 48) * Math.PI)]);
			layers.grid.add(line(circle, ink, 1, 0.5), label(`${+ring.toFixed(2)} km`, [ring, 0, 0]));
			if (cut === 'side') layers.grid.add(label(`${+ring.toFixed(2)}`, [-ring, 0, 0]));
		}
		layers.grid.add(line([[-extent, 0, 0], [extent, 0, 0]], ink, 1, 0.9));
		if (cut === 'side') {
			const rise = gridStep(height, 3);
			layers.grid.add(line([[0, 0, 0], [0, height, 0]], ink, 1, 0.6));
			for (let up = rise; up <= height * 1.001; up += rise) {
				layers.grid.add(line([[-extent, up, 0], [extent, up, 0]], ink, 1, 0.25), label(`${+up.toFixed(2)} km up`, [-extent, up, 0], 'tick up'));
			}
		} else {
			layers.grid.add(line([[0, 0, -extent], [0, 0, extent]], ink, 1, 0.5));
			const own = label('', [0, 0, 0], 'own');
			own.element.innerHTML = '<svg width="40" height="34" viewBox="-19 -14 38 28"><path transform="scale(-1 1)" d="M-17 0C-13-1.800-8-2.200-5-2.400L4-11H7.500L5-2.600 11-2.400 14-6.500H16.500L15.300 0 16.500 6.500H14L11 2.400 5 2.600 7.500 11H4L-5 2.400C-8 2.200-13 1.800-17 0Z"/></svg>';
			layers.grid.add(own);
		}
	}

	let solidsNow: Solid[] = [];
	function solids() {
		empty(layers.solids);
		const level = frame.cut === 'top';
		solidsNow.forEach((solid, order) => {
			const colour = colourIn(host, solid.colour);
			if (solid.skin > 0) {
				const skin = new THREE.Mesh(skinOf(solid.strips), paint(colour, solid.skin));
				skin.renderOrder = order;
				layers.solids.add(skin);
			}
			for (const face of solid.faces) {
				const mesh = new THREE.Mesh(flat(face, level), paint(colour, solid.face));
				mesh.renderOrder = 100 + order;
				layers.solids.add(mesh);
			}
			for (const points of solid.edges) {
				const edge = line(points, colour, 2, 1, solid.dashed);
				edge.renderOrder = 200 + order;
				layers.solids.add(edge);
			}
		});
	}

	let sweepsNow: { sweep: Sweep; body: THREE.Group }[] = [];
	let trailsNow: { trail: Trail; whole: THREE.Object3D; flown: Line2; head: THREE.Points; flash: THREE.Points }[] = [];
	const point = (colour: THREE.Color, pixels: number) => {
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 64;
		const brush = canvas.getContext('2d')!;
		brush.fillStyle = '#fff';
		brush.arc(32, 32, 30, 0, 7);
		brush.fill();
		const made = new THREE.Points(geometry, new THREE.PointsMaterial({ color: colour, size: pixels * renderer.getPixelRatio(), sizeAttenuation: false, map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
		made.renderOrder = 400;
		return made;
	};
	const inPlane = ([x, y]: Point): Point3 => (frame.cut === 'side' ? [x, y, 0] : [x, 0, y]);

	function putJet() {
		const stem = layers.jet.children.filter((child) => child !== jet);
		for (const child of stem) {
			(child as Line2).geometry.dispose();
			layers.jet.remove(child);
		}
		const at = inPlane(place);
		jet.position.set(...at);
		if (frame.cut === 'side') layers.jet.add(line([[at[0], 0, 0], at], colourIn(host, 'var(--ink)'), 1, 0.6));
	}

	// Dragging moves the jet in the cut plane, whatever the angle it is seen from.
	const ray = new THREE.Raycaster();
	function drag(event: PointerEvent) {
		const box = host.getBoundingClientRect();
		ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
		const found = ray.ray.intersectPlane(new THREE.Plane(frame.cut === 'side' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
		if (found) onmove(found.x, frame.cut === 'side' ? found.y / frame.stretch : found.z);
	}
	marker.addEventListener('pointerdown', (event) => {
		marker.setPointerCapture(event.pointerId);
		marker.addEventListener('pointermove', drag);
		event.preventDefault();
		marker.focus();
	});
	for (const end of ['pointerup', 'pointercancel'] as const) marker.addEventListener(end, () => marker.removeEventListener('pointermove', drag));

	const resize = new ResizeObserver(() => {
		const { clientWidth: width, clientHeight: height } = host;
		if (!width || !height) return;
		size.set(width, height);
		renderer.setSize(width, height);
		labels.setSize(width, height);
		camera.aspect = width / height;
		world.traverse((part) => {
			if (part instanceof Line2) (part.material as LineMaterial).resolution.copy(size);
		});
		aim();
	});
	resize.observe(host);

	function everything() {
		world.scale.set(1, frame.stretch, 1);
		grid();
		solids();
		putJet();
		redraw();
	}
	const theme = new MutationObserver(everything);
	theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });

	return {
		frame(next: Frame, look: Camera) {
			frame = next;
			view = look;
			everything();
			aim();
		},
		solids(next: Solid[]) {
			solidsNow = next;
			solids();
			redraw();
		},
		jet(next: Point) {
			place = next;
			putJet();
			redraw();
		},
		sweeps(next: Sweep[]) {
			empty(layers.sweeps);
			sweepsNow = next.map((sweep) => {
				const colour = colourIn(host, sweep.colour);
				const outline = sweep.profile.map(([x, y]): Point3 => [x, y, 0]);
				const body = new THREE.Group();
				const blade = new THREE.Mesh(flat(outline, false), paint(colour, 0.3));
				blade.renderOrder = 300;
				body.add(blade, line([...outline, outline[0]], colour, 1.5, 0.9));
				layers.sweeps.add(body);
				return { sweep, body };
			});
			redraw();
		},
		trails(next: Trail[]) {
			empty(layers.trails);
			trailsNow = next.map((trail) => {
				const colour = colourIn(host, trail.colour);
				const points = trail.path.map(inPlane);
				const whole = line(points, colour, 1.5, 0.45, true);
				const flown = line(points, colour, 3.5);
				const [head, flash] = [point(colourIn(host, 'var(--ink)'), 9), point(colour, 22)];
				whole.renderOrder = 290;
				flown.renderOrder = 300;
				layers.trails.add(whole, flown, head, flash);
				return { trail, whole, flown, head, flash };
			});
			redraw();
		},
		/** Moves everything that moves to `seconds` after the start. */
		at(seconds: number) {
			for (const { sweep, body } of sweepsNow) {
				const turn = seconds / sweep.period;
				const swing = Math.abs(((turn * 2) % 2) - 1) * 2 - 1;
				body.rotation.y = sweep.half >= 180 ? -turn * 2 * Math.PI : swing * sweep.half * DEG;
			}
			for (const { trail, flown, head, flash } of trailsNow) {
				const step = Math.min(trail.path.length - 1, Math.max(0, seconds / trail.step));
				const whole = Math.floor(step);
				const [from, to] = [trail.path[whole], trail.path[Math.min(whole + 1, trail.path.length - 1)]];
				head.position.set(...inPlane([from[0] + (to[0] - from[0]) * (step - whole), from[1] + (to[1] - from[1]) * (step - whole)]));
				flown.geometry.instanceCount = Math.max(0, whole);
				const since = seconds - (trail.path.length - 1) * trail.step;
				flash.position.copy(head.position);
				flash.visible = trail.hit && since >= 0 && since < 1.5;
				(flash.material as THREE.PointsMaterial).opacity = 0.75;
			}
			redraw();
		},
		dispose() {
			cancelAnimationFrame(waiting);
			resize.disconnect();
			theme.disconnect();
			controls.dispose();
			for (const layer of Object.values(layers)) empty(layer);
			renderer.dispose();
			renderer.domElement.remove();
			labels.domElement.remove();
		}
	};
}
export type Stage = ReturnType<typeof createStage>;
const DEG = Math.PI / 180;
