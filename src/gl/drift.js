/**
 * Drift your dinner: a bowl of ramen with a car's manners. It has a nose, an
 * engine and very little grip, so it swings wide on every turn and leaves four
 * noodles on the counter where the tyre marks would be.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as X from './models.js';
import { steam } from './materials.js';
import { lights } from './views.js';
import { clamp, lerp, smooth } from './models.js';

const V3 = THREE.Vector3;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const TOPPINGS = ['egg', 'chashu', 'nori', 'shiitake', 'negi'];
/** Where each one waits on the circuit, in turns. */
const SPOTS = { nori: 0.875, chashu: 0.09, shiitake: 0.41, egg: 0.625, negi: 0.75 };
const LEAN = { egg: [0.62, 0.3, 0], chashu: [0.55, 0.4, 0], nori: [-0.5, 0.3, 0.1], shiitake: [0.35, 0.4, 0], negi: [0.3, 0.2, 0.2] };
const SIZE = { egg: 1.2, chashu: 1.1, nori: 0.95, shiitake: 1.25, negi: 3.2 };
const SCALE = 0.8, REACH = 1.12; // the bowl, and how near a topping must be to jump in

/** The circuit is a rounded box with a dip on its far side, given in turns so toppings can be placed on it. */
function circuit(cx, cz, rx, rz, n = 300) {
	const at = (a) => {
		const c = Math.cos(a), s = Math.sin(a), r = (Math.abs(c) ** 2.35 + Math.abs(s) ** 2.35) ** (-1 / 2.35), q = wrap(a + Math.PI / 2) / 0.85;
		return [cx + rx * r * c, cz + rz * r * s * (1 - 0.2 * Math.exp(-q * q))];
	};
	// Evenly spaced along its length, so kerb stones all come out the same size.
	const raw = [], len = [0], pts = [];
	for (let i = 0; i <= 720; i++) {
		raw.push(at((i / 720) * Math.PI * 2));
		if (i) len.push(len[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
	}
	for (let i = 0, j = 0; i < n; i++) {
		const l = (i / n) * len[720];
		while (len[j + 1] < l) j++;
		const k = (l - len[j]) / (len[j + 1] - len[j]);
		pts.push([raw[j][0] + (raw[j + 1][0] - raw[j][0]) * k, raw[j][1] + (raw[j + 1][1] - raw[j][1]) * k]);
	}
	const edge = pts.map((p, i) => {
		const a = pts[(i + n - 2) % n], b = pts[(i + 2) % n], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1;
		return [z / l, -x / l];
	});
	const on = (i, o) => [pts[i % n][0] + edge[i % n][0] * o, pts[i % n][1] + edge[i % n][1] * o];
	/** A flat band between two distances from the middle; keep(i) leaves gaps for dashes. */
	const band = (a, b, y, keep = () => true) => {
		const pos = [];
		for (let i = 0; i < n; i++) {
			if (!keep(i)) continue;
			const [p, q, r, s] = [on(i, a), on(i, b), on(i + 1, a), on(i + 1, b)];
			pos.push(p[0], y, p[1], q[0], y, q[1], r[0], y, r[1], r[0], y, r[1], q[0], y, q[1], s[0], y, s[1]);
		}
		return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	};
	return { at, band, on, n, near: (a) => { const [x, z] = at(a); let k = 0, best = 1e9; pts.forEach((p, i) => { const e = Math.hypot(p[0] - x, p[1] - z); if (e < best) (best = e), (k = i); }); return k; } };
}

/** Flat round puffs, thrown up when the bowl goes sideways. */
class Smoke {
	constructor(n) {
		this.mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: '#fff3dc', toneMapped: false }), n);
		this.mesh.frustumCulled = false;
		this.puffs = [...Array(n)].map(() => ({ age: 9, life: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, r: 0 }));
		this.next = 0;
		this.o = new THREE.Object3D();
	}
	add(x, z, vx, vz, r) {
		Object.assign(this.puffs[this.next++ % this.puffs.length], { age: 0, life: 0.5 + Math.random() * 0.35, x, z, y: r * 0.7, vx, vz, r });
	}
	step(dt, q) {
		this.puffs.forEach((p, i) => {
			p.age += dt;
			const k = clamp(p.age / p.life);
			p.x += p.vx * dt;
			p.z += p.vz * dt;
			p.y += dt * 0.55;
			this.o.position.set(p.x, p.y, p.z);
			this.o.quaternion.copy(q);
			this.o.scale.setScalar(Math.max(1e-4, p.r * Math.sin(Math.PI * k ** 0.55)));
			this.o.updateMatrix();
			this.mesh.setMatrixAt(i, this.o.matrix);
		});
		this.mesh.instanceMatrix.needsUpdate = true;
	}
}

