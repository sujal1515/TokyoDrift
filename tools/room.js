/** The dining room, rebuilt from photos of the place. Only used by the still-life baker. */
import * as THREE from 'three';
import * as X from '../src/gl/models.js';
import { clamp, lerp, range } from '../src/gl/models.js';

const V3 = THREE.Vector3;
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/* =============================================================== 3 · ROOM */
export function room(kit) {
	const { M, mobile } = kit;
	const scene = new THREE.Scene();
	scene.environment = kit.noir;
	scene.environmentIntensity = 0.34;
	scene.background = new THREE.Color('#050202');
	const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
	const spot = new THREE.SpotLight('#ffc48a', 90, 16, 0.55, 0.8, 1.7);
	spot.position.set(1.8, 5.6, 1.5);
	spot.target.position.set(0, 1.9, -5.4);
	spot.castShadow = true;
	spot.shadow.mapSize.set(1024, 1024);
	spot.shadow.bias = -0.0006;
	spot.shadow.normalBias = 0.02;
	spot.shadow.radius = 5;
	scene.add(spot, spot.target);
	const reds = [[-1.6, 4.3, -1, 15], [1.8, 4.3, -3.6, 13], [0, 4.2, 3, 12]].map(([x, y, z, p]) => {
		const l = new THREE.PointLight('#ff1d10', p, 12, 1.6);
		l.position.set(x, y, z);
		l.userData.p = p;
		scene.add(l);
		return l;
	});
	const warm = [];

	const W = 9, D = 14;
	const wall = (w, x, z, ry) => {
		const g = X.fluted(M, w, 5.4, 0.17);
		g.position.set(x, 2.4, z);
		g.rotation.y = ry;
		scene.add(g);
	};
	wall(W, 0, -5.7, 0);
	wall(D, -W / 2, 1, Math.PI / 2);
	wall(D, W / 2, 1, -Math.PI / 2);
	const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), M.marble);
	floor.position.set(0, 0, 1);
	floor.receiveShadow = true;
	scene.add(floor);

	// Ceiling: red panel behind a wire mesh, LED strips running to the back wall.
	const ceil = new THREE.Mesh(
		new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2),
		new THREE.ShaderMaterial({
			uniforms: { uL: { value: 1 } },
			vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
			fragmentShader: `varying vec3 p; uniform float uL; void main(){
				vec2 g=abs(fract(p.xz*5.5)-.5); vec2 w=fwidth(p.xz*5.5)*.8+.03; float wire=max(smoothstep(.5-w.x,.5,g.x),smoothstep(.5-w.y,.5,g.y));
				float band=smoothstep(2.9,1.2,abs(p.x)); float fall=.45+.55*exp(-abs(abs(p.x)-1.)*2.6);
				vec3 c=mix(vec3(.05,.035,.03),vec3(.62,.022,.015)*fall,band*uL); c=mix(c,vec3(.012,.006,.005),wire*.85); gl_FragColor=vec4(c,1.); }`,
		})
	);
	ceil.position.set(0, 4.9, 1);
	scene.add(ceil);
	const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 0.035, 0.02) });
	for (const x of [-1.5, -1.0, 1.0, 1.5]) {
		const l = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, D), led);
		l.position.set(x, 4.82, 1);
		scene.add(l);
	}
	for (const [x, z] of [[-1.6, -5.62], [1.6, -5.62]]) {
		const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 4.8, 0.03), led);
		l.position.set(x, 2.4, z);
		scene.add(l);
	}
	const q = mobile ? 0.55 : 1;
	scene.add(X.ferns(M, [
		[-3.4, 4.9, -2, 1.5, [1.4, 6], Math.round(52 * q)], [3.4, 4.9, -2, 1.5, [1.4, 6], Math.round(52 * q)],
		[-2.9, 4.9, -5.2, 1.7, [2.4, 0.6], Math.round(26 * q)], [2.9, 4.9, -5.2, 1.7, [2.4, 0.6], Math.round(26 * q)],
	]));
	for (const [x, y, z] of [[-2.6, 3.6, -1.2], [2.5, 3.5, -3.1], [-2.2, 3.7, -4.3]]) {
		const l = X.lantern(M, 2.6);
		l.position.set(x, y, z);
		l.scale.setScalar(0.8);
		scene.add(l);
		const p = new THREE.PointLight('#ff9a4a', 4, 4.5, 1.8);
		p.position.copy(l.position);
		p.userData.p = 4;
		p.l = l;
		scene.add(p);
		warm.push(p);
	}

	// Tables and stools, kept dark so the wall stays the subject.
	const top = new THREE.CylinderGeometry(0.75, 0.75, 0.06, 56), leg = new THREE.CylinderGeometry(0.035, 0.03, 0.95, 12), pad = new THREE.CylinderGeometry(0.34, 0.3, 0.08, 40);
	for (const [x, z] of [[-2.8, -3.2], [2.9, -1.6], [-2.9, 0.4]]) {
		const add = (g, m, a, b, c) => {
			const o = new THREE.Mesh(g, m);
			o.position.set(a, b, c);
			o.castShadow = o.receiveShadow = true;
			scene.add(o);
		};
		add(top, M.table, x, 1.0, z);
		for (const [a, b] of [[0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]]) add(leg, M.lacquer, x + a, 0.5, z + b);
		for (const s of [-1, 1]) {
			add(pad, M.lacquer, x + s * 0.25, 0.62, z + 1.1 * s);
			for (const b of [-0.18, 0.18]) add(leg, M.lacquer, x + s * 0.25 + b, 0.14, z + 1.1 * s);
		}
	}

	const g = X.guitar(M);
	g.group.position.set(0, 1.75, -5.28);
	g.group.scale.setScalar(0.92);
	g.group.rotation.z = 0.035;
	scene.add(g.group);

	const v = new V3();
	let light = 1;
	const api = {
		scene, camera, exposure: 1.08, bloom: 0.3, vignette: 0.5, strings: g.strings, lamps: warm,
		/** Screen x (−1…1) of each string at a given screen y, for strumming. */
		stringX(ndcY) {
			return g.strings.map((s) => {
				const p = [-1.6, 1.6].map((y) => g.group.localToWorld(v.set(s.userData.x, 1.06 + y, 0.1)).project(camera).clone());
				const k = (ndcY - p[0].y) / (p[1].y - p[0].y || 1);
				return k < -0.02 || k > 1.02 ? null : lerp(p[0].x, p[1].x, k);
			});
		},
		update(dt, t, asp, s) {
			const port = asp < 0.85, e = inOut(range(s.p.room, 0.02, 0.62));
			light = damp(light, s.lights ? 1 : 0, 5, dt);
			reds.forEach((l) => (l.intensity = l.userData.p * light));
			warm.forEach((l) => (l.intensity = l.userData.p * lerp(2.2, 1, light)));
			led.color.setRGB(2.8 * light + 0.04, 0.035 * light + 0.01, 0.02 * light + 0.01);
			ceil.material.uniforms.uL.value = light;
			scene.environmentIntensity = lerp(0.16, 0.34, light);
			spot.intensity = lerp(58, 40, light);
			camera.fov = lerp(port ? 62 : 46, port ? 40 : 34, e);
			camera.position.set(lerp(-0.9, 0, e) + s.mx * 0.22, lerp(1.55, 2.35, e) - s.my * 0.12, lerp(6.6, port ? 1.4 : 0.55, e));
			camera.aspect = asp;
			camera.lookAt(lerp(0.4, 0, e), lerp(2.7, port ? 2.05 : 2.3, e), -5.4);
			if (!port) camera.setViewOffset(100, 100 / asp, -100 * 0.16 * e, 0, 100, 100 / asp);
			else camera.setViewOffset(100, 100 / asp, 0, (100 / asp) * 0.12 * e, 100, 100 / asp);
			camera.updateMatrixWorld();
			for (const st of g.strings) {
				const u = st.userData;
				u.amp *= Math.exp(-dt * 2.4);
				st.position.x = u.x + Math.sin(t * u.f * 6.28) * u.amp * 0.011;
			}
		},
	};
	return api;
}

