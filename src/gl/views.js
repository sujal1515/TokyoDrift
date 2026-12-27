/** The four live scenes. Flat studio light, no scenery: the page is the backdrop. */
import * as THREE from 'three';
import Matter from 'matter-js';
import * as X from './models.js';
import { steam } from './materials.js';
import { Floaters, solids } from './float.js';
import { clamp, lerp, range, smooth, rng } from './models.js';

const V3 = THREE.Vector3;
const outCubic = (t) => 1 - (1 - t) ** 3;
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const bounce = (x) => {
	const n = 7.5625, d = 2.75;
	if (x < 1 / d) return n * x * x;
	if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
	if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
	return n * (x -= 2.625 / d) * x + 0.984375;
};

/** One lamp and one studio, the same everywhere so the food looks like one shoot. */
export function lights(scene, { size = 3, map = 2048, pos = [4.4, 6.6, 1.9], k = 1 } = {}) {
	const l = new THREE.DirectionalLight('#fff1de', 3.3 * k);
	l.position.set(...pos);
	l.castShadow = true;
	const c = l.shadow.camera;
	c.left = c.bottom = -size;
	c.right = c.top = size;
	c.near = 0.5;
	c.far = 26;
	l.shadow.mapSize.set(map, map);
	l.shadow.bias = -0.0004;
	l.shadow.normalBias = 0.015;
	l.shadow.radius = 5;
	// Rim and fill come from the studio panels, so every surface only works out one lamp.
	scene.add(l, l.target);
	scene.environmentIntensity = 0.9;
	return l;
}
function floor(scene, opacity = 0.3, tint = '#120302') {
	const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: tint, opacity }));
	m.receiveShadow = true;
	scene.add(m);
	return m;
}

/** Centres a piece on its own middle and returns the radius that holds it at any angle. */
function centre(o) {
	const b = new THREE.Box3().setFromObject(o, true), c = b.getCenter(new V3()), v = new V3();
	let R = 0;
	o.updateMatrixWorld(true);
	o.traverse((m) => {
		if (!m.isMesh) return;
		const p = m.geometry.attributes.position;
		for (let i = 0; i < p.count; i += 3) R = Math.max(R, v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).distanceTo(c));
	});
	o.position.sub(c);
	return R;
}

/** How each loose piece is held up to the light: tip towards us, turn, lean. */
const FACE = {
	egg: [1.02, 0, 0.35], maki: [0.95, 0.3, -0.3], karaage: [0.2, 0.4, 0], chili: [0.3, 0, 0.35], lemon: [0.1, -1.05, 0.2], shiitake: [0.8, 0.5, 0.2],
	gyoza: [-0.05, 0.42, 0.24], naruto: [1.15, 0, -0.3], negi: [0.85, 0.3, 0.3], nori: [0, 0.35, 0.18], chashu: [1.05, 0.4, 0.2],
};