/** Four noodles laid along the path, thickest where the slide was hardest. */
class Trail {
	constructor(max = 190, strands = 4) {
		Object.assign(this, { max, strands, pts: [] });
		const n = max * strands, idx = [];
		this.pos = new Float32Array(n * 6);
		for (let s = 0; s < strands; s++)
			for (let i = 0; i < max - 1; i++) {
				const a = (s * max + i) * 2;
				idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
			}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
		g.setIndex(idx);
		this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fff3dc', toneMapped: false, side: THREE.DoubleSide, depthWrite: false }));
		this.mesh.frustumCulled = false;
		this.mesh.renderOrder = -2;
		this.k = 0;
	}
	add(x, z, vx, vz, w) {
		const l = this.pts[this.pts.length - 1];
		if (l && Math.hypot(x - l.x, z - l.z) < 0.075) return 0;
		const d = Math.hypot(vx, vz) || 1, step = l ? Math.hypot(x - l.x, z - l.z) : 0;
		this.pts.push({ x, z, nx: -vz / d, nz: vx / d, w, age: 0, k: this.k++ });
		if (this.pts.length > this.max) this.pts.shift();
		return step;
	}
	step(dt) {
		for (const p of this.pts) p.age += dt;
		while (this.pts.length && this.pts[0].age > 3.4) this.pts.shift();
		const { pts, pos, max, strands } = this, n = pts.length;
		for (let s = 0; s < strands; s++)
			for (let i = 0; i < max; i++) {
				const p = pts[Math.min(i, n - 1)], o = (s * max + i) * 6;
				if (!p) { pos.fill(0, o, o + 6); continue; }
				const c = (s - (strands - 1) / 2) * 0.2 + Math.sin(p.k * 0.32 + s * 2.1) * 0.045;
				const w = 0.047 * p.w * smooth(clamp((3.4 - p.age) / 1.6)) * smooth(clamp((n - 1 - i) / 5));
				pos[o] = p.x + p.nx * (c - w); pos[o + 1] = 0.012; pos[o + 2] = p.z + p.nz * (c - w);
				pos[o + 3] = p.x + p.nx * (c + w); pos[o + 4] = 0.012; pos[o + 5] = p.z + p.nz * (c + w);
			}
		this.mesh.geometry.attributes.position.needsUpdate = true;
		this.mesh.visible = n > 1;
	}
}

