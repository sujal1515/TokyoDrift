/** Two scenes with food on the move: the turning table of words, and the bowl that floats in the room. */
import * as THREE from 'three';
import * as X from './models.js';
import { steam } from './materials.js';
import { BROTHS, lights } from './views.js';
import { reach } from '../wheel.js';
import { clamp, smooth } from './models.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/** A bowl's own broth, so its colour is nobody else's. */
function soup(M, kind, wave = 1) {
	const own = M.broth.clone(), u = {}, B = BROTHS[kind];
	for (const [n, v] of Object.entries(M.broth.userData.u)) u[n] = n === 'uT' ? v : { value: v.value.clone ? v.value.clone() : v.value };
	['uDeep', 'uShal', 'uOil', 'uFlake'].forEach((n, i) => u[n].value.set(B[i]));
	u.uSpice.value = B[4] * (wave < 1 ? 0.35 : 1);
	u.uWave.value = wave;
	own.customProgramCacheKey = M.broth.customProgramCacheKey;
	own.onBeforeCompile = (sh, r) => {
		M.broth.onBeforeCompile(sh, r);
		Object.assign(sh.uniforms, u);
	};
	return own;
}
/** A soft patch of shade lying on whatever is below, darkest in the middle. */
function shade(size, strength, tint = '#120302') {
	const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
		transparent: true, depthWrite: false,
		uniforms: { k: { value: strength }, c: { value: new THREE.Color(tint).convertLinearToSRGB() } },
		vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
		fragmentShader: 'varying vec2 v; uniform float k; uniform vec3 c; void main(){ float r=length(v), a=smoothstep(1.,.0,r); gl_FragColor=vec4(c, a*a*(3.-2.*a)*k); }',
	}));
	m.renderOrder = -1;
	return m;
}

/* ------------------------------------------------------ eight words, eight dishes
   A real turntable. Whichever dish is being talked about is carried to the front, rises off the wood and comes to meet you. */
const TALL = new Set(['bowl', 'kin', 'stone', 'celadon', 'nori', 'karaage', 'matcha', 'dough', 'riceCore']);
export async function words(kit, S) {
	const { M, mobile } = kit, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 60);
	const R = 3.08, N = 8, k = lights(scene, { size: 6, map: mobile ? 1024 : 2048, pos: [4.6, 8.6, 3.4] });
	const far = mobile ? 2 : 1; // every dish is small here, so none is as finely made as on its own
	const { group: table, top } = X.turntable(M, 4.35), spin = new THREE.Group(), tip = new THREE.Group();
	spin.add(table);
	tip.add(spin);
	scene.add(tip);
	const under = shade(11.2, 0.62, '#5a2a10');
	under.position.set(0, -0.8, 0.5);
	scene.add(under);

	let first; // both bowls of ramen are one model, filled differently
	const bowl = (kind, turn) => {
		const g = first ? first.clone() : (first = X.ramen(M, { mobile: true, spoonOn: false, far }).group);
		g.traverse((o) => o.material?.name === 'broth' && (o.material = soup(M, kind)));
		g.rotation.y = turn;
		return [g, 'ramen-far', 0.86, 0.45];
	};
	const kara = () => [X.karaageBowl(M, far).group, 'karaage-far', 0.74, 0.62];
	const make = [
		() => bowl('clear', 0.35), () => bowl('red', -0.9),
		() => [X.kintsugi(M, { lite: true, broth: soup(M, 'dark') }), 'kintsugi-l', 0.8, 0.45],
		() => [X.gyozaRound(M, far), 'gyoza-round', 0.88, 0.25], kara,
		() => [X.drink(M, 'matcha').group, 'matcha-s', 0.98, 0.85],
		() => [X.makiRound(M, far), 'maki-round', 0.88, 0.25], () => [X.platter(M, far), 'platter', 0.88, 0.3],
	];
	const dishes = [];
	for (let i = 0; i < N; i++) {
		await kit.turn();
		const [o, key, size, mid] = make[i](), g = new THREE.Group(), hold = new THREE.Group();
		await kit.shade(o, key);
		// The shading between the pieces is already in them; on the table, only what stands tall need throw a shadow.
		o.traverse((q) => q.isMesh && (q.castShadow &&= TALL.has(q.material.name)));
		hold.add(o);
		g.add(hold);
		scene.add(g);
		dishes.push({ g, hold, size, mid, own: 0 });
	}
	const hue = new THREE.Color(), m = { x: 0, y: 0 };
	let at = S.words.at, w = 0, hop = 0;
	return {
		scene, camera, exposure: 1.02,
		update(dt, t, asp) {
			m.x = damp(m.x, S.mx, 3, dt);
			m.y = damp(m.y, S.my, 3, dt);
			const was = at;
			at = damp(at, S.words.at, 11, dt);
			w = damp(w, clamp((at - was) / Math.max(dt, 0.001), -5, 5), 6, dt);
			top.color.lerp(hue.set(S.words.hue).multiplyScalar(0.8), 1 - Math.exp(-4 * dt));
			// A heavy wheel leans a little into its turn.
			tip.rotation.set(m.y * 0.012, 0, -w * 0.008 - m.x * 0.01);
			spin.rotation.y = (at / N) * TAU;
			hop += dt;
			dishes.forEach((d, i) => {
				const u = ((((i - at) % N) + N * 1.5) % N) - N / 2, near = smooth(clamp(1 - Math.abs(u)));
				const a = (u / N) * TAU, s = d.size * (1 + 0.5 * near), r = R + near * 0.95;
				d.own += dt * 0.34 * near;
				d.g.position.set(Math.sin(a) * r, near * (0.82 + Math.sin(hop * 1.05) * 0.045), Math.cos(a) * r);
				d.g.scale.setScalar(s);
				// Tipped towards you round its own middle, so what is in it can be seen.
				d.hold.position.y = d.mid * (1 - Math.cos(near * 0.2));
				d.hold.rotation.set(near * (0.2 - m.y * 0.06), 0, -near * (m.x * 0.05 + w * 0.02));
				d.hold.children[0].rotation.y = (d.turn ??= d.hold.children[0].rotation.y) + a + d.own;
			});
			const dist = reach(asp) / 2 / Math.tan((12 * Math.PI) / 180), p = 0.55;
			camera.aspect = asp;
			camera.position.set(m.x * 0.5, Math.sin(p) * dist - m.y * 0.4, Math.cos(p) * dist);
			camera.lookAt(0, 0.35, 0.5);
			camera.updateProjectionMatrix();
			k.target.position.set(0, 0, 0.6);
		},
	};
}