/* ---------------------------------------------------------------- the hero */
export async function hero(kit, S) {
	const { M, mobile } = kit;
	const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
	const k = lights(scene, { size: 3.6, map: mobile ? 1024 : 2048 });
	k.target.position.set(0, 1.4, 0);

	const spin = new THREE.Group();
	const bowl = X.ramen(M, { mobile, spoonOn: false });
	await kit.shade(bowl.group, 'ramen');
	bowl.group.rotation.y = 0.35;
	spin.add(bowl.group);
	scene.add(spin);

	const lift = new X.Lift(M, mobile ? 28 : 46);
	scene.add(lift.mesh);
	const hand = new V3(0, 2.7, 0), sticks = new THREE.Group();
	[[0.055, 0.0], [-0.055, 0.075]].forEach(([y, a], i) => {
		const s = X.chopstick(M, 3.7, 0.052);
		s.rotation.z = Math.PI / 2 + a * 0.6;
		s.position.set(1.12, y + 0.02, i ? 0.02 : -0.02);
		sticks.add(s);
	});
	sticks.rotation.set(0, 0.16, 0.2);
	scene.add(sticks);
	const st = steam(2.3, 2.6, 0.12, '#ffffff');
	st.position.set(0, 1.75, 0.5);
	scene.add(st);

	// Loose ingredients, each with its own space: float.js keeps them from ever touching.
	const r = rng(4);
	const bits = await Promise.all([
		['egg', 0.46, -1], ['maki', 0.42, 1], ['karaage', 0.45, -1], ['egg', 0.47, 1], ['chili', 0.4, -1], ['lemon', 0.36, 1], ['shiitake', 0.38, -1],
		['gyoza', 0.5, 1], ['gyoza', 0.5, -1], ['naruto', 0.36, 1], ['negi', 0.2, -1], ['negi', 0.2, 1], ['nori', 0.4, -1], ['chashu', 0.42, 1],
	].map(async ([kind, R, side], i) => {
		await kit.turn();
		const g = new THREE.Group(), o = X.loose(M, kind), sc = R / centre(o), tip = new THREE.Group();
		await kit.shade(o, 'loose-' + kind, { floating: true });
		// Its best side faces the camera; it sways there instead of tumbling.
		tip.add(o);
		tip.rotation.set(FACE[kind][0], FACE[kind][1] * side, FACE[kind][2] * side);
		g.add(tip);
		return { g, sc, r: R, side, i, ph: r() * 6.28, w: 0, rot: 0, roll: (r() - 0.5) * 0.5 };
	}));
	const fl = new Floaters(bits);
	const late = fl.items; // the engine adds each one to the scene when it is ready
	const m = { x: 0, y: 0 }, ray = new V3();
	for (let i = 0; i < 90; i++) lift.step(hand, 0.016, i * 0.016);
	let enter = S.enter; // already inside: the picture that stood in for it shows the noodles lifted
	return {
		scene, camera, exposure: 1.02, late,
		update(dt, t, asp) {
			const port = asp < 0.8;
			m.x = damp(m.x, S.mx, 3, dt);
			m.y = damp(m.y, S.my, 3, dt);
			enter = damp(enter, S.enter, 2.4, dt);
			const e = enter, a = S.spin.hero;
			spin.rotation.y = a.v + Math.sin(t * 0.22) * 0.16; // sways, so the spoon stays at the back
			spin.rotation.z = clamp(-a.w * 0.035, -0.1, 0.1) + m.x * 0.03;
			spin.position.y = Math.sin(t * 0.9) * 0.035 + (1 - e) * -0.6;
			hand.x = damp(hand.x, m.x * 0.34 - clamp(a.w, -3, 3) * 0.06, 5, dt);
			hand.y = damp(hand.y, lerp(0.95, 2.72, e) - m.y * 0.12 + Math.sin(t * 0.8) * 0.045 + S.p.hero * 0.5, 4, dt);
			sticks.position.copy(hand);
			const h = Math.min(dt, 0.02);
			lift.step(hand, h, t);
			if (dt > 0.022 && !mobile) lift.step(hand, h, t);
			lift.draw();

			const dist = port ? 15.4 : 11.4, cy = port ? 2.55 : 1.62;
			camera.position.set(m.x * 0.5, cy + dist * 0.27 - m.y * 0.25, dist);
			camera.aspect = asp;
			camera.lookAt(m.x * 0.06, cy, 0);
			camera.updateProjectionMatrix();
			camera.updateMatrixWorld();

			const halfH = Math.tan((13 * Math.PI) / 180) * dist, halfW = halfH * asp;
			// Pointer on the plane through the bowl, for pushing ingredients around.
			ray.set(S.px, S.py, 0.5).unproject(camera).sub(camera.position).normalize();
			ray.multiplyScalar(-camera.position.z / ray.z).add(camera.position);
			fl.layout({ w: halfW * 0.965, port, top: cy + halfH * (port ? 0.8 : 0.62), bottom: port ? cy + 0.95 : cy - halfH * 0.5 });
			fl.step(dt, t, solids(hand), S.hover ? ray : null);
			for (const f of fl.items) {
				f.g.visible = f.on && e > 0.02;
				if (!f.on) continue;
				// A nudge sets it rocking; a soft spring brings the good side back round.
				f.w += (-(f.rot - Math.sin(t * 0.32 + f.ph) * 0.3) * 5 - f.w * 1.7 + clamp(f.vx, -2, 2) * 5) * dt;
				f.rot += f.w * dt;
				// As you scroll away the two sides part, each side moving as one.
				f.g.position.set(f.x + Math.sign(f.x || 1) * S.p.hero * (port ? 0.6 : 1.8), f.y, 0.1);
				f.g.rotation.set(Math.sin(t * 0.41 + f.ph * 2) * 0.16 - m.y * 0.12, f.rot + m.x * 0.18, f.roll * 0.5 + Math.sin(t * 0.27 + f.ph) * 0.12);
				f.in = f.ready && e > 0.45 ? damp(f.in || 0, 1, 4.5, dt) : 0;
				f.g.scale.setScalar(Math.max(0.001, f.sc * fl.scale * (1 + 0.5 * Math.sin(f.in * Math.PI) * (1 - f.in)) * f.in));
			}
			st.material.uniforms.uT.value = t;
		},
	};
}