export async function drift(kit, S) {
	const { M, mobile } = kit, D = S.drift;
	const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 80);
	const k = lights(scene, { size: 4.4, map: mobile ? 1024 : 2048, pos: [2.6, 9, -1.9] });
	const fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#7a2407', opacity: 0.42 }));
	fl.receiveShadow = true;
	fl.renderOrder = -1;
	scene.add(fl);
	// The circuit, in flat colour: road, kerb stones, a dashed middle and a chequered line.
	const flat = (color, order) => {
		const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }));
		m.renderOrder = order;
		m.frustumCulled = false;
		scene.add(m);
		return m;
	};
	const road = flat('#f63e02', -9), kerbA = flat('#fff3dc', -8), kerbB = flat('#c92f45', -8), dash = flat('#ff8433', -8), gridA = flat('#fff3dc', -7), gridB = flat('#23100a', -6);
	const smoke = new Smoke(mobile ? 22 : 36);
	scene.add(smoke.mesh);
	const trail = new Trail(mobile ? 120 : 190);
	scene.add(trail.mesh);

	// The bowl starts plain. Its toppings are already inside, waiting to be earned.
	const { group, parts } = X.ramen(M, { mobile: true, spoonOn: false });
	TOPPINGS.forEach((n) => (parts[n].visible = false));
	await kit.shade(group, 'ramen-drift');
	const car = new THREE.Group(), body = new THREE.Group();
	body.add(group);
	car.add(body);
	car.scale.setScalar(SCALE);
	scene.add(car);
	const st = steam(1.9, 1.9, 0.1, '#ffffff');
	scene.add(st);

	const items = await Promise.all(TOPPINGS.map(async (kind, i) => {
		await kit.turn();
		const g = new THREE.Group(), o = X.loose(M, kind, mobile);
		await kit.shade(o, 'loose-' + kind, { floating: true });
		o.traverse((m) => m.isMesh && (m.castShadow = true));
		o.rotation.set(...LEAN[kind]);
		g.add(o);
		scene.add(g);
		// A ring on the road marks where it waits.
		const spot = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.64, 48).rotateX(-Math.PI / 2), kerbA.material);
		spot.renderOrder = -5;
		scene.add(spot);
		return { kind, g, spot, i, x: 0, z: 0, fly: -1, got: false, pop: 0 };
	}));

	const p = new V3(0, 0, 0.6), v = new V3(), tgt = new V3(), ray = new V3(), out = new V3();
	let head = 0.6, turn = 0, roll = 0, pitch = 0, resets = 0, idle = 9, win = -1, asp0 = 0, tall0 = null, puff = 0, area = { x0: -3, x1: 3, z0: -3, z1: 3 };
	const ground = (x, y, o) => {
		o.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
		return o.multiplyScalar(-camera.position.y / o.y).add(camera.position);
	};
	const place = (asp) => {
		const port = D.tall, pit = port ? 1.02 : 0.93, dist = port ? 21.5 * Math.max(1, 0.86 / asp) : 19 * Math.max(1, 1.72 / asp);
		// The words have the left on wide screens, so the picture is slid right rather than seen from an angle.
		camera.setViewOffset(asp, 1, port ? 0 : -0.235 * asp, 0, asp, 1);
		camera.position.set(0, Math.sin(pit) * dist, Math.cos(pit) * dist);
		camera.lookAt(0, 0, 0);
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
		// On wide screens the words have the left side, so the counter is the right.
		const L = port ? -0.72 : 0.12, Rr = port ? 0.72 : 0.82, lo = port ? -0.62 : -0.62, hi = port ? 0.56 : 0.56;
		const l = ground(L, 0, new V3()), rr = ground(Rr, 0, new V3()), far = ground(0, hi, new V3()), near = ground(0, lo, new V3());
		area = { x0: l.x, x1: rr.x, z0: far.z, z1: near.z };
		const cx = (area.x0 + area.x1) / 2, cz = (area.z0 + area.z1) / 2, rx = (area.x1 - area.x0) / 2, rz = (area.z1 - area.z0) / 2;
		const c = circuit(cx, cz, rx, rz), n = c.n, W = 0.72, line = c.near(Math.PI / 2);
		const lay = (m, g) => (m.geometry.dispose(), (m.geometry = g));
		const stone = (i) => Math.floor(i / 5) % 2 === 0, square = (k) => (i) => (i - line + n) % n < 6 && (Math.floor(((i - line + n) % n) / 3) + k) % 2 === 0;
		lay(road, c.band(-W, W, 0.004));
		lay(kerbA, mergeGeometries([c.band(W, W + 0.13, 0.005, stone), c.band(-W - 0.13, -W, 0.005, stone)]));
		lay(kerbB, mergeGeometries([c.band(W, W + 0.13, 0.005, (i) => !stone(i)), c.band(-W - 0.13, -W, 0.005, (i) => !stone(i))]));
		lay(dash, c.band(-0.035, 0.035, 0.006, (i) => i % 10 < 5));
		lay(gridA, c.band(-W, W, 0.007, (i) => (i - line + n) % n < 6));
		lay(gridB, mergeGeometries([...Array(6)].map((_, k) => c.band(-W + k * 0.24, -W + (k + 1) * 0.24, 0.008, square(k)))));
		for (const it of items) {
			[it.x, it.z] = c.at(SPOTS[it.kind] * Math.PI * 2);
			it.spot.position.set(it.x, 0.009, it.z);
		}
		p.set(cx, 0, cz + 0.4);
		trail.pts.length = 0;
		v.set(0, 0, 0);
	};
	const again = () => {
		for (const it of items) Object.assign(it, { fly: -1, got: false, pop: 0 });
		TOPPINGS.forEach((n) => (parts[n].visible = false));
		D.got.length = 0;
		D.metres = 0;
		win = -1;
	};
	return {
		scene, camera, exposure: 1.02, brisk: true,
		/** Screen position of the next topping still waiting; the section viewer steers by it. */
		/** Clear space between the bowl and the nearest topping still waiting. */
		gap() {
			return Math.min(...items.filter((x) => !x.got && x.fly < 0).map((x) => Math.hypot(p.x - x.x, p.z - x.z) - SCALE * 1.2 - 0.5));
		},
		aim() {
			const it = items.find((x) => !x.got && x.fly < 0);
			return it && out.set(it.x, 0, it.z).project(camera);
		},
		update(dt, t, asp) {
			if (Math.abs(asp - asp0) > 0.01 || D.tall !== tall0) (tall0 = D.tall), place((asp0 = asp));
			if (D.again !== resets) (resets = D.again), again();
			const cx = (area.x0 + area.x1) / 2, cz = (area.z0 + area.z1) / 2 + 0.1;
			// Hands on, or a lazy doughnut in the middle until somebody takes the wheel.
			idle = D.live ? 0 : idle + dt;
			const mine = idle < 1.6 && win < 0;
			if (D.live) {
				if (D.key.x || D.key.y) tgt.set(p.x + D.key.x * 3, 0, p.z + D.key.y * 3);
				else ground(D.x, D.y, tgt);
				tgt.x = clamp(tgt.x, area.x0, area.x1);
				tgt.z = clamp(tgt.z, area.z0, area.z1);
			} else if (!mine) tgt.set(cx, 0, cz);
			const dx = tgt.x - p.x, dz = tgt.z - p.z, far = Math.hypot(dx, dz);
			const want = wrap(Math.atan2(dx, dz) - head);
			const steer = mine ? clamp(want * 5, -4.4, 4.4) : far > 1.1 ? clamp(want * 3, -3, 3) : win >= 0 ? 7 : 2.9;
			turn = damp(turn, steer, 7, dt);
			head = wrap(head + turn * dt);
			const fx = Math.sin(head), fz = Math.cos(head), gas = D.calm && !mine ? 0 : mine ? 15 * clamp(far / 1.1, 0.12, 1) : win >= 0 ? 2 : 2.2;
			v.x += fx * gas * dt;
			v.z += fz * gas * dt;
			let f = v.x * fx + v.z * fz, s = v.x * fz - v.z * fx;
			f *= Math.exp(-(mine ? 1.5 + 2.6 * clamp(1 - far / 1.3) : 1.35) * dt);
			s *= Math.exp(-1.7 * dt); // next to no grip: this is the drift
			v.set(fx * f + fz * s, 0, fz * f - fx * s);
			p.addScaledVector(v, dt);
			for (const [a, lo, hi] of [['x', area.x0, area.x1], ['z', area.z0, area.z1]]) {
				if (p[a] < lo) (p[a] = lo), (v[a] = Math.abs(v[a]) * 0.35);
				if (p[a] > hi) (p[a] = hi), (v[a] = -Math.abs(v[a]) * 0.35);
			}
			const slip = Math.abs(s), speed = v.length();
			if (speed > 0.5) {
				const d = trail.add(p.x, p.z, v.x, v.z, clamp(0.3 + slip * 0.5, 0.3, 1.15));
				if (mine) D.metres += d;
			}
			trail.step(dt);
			D.slide = speed > 0.9 ? (Math.atan2(slip, Math.abs(f)) * 180) / Math.PI : 0;
			// Smoke comes off the outside of the slide, more of it the further round the bowl swings.
			puff -= dt * clamp((slip - 1.1) / 1.8) * (mine ? 1 : 0);
			if (puff < 0 && !D.calm) {
				puff = 0.028;
				const e = Math.sign(s) || 1, j = () => (Math.random() - 0.5) * 0.5;
				smoke.add(p.x - fx * 0.75 + fz * e * 0.45 + j(), p.z - fz * 0.75 - fx * e * 0.45 + j(), v.x * 0.16 + j(), v.z * 0.16 + j(), 0.12 + Math.random() * 0.2 * clamp(slip / 3, 0.4, 1));
			}
			smoke.step(dt, camera.quaternion);

			// Leans out of the corner like a car on soft springs, and never dips through the counter.
			roll = damp(roll, clamp(s * 0.055, -0.17, 0.17), 8, dt);
			pitch = damp(pitch, clamp((gas - f * 1.4) * -0.008, -0.07, 0.07), 6, dt);
			car.position.set(p.x, (Math.abs(roll) + Math.abs(pitch)) * 0.34, p.z);
			car.rotation.y = head;
			body.rotation.set(pitch, 0, roll);

			for (const it of items) {
				if (it.got) {
					it.pop = Math.min(1, it.pop + dt * 2.6);
					const a = 1 + Math.sin(it.pop * Math.PI * 3) * (1 - it.pop) * 0.1;
					parts[it.kind].scale.set(a, a, a);
					it.g.visible = it.spot.visible = false;
					continue;
				}
				it.g.visible = true;
				it.spot.visible = it.fly < 0;
				it.spot.scale.setScalar(1 + Math.sin(t * 2.6 + it.i * 1.3) * 0.07);
				if (it.fly < 0) {
					it.g.position.set(it.x, 0.44 + Math.sin(t * 1.7 + it.i * 1.9) * 0.09, it.z);
					it.g.rotation.y = Math.sin(t * 0.7 + it.i) * 0.5;
					it.g.scale.setScalar(SIZE[it.kind]);
					if (mine && Math.hypot(p.x - it.x, p.z - it.z) < REACH + 0.35) it.fly = 0;
				} else {
					// Up, over the rim and in.
					it.fly = Math.min(1, it.fly + dt / 0.5);
					const e = it.fly, w = smooth(e);
					it.g.position.set(lerp(it.x, p.x, w), lerp(0.44, 0.8, e) + Math.sin(e * Math.PI) * 1.9, lerp(it.z, p.z, w));
					it.g.rotation.y += dt * 9;
					it.g.scale.setScalar(SIZE[it.kind] * lerp(1, 0.62, w));
					if (e === 1) {
						it.got = true;
						parts[it.kind].visible = true;
						D.got.push(it.kind);
						if (!D.calm) for (let a = 0; a < 9; a++) smoke.add(p.x + Math.cos(a * 0.7) * 0.9, p.z + Math.sin(a * 0.7) * 0.9, Math.cos(a * 0.7) * 1.3, Math.sin(a * 0.7) * 1.3, 0.13 + (a % 3) * 0.05);
						if (D.got.length === items.length) win = 0;
					}
				}
			}
			if (win >= 0) {
				win += dt; // a victory spin on the spot, then it hands the wheel back
				if (win > 2.4 && D.live) win = -1;
			}

			st.position.set(p.x - v.x * 0.05, 1.55, p.z - v.z * 0.05);
			st.quaternion.copy(camera.quaternion);
			st.material.uniforms.uT.value = t;
			out.set(p.x, 0.4, p.z).project(camera);
			D.sx = out.x * 0.5 + 0.5;
			D.sy = 0.5 - out.y * 0.5;
		},
	};
}
