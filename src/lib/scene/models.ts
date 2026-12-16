/** Plain models of what stands in the 3D view. Each is about one unit long with its nose along x. */
import * as THREE from 'three';

const solid = (colour: THREE.ColorRepresentation) => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide });

function box(size: [number, number, number], at: [number, number, number], material: THREE.Material): THREE.Mesh {
	const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
	mesh.position.set(...at);
	return mesh;
}
/** A round body between two radii, lying along x. */
function tube(front: number, back: number, length: number, at: number, material: THREE.Material): THREE.Mesh {
	const mesh = new THREE.Mesh(new THREE.CylinderGeometry(front, back, length, 16), material);
	mesh.rotation.z = -Math.PI / 2;
	mesh.position.x = at;
	return mesh;
}
/** A flat panel, given as corners of x and z, or of x and y when upright. */
function panel(corners: [number, number][], material: THREE.Material, upright = false): THREE.Mesh {
	const geometry = new THREE.ShapeGeometry(new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y))));
	if (!upright) geometry.rotateX(Math.PI / 2);
	return new THREE.Mesh(geometry, material);
}

/** An anti-air vehicle: a truck with a raised launcher and a turning radar. */
export function launcher(): { body: THREE.Group; antenna: THREE.Object3D } {
	const [paint, dark, metal] = [solid('#6f7d5c'), solid('#23282a'), solid('#a8afa6')];
	const body = new THREE.Group();
	body.add(box([1, 0.1, 0.4], [0, 0.17, 0], paint), box([0.24, 0.26, 0.4], [0.37, 0.33, 0], paint), box([0.02, 0.1, 0.34], [0.492, 0.38, 0], dark));
	for (const x of [-0.36, -0.13, 0.36]) {
		for (const z of [-0.19, 0.19]) {
			const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 18), dark);
			wheel.rotation.x = Math.PI / 2;
			wheel.position.set(x, 0.1, z);
			body.add(wheel);
		}
	}
	const rack = new THREE.Group();
	for (const y of [0, 0.11]) for (const z of [-0.12, 0, 0.12]) rack.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 12).rotateZ(-Math.PI / 2).translate(0.2, y, z), metal));
	rack.position.set(-0.4, 0.3, 0);
	rack.rotation.z = 0.62;
	const antenna = new THREE.Group();
	antenna.add(box([0.05, 0.18, 0.34], [0, 0.1, 0], metal));
	antenna.position.set(0.14, 0.44, 0);
	body.add(rack, box([0.04, 0.26, 0.04], [0.14, 0.32, 0], dark), antenna);
	return { body, antenna };
}

export function jet(colour: THREE.ColorRepresentation): THREE.Group {
	const [paint, dark] = [solid(colour), solid('#1b2024')];
	const body = new THREE.Group();
	const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), dark);
	canopy.scale.set(2.3, 1, 0.85);
	canopy.position.set(0.2, 0.055, 0);
	body.add(tube(0.004, 0.06, 0.24, 0.4, paint), tube(0.06, 0.07, 0.56, 0, paint), tube(0.07, 0.05, 0.16, -0.36, paint), tube(0.045, 0.045, 0.03, -0.45, dark), canopy);
	for (const side of [1, -1]) {
		body.add(
			panel([[0.14, 0.05 * side], [-0.2, 0.36 * side], [-0.28, 0.36 * side], [-0.26, 0.05 * side]], paint),
			panel([[-0.3, 0.04 * side], [-0.42, 0.2 * side], [-0.48, 0.2 * side], [-0.46, 0.04 * side]], paint)
		);
	}
	body.add(panel([[-0.22, 0.05], [-0.4, 0.26], [-0.47, 0.26], [-0.45, 0.04]], paint, true));
	return body;
}

export function missile(colour: THREE.ColorRepresentation): THREE.Group {
	const [white, paint] = [solid('#f2f3f0'), solid(colour)];
	const body = new THREE.Group();
	body.add(tube(0.004, 0.05, 0.18, 0.41, white), tube(0.05, 0.05, 0.8, -0.08, white), tube(0.052, 0.052, 0.12, 0.2, paint));
	for (const upright of [true, false]) {
		for (const side of [1, -1]) {
			body.add(panel([[-0.28, 0.04 * side], [-0.4, 0.17 * side], [-0.48, 0.17 * side], [-0.48, 0.04 * side]], paint, upright), panel([[0.08, 0.04 * side], [0, 0.12 * side], [-0.04, 0.12 * side], [-0.04, 0.04 * side]], paint, upright));
		}
	}
	return body;
}