/* --------------------------------------------------- the bowl, step by step */
export const BROTHS = {
	clear: ['#7a3908', '#d07f2b', '#f5bd57', '#8f1a08', 0.12],
	red: ['#7a1405', '#d0420f', '#f5742f', '#7a1204', 1],
	dark: ['#260d06', '#6a2a12', '#b35c22', '#6b1206', 0.7],
};
export const GYOZA_X = 6.4;
export async function build(kit, S) {
	const { M, mobile } = kit;
	const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
	const k = lights(scene, { size: 3.1, map: mobile ? 1024 : 2048 });
	floor(scene, 0.3, '#5a2300');

	const tray = (w, d, x, r) => {
		const o = X.board(M, w, d, r);
		o.position.set(x, 0.055, 0);
		scene.add(o);
		return o;
	};
	const tr1 = tray(3.7, 3.7, 0), tr2 = tray(4.7, 2.7, GYOZA_X, 0.5);
	const turn = new THREE.Group();
	turn.position.y = 0.11;
	const { group, parts } = X.ramen(M, { mobile, spoonOn: false });
	await kit.shade(group, 'ramen');
	parts.nori.traverse((m) => (m.castShadow = false)); // its long shadow would fall off the tray
	// Its own broth, so the colour can change without touching the hero bowl.
	const broth = parts.broth, own = M.broth.clone(), u = {};
	for (const [n, v] of Object.entries(M.broth.userData.u)) u[n] = n === 'uT' ? v : { value: v.value.clone ? v.value.clone() : v.value };
	own.customProgramCacheKey = M.broth.customProgramCacheKey;
	own.onBeforeCompile = (sh, r) => {
		M.broth.onBeforeCompile(sh, r);
		Object.assign(sh.uniforms, u);
	};
	broth.material = own;
	turn.add(group);
	scene.add(turn);

	const pour = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 1, 24, 24), new THREE.MeshPhysicalMaterial({ color: '#b35a16', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.88 }));
	pour.castShadow = true;
	scene.add(pour);
	const st = steam(2.4, 2.6, 0.13, '#ffffff');
	st.position.set(0, 1.9, 0);
	scene.add(st);

	const fall = (o) => ((o.userData.y = o.position.y), (o.userData.r = o.rotation.clone()));
	[...parts.chashu.children, ...parts.egg.children, ...parts.nori.children, parts.shiitake].forEach(fall);
	const drop = (o, kk, h = 2.6) => {
		o.visible = kk > 0;
		o.position.y = o.userData.y + (1 - bounce(clamp(kk))) * h;
		const r = 1 - outCubic(clamp(kk / 0.36));
		o.rotation.set(o.userData.r.x + r * 1.6, o.userData.r.y + r * 2.2, o.userData.r.z + r * 0.9);
	};
	const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), v = new V3(), qn = new THREE.Quaternion(), sc = new V3(), e3 = new THREE.Euler(), q2 = new THREE.Quaternion();
	const negi0 = parts.negi.instanceMatrix.array.slice(), nn = parts.negi.userData.count;
	const tint = new THREE.Color();
	let lastNegi = -1;

	const gy = X.gyozaPlate(M), gturn = new THREE.Group();
	await kit.shade(gy.group, 'gyoza-plate');
	gturn.position.set(GYOZA_X, 0.11, 0);
	gturn.add(gy.group);
	scene.add(gturn);
	gy.pieces.forEach((o) => (o.userData.j = { y: o.position.y, ry: o.rotation.y, flip: 0, goal: 0, wait: -1 }));
	let pokes = 0;
	const m = { x: 0, y: 0 };
	return {
		scene, camera, exposure: 1.02,
		update(dt, t, asp) {
			const P = S.p.build, port = asp < 0.8;
			m.x = damp(m.x, S.mx, 3, dt);
			m.y = damp(m.y, S.my, 3, dt);
			const p = Math.min(1, P / 0.6), pan = inOut(range(P, 0.7, 0.8)), g = range(P, 0.76, 0.95);

			const land = range(p, 0, 0.1);
			group.position.y = (1 - bounce(land)) * 3;
			group.visible = land > 0;
			const fill = smooth(range(p, 0.12, 0.26)), y = lerp(0.235, X.BROTH_Y, fill), r = X.brothRadius(y) * 1.003;
			broth.visible = fill > 0.001;
			broth.position.y = y;
			broth.scale.set(r, 1, r);
			const on = range(p, 0.1, 0.125), off = range(p, 0.24, 0.27);
			pour.visible = on > 0 && off < 1;
			const bot = lerp(6, y + 0.1, on), tp = lerp(6, y + 0.1, off);
			pour.scale.set(1 + 0.08 * Math.sin(t * 23), Math.max(0.01, tp - bot), 1 + 0.08 * Math.cos(t * 19));
			pour.position.set(0.18, (tp + bot) / 2, 0.1);

			const nd = range(p, 0.28, 0.41), nk = smooth(range(nd, 0.45, 1));
			parts.noodles.visible = nd > 0;
			parts.noodles.position.y = (1 - outCubic(nd)) * 3.2;
			parts.noodles.scale.set(lerp(0.55, 1, nk), lerp(3.4, 1, smooth(range(nd, 0.3, 1))), lerp(0.55, 1, nk));
			parts.noodles.rotation.y = (1 - outCubic(nd)) * -2;
			parts.chashu.children.forEach((o, i) => drop(o, range(p, 0.45 + i * 0.025, 0.55 + i * 0.025)));
			parts.egg.children.forEach((o, i) => drop(o, range(p, 0.6 + i * 0.03, 0.7 + i * 0.03)));
			parts.nori.children.forEach((o, i) => drop(o, range(p, 0.74 + i * 0.02, 0.83 + i * 0.02), 2.2));
			drop(parts.shiitake, range(p, 0.77, 0.86));
			const ng = range(p, 0.87, 1);
			parts.negi.visible = ng > 0;
			if (ng !== lastNegi) {
				lastNegi = ng;
				for (let i = 0; i < nn; i++) {
					const kk = clamp((ng - (i / nn) * 0.55) / 0.45), e = bounce(kk);
					m0.fromArray(negi0, i * 16).decompose(v, qn, sc);
					v.y += (1 - e) * 2.4;
					q2.setFromEuler(e3.set((1 - kk) * 6 * ((i % 3) - 1), 0, (1 - kk) * 5));
					qn.multiply(q2);
					if (kk <= 0) sc.setScalar(0.0001);
					parts.negi.setMatrixAt(i, m1.compose(v, qn, sc));
				}
				parts.negi.instanceMatrix.needsUpdate = true;
			}
			const B = BROTHS[S.broth];
			['uDeep', 'uShal', 'uOil', 'uFlake'].forEach((n, i) => u[n].value.lerp(tint.set(B[i]), 1 - Math.exp(-3 * dt)));
			u.uSpice.value = damp(u.uSpice.value, B[4], 3, dt);
			pour.material.color.copy(u.uShal.value);

			// Second dish: dumplings drop in one after another, crisp side showing.
			if (S.poke !== pokes) {
				pokes = S.poke;
				gy.pieces.forEach((o, i) => (o.userData.j.wait = i * 0.07));
			}
			gturn.visible = tr2.visible = pan > 0;
			// The ramen rolls right off, leaving clear space for the words beside the dumplings.
			turn.position.x = tr1.position.x = pan * -5;
			gy.pieces.forEach((o, i) => {
				const j = o.userData.j, kk = range(g, 0.05 + i * 0.15, 0.45 + i * 0.15);
				if (j.wait >= 0 && (j.wait -= dt) < 0) j.goal += Math.PI;
				j.flip = damp(j.flip, j.goal, 6, dt);
				o.visible = kk > 0;
				const hop = Math.sin(clamp(1 - (j.goal - j.flip) / Math.PI) * Math.PI) * (j.goal - j.flip > 0.02 ? 1 : 0);
				o.position.y = j.y + (1 - bounce(kk)) * 2.6 + hop * 0.9 + 0.2 * (0.5 - 0.5 * Math.cos(j.flip));
				o.rotation.set(0, j.ry + (1 - outCubic(kk)) * 2, 0);
				o.rotateX(j.flip + (1 - outCubic(kk)) * -2.4);
			});

			turn.rotation.y = 0.35 + S.spin.build.v * (1 - pan) + p * 0.9 + m.x * 0.08;
			gturn.rotation.y = -0.2 + S.spin.build.v * pan + g * 0.25 + m.x * 0.06;
			// Step back on squarer screens so the tray never runs under the text.
			const mach = smooth(range(P, 0.56, 0.61)), cx = pan * GYOZA_X, dist = port ? lerp(15.5, 18, mach) : 10.6 * Math.max(1, 1.9 / asp);
			const pitch = lerp(0.27, port ? 0.5 : 0.42, smooth(range(p, 0.05, 0.35)));
			k.position.set(cx + 4.4, 6.6, 1.9);
			k.target.position.set(cx, 0.4, 0);
			camera.position.set(cx + m.x * 0.35, Math.sin(pitch) * dist + 0.4 - m.y * 0.15, Math.cos(pitch) * dist);
			camera.lookAt(cx, 0.75, 0);
			camera.aspect = asp;
			// Steps on the left for the first dish; the second takes the middle.
			if (port) camera.setViewOffset(100, 100 / asp, 0, (100 / asp) * lerp(lerp(-0.1, -0.05, mach), 0.02, pan), 100, 100 / asp);
			else camera.setViewOffset(100, 100 / asp, lerp(lerp(-15, 2, mach), -15, pan), (100 / asp) * -0.06, 100, 100 / asp);
			st.material.uniforms.uT.value = t;
			st.material.uniforms.uK.value = 0.13 * smooth(range(p, 0.2, 0.5)) * (1 - pan);
		},
	};
}