/* ------------------------------------------------------ the bowl in the room
   Its movement is measured off the client's film of a floating bundle: one even turn every six seconds, and with each
   turn a rise and fall of one per cent of its width, highest a quarter of the way round. Nothing else moves. */
const TURN = 6, WIDE = 2.72;
export async function omise(kit, S) {
	const { M, mobile } = kit, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 1, 60);
	const k = lights(scene, { size: 1.9, map: mobile ? 1024 : 2048, pos: [-2.6, 6.2, 3.4], k: 0.95 });
	k.color.set('#ffdcb4');
	k.target.position.set(0, 0.6, 0);
	const red = new THREE.PointLight('#ff3a1c', 26, 12, 1.7);
	red.position.set(2.6, 2.4, -3.2);
	scene.add(red);
	// Seen from this low, the soup would mirror nothing but the studio's white panels.
	const broth = soup(M, 'red', 0.08);
	Object.assign(broth, { envMapIntensity: 0.16, clearcoat: 0.12, specularIntensity: 0.25 });
	const float = new THREE.Group(), bowl = X.kintsugi(M, { lite: mobile, broth });
	await kit.shade(bowl, mobile ? 'kintsugi-l' : 'kintsugi');
	float.add(bowl);
	scene.add(float);
	const under = shade(3.9, 0.78, '#2a0a04');
	scene.add(under);
	const st = steam(2.1, 2.3, 0.1, '#ffcfa6');
	scene.add(st);
	let turn = 0, clock = 0;
	return {
		scene, camera, exposure: 0.95,
		update(dt, t, asp) {
			scene.environmentIntensity = 0.5;
			// By the clock, not by the frame: a device that drops frames still turns it at the speed of the film.
			const now = performance.now(), real = Math.min((now - clock) / 1000, 0.3);
			clock = now;
			turn = (turn + (real / TURN) * TAU) % TAU;
			const y = Math.sin(turn) * WIDE * 0.0103;
			bowl.rotation.y = turn + S.spin.room.v;
			float.position.y = 0.46 + y;
			under.material.uniforms.k.value = 0.8 - y * 1.6;
			under.scale.set(1 + y * 0.6, 1, (1 + y * 0.6) * 0.66); // the table in the picture is seen from lower down
			st.position.set(0, 2.55 + y, 0);
			st.material.uniforms.uT.value = t;
			const dist = 4.5 / (2 * Math.tan((10 * Math.PI) / 180) * Math.min(asp, 1.05)), p = 0.45;
			camera.aspect = asp;
			camera.position.set(0, 1 + Math.sin(p) * dist, Math.cos(p) * dist);
			camera.lookAt(0, 1, 0);
			camera.updateProjectionMatrix();
		},
	};
}
