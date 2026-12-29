/** Two scenes with food on the move: the turning table of words, and the bowl that floats in the room. */
import * as THREE from 'three';
import * as X from './models.js';
import { steam } from './materials.js';
import { fuse } from './surface.js';
import { BROTHS, lights } from './views.js';
import { reach } from '../wheel.js';
import { clamp, smooth } from './models.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/** A copy of a surface whose settings are nobody else's; time is still shared. */
function own(mat) {
	const o = mat.clone(), u = {};
	for (const [n, v] of Object.entries(mat.userData.u)) u[n] = n === 'uT' ? v : { value: v.value.clone ? v.value.clone() : v.value };
	o.userData.u = u;
	o.customProgramCacheKey = mat.customProgramCacheKey;
	o.onBeforeCompile = (sh, r) => {
		mat.onBeforeCompile(sh, r);
		Object.assign(sh.uniforms, u);
	};
	return o;
}
function soup(M, kind, wave = 1) {
	const o = own(M.broth), u = o.userData.u, B = BROTHS[kind];
	['uDeep', 'uShal', 'uOil', 'uFlake'].forEach((n, i) => u[n].value.set(B[i]));
	u.uSpice.value = B[4] * (wave < 0.2 ? 0.35 : 1);
	u.uWave.value = wave;
	return o;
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
   A real turntable, filmed. The wheel glides on a spring, the camera cranes up while it travels and comes down as a dish
   lands, and whichever dish is being talked about rises off the wood to meet you while the far side falls out of focus. */
const TALL = new Set(['bowl', 'kin', 'stone', 'celadon', 'karaage', 'matcha', 'dough', 'riceCore']);
/** For each dish: how high the camera stands, what height it looks at, how much steam there is, and how far down the picture is out of focus. */
const TAKES = [[0.6, 0.36, 1, 0.36], [0.57, 0.36, 1, 0.34], [0.63, 0.38, 0.8, 0.38], [0.52, 0.3, 0.7, 0.42], [0.45, 0.42, 0.5, 0.36], [0.4, 0.62, 0, 0.27], [0.55, 0.3, 0, 0.4], [0.62, 0.3, 0.3, 0.38]];
export async function words(kit, S) {
	const { M, mobile } = kit, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 1, 60);
	const R = 3.08, N = 8, k = lights(scene, { size: 5.4, map: 1024, pos: [4.6, 8.6, 3.4] });
	k.shadow.radius = 8;
	const far = mobile ? 2 : 1; // every dish is small here, so none is as finely made as on its own
	const { group: table, top } = X.turntable(M, 4.35), spin = new THREE.Group(), tip = new THREE.Group();
	spin.add(await fuse(table, kit.turn));
	tip.add(spin);
	scene.add(tip);
	const under = shade(11.2, 0.62, '#5a2a10');
	under.position.set(0, -0.8, 0.5);
	scene.add(under);

	// Milk under the tea, whatever flavour the drinks further down the page are set to.
	const tea = own(M.matcha);
	tea.userData.u.uA.value.set('#f6ecdb');
	tea.userData.u.uB.value.set('#efe0c6');
	const ramen = (f) => X.ramen(M, { mobile: true, spoonOn: false, far: f }).group, kept = {};
	// What it is, its name, its size, the height of its middle, how wide it is, and which way it faces.
	const make = [
		[ramen, 'ramen', 0.86, 0.45, 1.22, 0.35, 'clear'], [ramen, 'ramen', 0.86, 0.45, 1.22, -0.62, 'red'],
		[(f) => X.kintsugi(M, { lite: true, far: f }), 'kin', 0.8, 0.45, 1.36, 0, 'dark'],
		[(f) => X.gyozaRound(M, f + 0.3), 'gyoza', 0.88, 0.25, 1.24, 0], [(f) => X.karaageBowl(M, f).group, 'karaage', 0.74, 0.62, 1.44, 0],
		[() => X.drink({ ...M, matcha: tea }, 'matcha').group, 'matcha', 0.88, 0.85, 0.99, 0],
		[(f) => X.makiRound(M, f), 'maki', 0.88, 0.25, 1.24, 0], [(f) => X.platter(M, f), 'platter', 0.88, 0.3, 1.24, 0],
	];
	const dishes = [];
	for (let i = 0; i < N; i++) {
		const [cook, key, size, mid, wide, turn, fill] = make[i], g = new THREE.Group(), hold = new THREE.Group(), pivot = new THREE.Group();
		// Made twice: once for when it is in front of you, and once, much lighter, for the far side of the table.
		// Dozens of specks smaller than a pixel cost a graphics chip more than one large dish does.
		for (const [f, k] of [[far, mobile ? 0.5 : 0.6], [3, 0.3]]) {
			const id = `${key}-t${f}`;
			await kit.turn();
			if (!kept[id]) {
				const o = X.thinly(k, () => cook(f));
				await kit.shade(o, id, f > 2 ? { dirs: 14, size: 112 } : {});
				// The shading between the pieces is already in them; on the table, only what stands tall need throw a shadow.
				o.traverse((q) => q.isMesh && (q.castShadow &&= TALL.has(q.material.name)));
				await kit.turn();
				kept[id] = await fuse(o, kit.turn);
			}
			// Both bowls of ramen are one model, filled differently.
			const o = kept[id].clone();
			if (fill) {
				const s = soup(M, fill, 0.4);
				o.traverse((q) => q.material?.name === 'broth' && (q.material = s));
			}
			pivot.add(o);
		}
		hold.add(pivot);
		g.add(hold);
		// Where a dish meets the wood there is always a little dark; it lets go as the dish lifts.
		const dark = shade(wide * size * 2.9, 0.5, '#4a1c06');
		dark.position.y = 0.008;
		tip.add(g, dark); // everything on the wheel leans with it
		dishes.push({ g, hold, pivot, dark, size, mid, own: 0, lift: 0, rise: 0, turn });
	}
	const st = steam(2.1, 2.2, 0, '#fffaf2');
	scene.add(st);
	const hue = new THREE.Color(), m = { x: 0, y: 0 }, take = [0, 0, 0, 0];
	let at = S.words.at, v = 0, w = 0, hop = 0, crane = 0, slow = 0, seen = 0;
	const view = {
		scene, camera, exposure: 1.02, soft: { from: 0, to: 0.3 }, dishes,
		update(dt, t, asp) {
			const now = performance.now();
			// Coming into the room: the wheel is already on its way round, and the first dish glides in with it.
			if (now - seen > 900 && S.words.at < 0.5 && !S.calm) (at = S.words.at - 1.7), (v = 0), (slow = 1);
			seen = now;
			m.x = damp(m.x, S.mx, 3, dt);
			m.y = damp(m.y, S.my, 3, dt);
			// A critically damped spring, solved exactly: it never jerks, never overshoots, and frame rate makes no difference.
			slow = damp(slow, 0, 0.9, dt);
			const W = 7.5 - 4.3 * slow, x = at - S.words.at, e = Math.exp(-W * dt), j = (v + W * x) * dt;
			at = S.words.at + (x + j) * e;
			v = (v - W * j) * e;
			w = damp(w, clamp(v, -4, 4), 6, dt);
			crane = damp(crane, smooth(clamp(Math.abs(v) / 2.2)), 2.6, dt);
			top.color.lerp(hue.set(S.words.hue).multiplyScalar(0.8), 1 - Math.exp(-3 * dt));
			// A heavy wheel leans a little into its turn.
			tip.rotation.set(m.y * 0.012, 0, -w * 0.009 - m.x * 0.01);
			spin.rotation.y = (at / N) * TAU;
			hop += dt;
			let hot = 0, sum = 0;
			take.fill(0);
			dishes.forEach((d, i) => {
				const u = ((((i - at) % N) + N * 1.5) % N) - N / 2, au = Math.abs(u), near = smooth(clamp(1 - au));
				// It arrives with a little life of its own: up, a breath over, and settled.
				d.rise += ((near - d.lift) * 90 - d.rise * 13.5) * dt;
				d.lift += d.rise * dt;
				const a = (u / N) * TAU, l = clamp(d.lift, -0.05, 1.08), s = d.size * (1 + 0.5 * l), r = R + near * 0.95;
				d.own += dt * 0.3 * near;
				d.g.position.set(Math.sin(a) * r, Math.max(0, l) * (0.84 + Math.sin(hop * 1.05) * 0.045), Math.cos(a) * r);
				d.g.scale.setScalar(s);
				// Tipped towards you round its own middle, so what is in it can be seen.
				d.hold.position.y = d.mid * (1 - Math.cos(l * 0.2));
				d.hold.rotation.set(l * (0.2 - m.y * 0.06), 0, -near * (m.x * 0.05 + w * 0.025));
				// On its way in it also turns to show its best side.
				d.pivot.rotation.y = d.turn + a + d.own - (au < 1 ? u * (1 - au) * 1.5 : 0);
				d.pivot.children[0].visible = au < 0.72;
				d.pivot.children[1].visible = au >= 0.72;
				d.dark.position.x = Math.sin(a) * r;
				d.dark.position.z = Math.cos(a) * r;
				d.dark.scale.setScalar(1 + 0.3 * l);
				d.dark.material.uniforms.k.value = 0.5 * (1 - 0.72 * clamp(l));
				d.dark.visible = r + d.size < 4.6 || l < 0.6;
				hot += near * TAKES[i][2];
				sum += near;
				for (let q = 0; q < 4; q++) take[q] += near * TAKES[i][q];
			});
			const f = dishes[Math.round(((at % N) + N) % N) % N];
			st.position.set(f.g.position.x, f.g.position.y + 1.95, f.g.position.z);
			st.material.uniforms.uT.value = t;
			st.material.uniforms.uK.value = 0.2 * hot;
			st.visible = hot > 0.02;
			const dist = (reach(asp) / 2 / Math.tan((12 * Math.PI) / 180)) * (1 + 0.035 * crane), p = take[0] / sum + 0.15 * crane + Math.sin(hop * 0.31) * 0.008, y = take[1] / sum;
			camera.aspect = asp;
			camera.position.set(m.x * 0.5 - w * 0.22, Math.sin(p) * dist - m.y * 0.4, Math.cos(p) * dist);
			camera.lookAt(0, y, 0.5);
			camera.updateProjectionMatrix();
			k.target.position.set(0, 0, 0.6);
			view.soft.to = (take[3] / sum) * (1 - 0.35 * crane);
		},
	};
	return view;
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