/* --------------------------------------------------------------- the drinks */
export const KOHI = {
	Tiramisu: ['#4a2210', '#f0dcbc', '#8a4a1e'],
	'Irish Cream': ['#5a351c', '#ecd2a8', '#b98a52'],
	Caramel: ['#5b2a0e', '#f3d9a6', '#c26a14'],
	Hazelnut: ['#3f2012', '#dcc09a', '#6b3a1c'],
};
export const MATCHA = {
	Strawberry: ['#d01c34', '#f8e2da'],
	Mango: ['#f09a0c', '#fbe8c0'],
	Blueberry: ['#46246f', '#e9dcea'],
	'Coconut cream': ['#f4efe4', '#fbf8ef'],
	Vanilla: ['#f3e3b5', '#f7efdb'],
};
export async function drinks(kit, S) {
	const { M, mobile } = kit;
	const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
	const k = lights(scene, { size: 2.6, map: 1024 });
	k.target.position.set(0, 1, 0);
	const mk = async (kind, x, tilt) => {
		const d = X.drink(M, kind, false), g = new THREE.Group();
		await kit.shade(d.group, kind);
		g.add(d.group);
		d.group.position.y = -0.95;
		g.userData = { x, tilt, k: 0, v: 0 };
		scene.add(g);
		return { ...d, g };
	};
	const a = await mk('kohi', -0.86, 0.13), b = await mk('matcha', 0.86, -0.15);
	// Ice thrown up by the clink.
	const r = rng(2);
	const ice = [...Array(mobile ? 8 : 14)].map(() => {
		const m = X.iceCube(M);
		m.scale.setScalar(0.32 + r() * 0.3);
		scene.add(m);
		return { m, p: new V3(0, -9, 0), v: new V3(), w: new V3(r() * 6, r() * 6, r() * 6) };
	});
	const tint = new THREE.Color();
	const set = (mat, list, dt) => list.forEach((h, i) => mat.userData.u[['uA', 'uB', 'uC'][i]].value.lerp(tint.set(h), 1 - Math.exp(-4 * dt)));
	let clinks = 0, c = 0, cv = 0;
	const m = { x: 0, y: 0 };
	return {
		scene, camera, exposure: 1.02,
		update(dt, t, asp) {
			const port = asp < 1.05;
			m.x = damp(m.x, S.mx, 3, dt);
			m.y = damp(m.y, S.my, 3, dt);
			if (S.clink !== clinks) {
				clinks = S.clink;
				cv = 5.4;
				for (const i of ice) {
					i.p.set((r() - 0.5) * 0.7, 1.05 + r() * 0.2, 0.2);
					i.v.set((r() - 0.5) * 3.4, 3 + r() * 3, r() * 1.4);
				}
			}
			cv += (-c * 90 - cv * 7) * dt;
			c += cv * dt;
			for (const [d, s] of [[a, -1], [b, 1]]) {
				const q = d.g.userData;
				d.g.position.set(q.x - s * (c * 0.5) + s * 0.0, Math.sin(t * 0.9 + s) * 0.05 + (s > 0 ? 0.1 : -0.06), s * 0.12);
				d.g.rotation.set(0.05 + m.y * 0.05, S.spin.drinks.v * s * 0.4 + m.x * 0.25, q.tilt + s * c * 0.18 + Math.sin(t * 0.7 + s) * 0.02);
			}
			for (const i of ice) {
				i.v.y -= 8.5 * dt;
				i.p.addScaledVector(i.v, dt);
				i.m.position.copy(i.p);
				i.m.visible = i.p.y > -4;
				i.m.rotation.x += i.w.x * dt;
				i.m.rotation.y += i.w.y * dt;
			}
			set(M.kohi, KOHI[S.kohi], dt);
			set(M.matcha, MATCHA[S.matcha], dt);
			const dist = port ? 11.2 : 12 * Math.max(1, 1.75 / asp);
			camera.position.set(m.x * 0.3, 1.5 - m.y * 0.2, dist);
			camera.aspect = asp;
			camera.lookAt(0, 0.02, 0);
			if (port) camera.setViewOffset(100, 100 / asp, 0, (100 / asp) * -0.02, 100, 100 / asp);
			else camera.setViewOffset(100, 100 / asp, -26, (100 / asp) * -0.01, 100, 100 / asp);
		},
	};
}

/* ------------------------------------------------- the pile behind the word */
export async function rain(kit, S) {
	const { M, mobile } = kit;
	const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000);
	const k = lights(scene, { size: 900, map: 2048, pos: [420, 640, 520] });
	scene.add(new THREE.HemisphereLight('#fff6ea', '#e8b8a0', 0.7)); // keep the buried pieces appetising
	k.shadow.camera.near = -2000;
	k.shadow.camera.far = 4000;
	k.shadow.bias = -0.002;
	k.shadow.normalBias = 2;
	const { Engine, Bodies, Body, Composite } = Matter;
	const world = Engine.create({ gravity: { x: 0, y: 1, scale: 0.0016 } });
	// How far each kind leans towards us; its body is then measured from the model itself.
	const TIP = { gyoza: 0.35, maki: 0.55, karaage: 0, egg: 0.85, shiitake: 0.4, chashu: 0.95, lemon: 0, bowl: 0.32 };
	const order = mobile
		? ['gyoza', 'bowl', 'maki', 'egg', 'karaage', 'gyoza', 'chashu', 'maki', 'karaage', 'egg', 'shiitake']
		: ['gyoza', 'maki', 'bowl', 'karaage', 'egg', 'gyoza', 'chashu', 'gyoza', 'maki', 'karaage', 'shiitake', 'gyoza', 'egg', 'bowl', 'lemon', 'gyoza', 'karaage', 'maki', 'chashu', 'egg', 'karaage', 'gyoza', 'shiitake'];
	const r = rng(31);
	const items = await Promise.all(order.map(async (kind, i) => {
		await kit.turn();
		const g = new THREE.Group(), o = kind === 'bowl' ? X.miniBowl(M) : X.loose(M, kind, true), tip = new THREE.Group();
		await kit.shade(o, 'pile-' + kind, { floating: kind !== 'bowl' });
		o.rotation.y += (r() - 0.5) * (kind === 'gyoza' ? 0.9 : 3);
		tip.add(o);
		tip.rotation.x = TIP[kind];
		const b = new THREE.Box3().setFromObject(tip, true), c = b.getCenter(new V3());
		tip.position.sub(c);
		g.add(tip);
		g.visible = false;
		scene.add(g);
		return { kind, g, i, w: b.max.x - b.min.x, h: b.max.y - b.min.y, body: null, at: i * 0.13 };
	}));
	let W = 1, H = 1, base = 0, u = 90, clock = 0, walls = [], pokes = 0, tosses = 0, still = 0;
	const spawn = (it) => {
		const bw = it.w * 0.97, bh = it.h * 0.97;
		const x = u + r() * (W - 2 * u);
		it.body = Bodies.rectangle(x, -u * (1 + r() * 2), bw * u, bh * u, {
			chamfer: { radius: Math.min(bw, bh) * u * (it.kind === 'gyoza' ? 0.3 : 0.4) }, restitution: 0.18, friction: 0.6, frictionAir: 0.008, density: 0.001, angle: (r() - 0.5) * 2.4,
		});
		if (it.kind === 'bowl') {
			// Nobody wants to see ramen land face down.
			Body.setInertia(it.body, Infinity);
			Body.setAngle(it.body, (r() - 0.5) * 0.3);
		} else Body.setAngularVelocity(it.body, (r() - 0.5) * 0.16);
		Composite.add(world.world, it.body);
		it.g.visible = true;
	};
	const reset = () => {
		for (const it of items) {
			if (it.body) Composite.remove(world.world, it.body);
			it.body = null;
			it.g.visible = false;
		}
		clock = still = 0;
	};
	return {
		scene, camera, exposure: 1.02,
		/** The food lands along the bottom edge, clear of the word above it. */
		resize(w, h) {
			const nb = h - 2, nu = clamp(w / (!mobile ? 14 : w < 600 ? 6.6 : 8.5), 34, 118);
			if (w === W && Math.abs(nb - base) < 2 && nu === u) return;
			W = w; H = h; base = nb; u = nu;
			Object.assign(camera, { left: 0, right: W, top: 0, bottom: -H });
			camera.updateProjectionMatrix();
			Object.assign(k.shadow.camera, { left: -W * 0.62, right: W * 0.62, top: W * 0.5, bottom: -W * 0.5 });
			k.shadow.camera.updateProjectionMatrix();
			k.target.position.set(W / 2, -base, 0);
			k.position.set(W / 2 + 420, -base + 640, 520);
			Composite.remove(world.world, walls);
			const o = { isStatic: true, friction: 0.9 };
			walls = [Bodies.rectangle(W / 2, base + 60, W * 3, 120, o), Bodies.rectangle(-60, base - 1500, 120, 4000, o), Bodies.rectangle(W + 60, base - 1500, 120, 4000, o)];
			Composite.add(world.world, walls);
			for (const it of items) it.g.scale.setScalar(u);
			reset();
		},
		update(dt, t) {
			if (S.raining) {
				clock += dt;
				for (const it of items) if (!it.body && clock > it.at) spawn(it);
			}
			// The pointer shoves food aside; a tap tosses whatever is under it.
			const px = S.rx, py = S.ry, tap = S.rainPoke !== pokes;
			pokes = S.rainPoke;
			// The footer's button sends the whole counter up at once.
			const all = S.toss !== tosses;
			tosses = S.toss;
			if (all)
				for (const it of items)
					if (it.body) {
						Body.setVelocity(it.body, { x: (r() - 0.5) * 7, y: -(H / 58) * (0.75 + r() * 0.5) });
						if (it.kind !== 'bowl') Body.setAngularVelocity(it.body, (r() - 0.5) * 0.5);
					}
			for (const it of items) {
				if (!it.body) continue;
				const q = it.body.position, dx = q.x - px, dy = q.y - py, d = Math.hypot(dx, dy) || 1;
				if (tap && d < u * 1.5) {
					Body.setVelocity(it.body, { x: (dx / d) * 5 + (r() - 0.5) * 4, y: -11 - r() * 5 });
					if (it.kind !== 'bowl') Body.setAngularVelocity(it.body, (r() - 0.5) * 0.5);
				} else if (S.rhover && d < u * 0.85) Body.applyForce(it.body, q, { x: (dx / d) * 0.0022 * it.body.mass, y: -0.0024 * it.body.mass });
				if (q.y > base + 400) Body.setPosition(it.body, { x: W / 2, y: -u });
			}
			// Once the pile has settled there is nothing new to draw, so let the GPU rest.
			const busy = clock < 4 || tap || all || (S.rhover && items.some((it) => it.body && Math.hypot(it.body.position.x - px, it.body.position.y - py) < u * 1.2)) || items.some((it) => it.body && (it.body.speed > 0.12 || Math.abs(it.body.angularVelocity) > 0.004));
			still = busy ? 0 : still + dt;
			if (still > 0.6 || !S.raining) return false;
			const n = Math.max(1, Math.min(3, Math.round(dt / 0.0083)));
			for (let i = 0; i < n; i++) Engine.update(world, 8.33);
			for (const it of items)
				if (it.body) {
					const b = it.body;
					// A lane of depth each, so two pieces can never cut through one another.
					it.g.position.set(b.position.x, -b.position.y, ((it.i * 7) % 5) * u * 0.9);
					it.g.rotation.z = -b.angle;
				}
		},
	};
}
