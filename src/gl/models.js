/** Geometry for everything on the table, built from real proportions (1 unit is about 9 cm). */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V3 = THREE.Vector3;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const range = (x, a, b) => clamp((x - a) / (b - a));
export const smooth = (t) => t * t * (3 - 2 * t);
export const rng = (s) => () => {
	s = (s + 0x6d2b79f5) | 0;
	let t = Math.imul(s ^ (s >>> 15), 1 | s);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash = (x, y, z) => {
	const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
	return n - Math.floor(n);
};
function vn(x, y, z) {
	const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
	const f = smooth(x - i), g = smooth(y - j), h = smooth(z - k);
	const L = (a, b, c) => hash(i + a, j + b, k + c);
	return lerp(
		lerp(lerp(L(0, 0, 0), L(1, 0, 0), f), lerp(L(0, 1, 0), L(1, 1, 0), f), g),
		lerp(lerp(L(0, 0, 1), L(1, 0, 1), f), lerp(L(0, 1, 1), L(1, 1, 1), f), g), h
	);
}
const fbm = (x, y, z, o = 4) => {
	let s = 0, a = 0.5;
	for (let i = 0; i < o; i++) {
		s += a * vn(x, y, z);
		x = x * 2.03 + 3.1; y = y * 2.03 + 1.7; z = z * 2.03 + 9.2; a *= 0.5;
	}
	return s;
};

/* ---------------------------------------------------------------- builders */
let thin = 1;
/** Makes something with its turned shapes cut more coarsely: for dishes that are only ever seen small. */
export function thinly(k, make) {
	thin = k;
	try {
		return make();
	} finally {
		thin = 1;
	}
}
export function lathe(pts, seg = 96, samples = 80) {
	if (thin < 1) (seg = Math.min(seg, Math.max(44, Math.round(seg * thin)))), (samples = Math.min(samples, Math.max(9, Math.round(samples * thin))));
	const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new V3(x, y, 0)), false, 'centripetal');
	return new THREE.LatheGeometry(c.getPoints(samples).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), seg);
}

/** Like a lathe, but around a rounded rectangle: plates and trays. */
export function loftRect(profile, hw, hd, corner, seg = 160, samples = 60) {
	const c = new THREE.CatmullRomCurve3(profile.map(([x, y]) => new V3(x, y, 0)), false, 'centripetal').getPoints(samples);
	const pos = [], uv = [], idx = [];
	const n = 5;
	for (let j = 0; j <= samples; j++)
		for (let i = 0; i <= seg; i++) {
			const a = (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
			const k = 1 / Math.pow(Math.pow(Math.abs(ca), n) + Math.pow(Math.abs(sa), n), 1 / n);
			const inset = c[j].x; // distance inward from the rim
			const sx = Math.max(0, hw - inset), sz = Math.max(0, hd - inset);
			pos.push(ca * k * sx, c[j].y, sa * k * sz);
			uv.push(i / seg, j / samples);
		}
	for (let j = 0; j < samples; j++)
		for (let i = 0; i < seg; i++) {
			const a = j * (seg + 1) + i, b = a + seg + 1;
			idx.push(a, b, a + 1, b, b + 1, a + 1);
		}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setIndex(idx);
	g.computeVertexNormals();
	return g;
}

/** Tubes with parallel-transport frames; can be refilled every frame. */
export class Tubes {
	constructor(count, rings, radius, radial = 6) {
		Object.assign(this, { count, rings, radius, radial });
		const n = count * rings * radial;
		this.pos = new Float32Array(n * 3);
		this.nor = new Float32Array(n * 3);
		const idx = [];
		for (let s = 0; s < count; s++)
			for (let j = 0; j < rings - 1; j++)
				for (let i = 0; i < radial; i++) {
					const b = s * rings * radial, a = b + j * radial + i, c = b + j * radial + ((i + 1) % radial);
					idx.push(a, c, a + radial, c, c + radial, a + radial);
				}
		const g = (this.geometry = new THREE.BufferGeometry());
		g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
		g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
		g.setIndex(idx);
		this.cs = [...Array(radial)].map((_, i) => [Math.cos((i / radial) * 6.28318), Math.sin((i / radial) * 6.28318)]);
	}
	/** path: Float32Array of xyz, one per ring */
	set(s, path, scale = 1) {
		const { rings, radial, radius, pos, nor, cs } = this;
		let nx = 1, ny = 0, nz = 0.01;
		let o = s * rings * radial * 3;
		for (let j = 0; j < rings; j++) {
			const a = Math.max(0, j - 1) * 3, b = Math.min(rings - 1, j + 1) * 3;
			let tx = path[b] - path[a], ty = path[b + 1] - path[a + 1], tz = path[b + 2] - path[a + 2];
			const tl = Math.hypot(tx, ty, tz) || 1;
			tx /= tl; ty /= tl; tz /= tl;
			const d = nx * tx + ny * ty + nz * tz;
			nx -= d * tx; ny -= d * ty; nz -= d * tz;
			const nl = Math.hypot(nx, ny, nz) || 1;
			nx /= nl; ny /= nl; nz /= nl;
			const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
			const r = radius * scale;
			for (let i = 0; i < radial; i++, o += 3) {
				const [c, q] = cs[i];
				const x = nx * c + bx * q, y = ny * c + by * q, z = nz * c + bz * q;
				nor[o] = x; nor[o + 1] = y; nor[o + 2] = z;
				pos[o] = path[j * 3] + x * r; pos[o + 1] = path[j * 3 + 1] + y * r; pos[o + 2] = path[j * 3 + 2] + z * r;
			}
		}
	}
	commit() {
		this.geometry.attributes.position.needsUpdate = true;
		this.geometry.attributes.normal.needsUpdate = true;
	}
}

const mesh = (g, m, cast = true, receive = true) => {
	const o = new THREE.Mesh(g, m);
	o.castShadow = cast;
	o.receiveShadow = receive;
	return o;
};
const dummy = new THREE.Object3D();
/** The height of a plate's upper face at a distance from its middle. `pts` run outwards. */
const faceAt = (pts, q) => {
	for (let i = 1; i < pts.length; i++) if (q <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], range(q, pts[i - 1][0], pts[i][0]));
	return pts[pts.length - 1][1];
};
/** Sets a piece down on a round plate: whatever its shape and tilt, its lowest point touches and nothing goes through. */
function seat(o, pts, sink = 0.006) {
	const v = new V3();
	let gap = Infinity;
	o.updateMatrixWorld(true);
	o.traverse((m) => {
		if (!m.isMesh || m.isInstancedMesh) return;
		const p = m.geometry.attributes.position;
		for (let i = 0; i < p.count; i++) {
			v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
			gap = Math.min(gap, v.y - faceAt(pts, Math.hypot(v.x, v.z)));
		}
	});
	o.position.y -= gap + sink;
	return o;
}
/** A heap: every piece is let down until it lies on the plate or on those already there. */
function heap(pts, cell = 0.06) {
	const top = new Map(), v = new V3();
	return (o, sink = 9) => { // how far it may nestle into its neighbours; by default it lies on the plate whatever they do
		const low = new Map(), high = new Map();
		let gap = Infinity;
		o.updateMatrixWorld(true);
		o.traverse((m) => {
			if (!m.isMesh) return;
			const p = m.geometry.attributes.position;
			for (let i = 0; i < p.count; i++) {
				v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
				const k = Math.round(v.x / cell) * 1000 + Math.round(v.z / cell);
				low.set(k, Math.min(low.get(k) ?? 9, v.y));
				high.set(k, Math.max(high.get(k) ?? -9, v.y));
				gap = Math.min(gap, v.y - faceAt(pts, Math.hypot(v.x, v.z)) + 0.014);
			}
		});
		for (const [k, y] of low) if (top.has(k)) gap = Math.min(gap, y - top.get(k) + sink);
		o.position.y -= gap;
		for (const [k, y] of high) top.set(k, Math.max(top.get(k) ?? -9, y - gap));
		return o;
	};
}
function instances(g, m, n, place) {
	const im = new THREE.InstancedMesh(g, m, n);
	im.castShadow = im.receiveShadow = true;
	im.frustumCulled = false;
	for (let i = 0; i < n; i++) {
		dummy.position.set(0, 0, 0);
		dummy.rotation.set(0, 0, 0, 'XYZ');
		dummy.scale.set(1, 1, 1);
		place(dummy, i);
		dummy.updateMatrix();
		im.setMatrixAt(i, dummy.matrix);
	}
	return im;
}

/* ------------------------------------------------------------------- ramen */
const BOWL = [
	[0.0, 0.03], [0.4, 0.03], [0.45, 0.0], [0.47, 0.06], [0.5, 0.14], [0.78, 0.27], [1.03, 0.52], [1.17, 0.8], [1.2, 0.9], [1.185, 0.925],
	[1.16, 0.9], [1.12, 0.78], [0.98, 0.52], [0.74, 0.32], [0.42, 0.22], [0, 0.2],
];
export const BROTH_Y = 0.6;
export const brothRadius = (y) => {
	const p = [[0, 0.2], [0.42, 0.22], [0.74, 0.32], [0.98, 0.52], [1.12, 0.78], [1.16, 0.9]];
	for (let i = 1; i < p.length; i++) if (y <= p[i][1]) return lerp(p[i - 1][0], p[i][0], range(y, p[i - 1][1], p[i][1]));
	return 1.16;
};

const nests = new Map();
function nest(seed, bundles, per, rings = 66, sides = 5) {
	const id = `${seed}/${bundles}/${per}/${rings}/${sides}`;
	if (!nests.has(id)) nests.set(id, makeNest(seed, bundles, per, rings, sides));
	return nests.get(id);
}
function makeNest(seed, bundles, per, rings, sides) {
	const r = rng(seed);
	const fat = per > 12 ? 0.0225 : 0.027;
	const tubes = new Tubes(bundles * per, rings, fat, sides);
	const path = new Float32Array(rings * 3);
	let s = 0;
	for (let b = 0; b < bundles; b++) {
		const a0 = r() * 6.28, dir = r() < 0.5 ? -1 : 1, turns = 0.8 + r() * 0.9;
		const cr = r() * 0.34, ca = r() * 6.28, cx = Math.cos(ca) * cr, cz = Math.sin(ca) * cr;
		const ra = 0.26 + r() * 0.42, rb = ra * (0.55 + r() * 0.4), tilt = r() * 3.14, lift = (b / bundles) * 0.12;
		for (let k = 0; k < per; k++, s++) {
			const off = (k / per - 0.5) * 0.36 + (r() - 0.5) * 0.04, ph = r() * 6.28, yy = r() * 0.05, wob = 0.02 + r() * 0.03;
			for (let j = 0; j < rings; j++) {
				const t = j / (rings - 1), a = a0 + dir * t * turns * 6.28;
				let x = Math.cos(a) * (ra + off) , z = Math.sin(a) * (rb + off * 0.8);
				const c = Math.cos(tilt), q = Math.sin(tilt);
				let X = cx + x * c - z * q + Math.sin(t * 19 + ph) * wob, Z = cz + x * q + z * c + Math.cos(t * 17 + ph) * wob;
				const d = Math.hypot(X, Z);
				if (d > 0.88) { X *= 0.88 / d; Z *= 0.88 / d; }
				const dd = Math.min(d, 0.88) / 0.88;
				path[j * 3] = X;
				path[j * 3 + 2] = Z;
				path[j * 3 + 1] = 0.535 + lift + yy + 0.10 * (1 - dd * dd) + 0.05 * Math.sin(t * 9 + ph * 2 + b) + 0.007 * Math.sin(t * 70 + ph) - 0.16 * Math.pow(Math.abs(t * 2 - 1), 8);
			}
			tubes.set(s, path);
		}
	}
	return tubes.geometry;
}

const eggs = {};
/** Half an egg: narrower at one end, soft lip round the cut, yolk just proud of the white. */
export function eggHalf(M) {
	let eggG = eggs[thin];
	if (!eggG) {
		const pts = [];
		for (let i = 0; i <= 13; i++) {
			const a = (i / 13) * 1.5;
			pts.push([Math.sin(a), -Math.cos(a) * 0.33]);
		}
		pts.push([1.0, -0.012], [0.99, -0.002], [0.965, 0.004], [0.92, 0.005], [0.8, 0.004], [0.63, 0.002], [0.6, 0.006], [0.56, 0.013], [0.42, 0.024], [0.22, 0.03], [0, 0.031]);
		eggG = eggs[thin] = new THREE.LatheGeometry((thin < 0.4 ? pts.filter((_, i) => i > 13 ? i % 2 || i > 22 : i % 3 === 0) : pts).map(([x, y]) => new THREE.Vector2(x, y)), thin < 0.4 ? 22 : thin < 1 ? 40 : 56);
		const p = eggG.attributes.position;
		for (let i = 0; i < p.count; i++) {
			const z = p.getZ(i), k = 1 - 0.12 * z;
			p.setXYZ(i, p.getX(i) * 0.4 * k, p.getY(i) * (p.getY(i) < -0.02 ? k : 1), z * 0.52);
		}
		eggG.computeVertexNormals();
	}
	return mesh(eggG, M.egg);
}

export function chashu(M, seed, bend = 1) {
	const g = lathe([[0, -0.05], [0.38, -0.05], [0.46, -0.047], [0.49, -0.03], [0.5, 0], [0.495, 0.03], [0.47, 0.047], [0.4, 0.05], [0.2, 0.05], [0, 0.05]], 72, 28);
	const p = g.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z);
		const k = 1 + 0.17 * (fbm(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4, seed) - 0.45);
		const dip = 0.012 * (fbm(x * 9 + seed, y * 4, z * 9) - 0.45) * (r > 0.44 ? 0.4 : 1);
		p.setXYZ(i, x * k, y + dip + bend * (0.13 * x * x - 0.08 * z * z + 0.022 * Math.sin(a * 3 + seed) * r), z * k * 0.86);
		g.attributes.uv.setX(i, (seed * 0.273) % 1); // every slice its own swirl
	}
	g.computeVertexNormals();
	return mesh(g, M.chashu);
}

/** Slices laid like roof tiles round a bowl, each resting on the one before. `at` lists their angles. */
function shingle(M, at, { r, y, s = 0.8, lean = 0.32, seed = 3 }) {
	const g = new THREE.Group(), up = new V3(0, 1, 0), n = new V3(), q = new THREE.Quaternion();
	at.forEach((a, i) => {
		const c = chashu(M, seed + i * 4.7, 0.4);
		c.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
		// Tipped back against its neighbour, and a little towards the middle where the noodles hold it up.
		n.set(-Math.sin(a) * lean + Math.cos(a) * 0.08, 1, Math.cos(a) * lean + Math.sin(a) * 0.08).normalize();
		c.quaternion.setFromUnitVectors(up, n).multiply(q.setFromAxisAngle(up, i * 1.9 + a));
		c.scale.setScalar(s);
		g.add(c);
	});
	return g;
}
/** Sheets of seaweed stood in the back of a bowl, facing its middle, each one behind the last. */
function noriFan(M, at, { r, y, w, h, lean = 0.24 }) {
	const g = new THREE.Group();
	at.forEach((a, i) => {
		const n = noriSheet(M, w, h), q = r + i * 0.09;
		n.position.set(Math.sin(a) * q, y - i * 0.035, -Math.cos(a) * q);
		n.rotation.set(-lean, -a, (0.5 - (i + 0.5) / at.length) * 0.42 * Math.sign(at[1] - at[0]) + 0.03, 'YXZ');
		g.add(n);
	});
	return g;
}
export function noriSheet(M, w = 0.95, h = 1.05) {
	const g = new THREE.PlaneGeometry(w, h, Math.ceil(24 * thin), Math.ceil(24 * thin));
	const p = g.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const x = p.getX(i), y = p.getY(i);
		p.setZ(i, 0.17 * x * x + 0.035 * Math.sin(y * 4 + x * 2.4) + 0.05 * y * y + 0.03 * (fbm(x * 3 + 5, y * 3, 1) - 0.45));
		p.setX(i, x + 0.02 * (fbm(y * 9, x * 2, 3) - 0.45));
		p.setY(i, y + 0.02 * (fbm(x * 9, y * 2, 8) - 0.45));
	}
	g.computeVertexNormals();
	return mesh(g, M.nori);
}

/** Sliced spring onion: a green outer leaf and a paler one inside it, never perfectly round. */
const negiGeo = (seg = 20, n = 14) => {
	const ring = (r, w, h) => lathe([[r - w, -h], [r - w * 0.25, -h], [r, -h * 0.6], [r, h * 0.6], [r - w * 0.25, h], [r - w, h], [r - w, 0], [r - w, -h]], seg, n);
	let g = mergeGeometries([ring(0.075, 0.0085, 0.02), ring(0.0625, 0.0075, 0.018), ring(0.05, 0.007, 0.0165)]);
	g.deleteAttribute('uv');
	g.deleteAttribute('normal');
	g = mergeVertices(g, 1e-4);
	const p = g.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.07 * Math.sin(a * 2 + 0.6) + 0.03 * Math.sin(a * 5);
		p.setX(i, p.getX(i) * k * 1.05);
		p.setZ(i, p.getZ(i) * k * 0.94);
	}
	g.computeVertexNormals();
	return g;
};

export function chopstick(M, len = 4.6, thick = 0.05) {
	const g = new THREE.CylinderGeometry(thick, thick * 0.5, len, 20, 12);
	const m = mesh(g, M.bamboo);
	return m;
}

export function shiitake(M) {
	return mesh(lathe([[0, -0.02], [0.22, -0.02], [0.28, -0.035], [0.31, -0.015], [0.305, 0.04], [0.24, 0.115], [0.12, 0.165], [0, 0.17]], 52, 28), M.shiitake);
}

function spoon(M) {
	const nu = 60, nv = 26, pos = [], uv = [], idx = [];
	for (let i = 0; i <= nu; i++)
		for (let j = 0; j <= nv; j++) {
			const u = i / nu, v = (j / nv) * 2 - 1;
			const head = smooth(range(u, 0, 0.1)) * (1 - smooth(range(u, 0.3, 0.5)));
			const w = (0.075 + 0.17 * head + 0.02 * u) * Math.sqrt(Math.max(0.0, 1 - Math.pow(Math.max(0, (u - 0.93) / 0.07), 2)));
			const lift = 1.5 * Math.pow(Math.max(0, u - 0.36), 1.35);
			pos.push(v * w, lift + (0.13 * head + 0.035) * v * v, u * 1.45);
			uv.push(j / nv, 0.62 + 0.3 * u);
		}
	for (let i = 0; i < nu; i++)
		for (let j = 0; j < nv; j++) {
			const a = i * (nv + 1) + j, b = a + nv + 1;
			idx.push(a, b, a + 1, b, b + 1, a + 1);
		}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setIndex(idx);
	g.computeVertexNormals();
	return mesh(g, M.celadon);
}

/** The full bowl. `parts` are separate so they can fall in one by one. */
/** `far` (0 to 3) thins out what cannot be made out when the bowl is one small dish among many; 3 is a speck across the table. */
export function ramen(M, { mobile = false, spoonOn = true, lite = false, far = 0 } = {}) {
	const group = new THREE.Group(), parts = {};
	const add = (k, o) => ((parts[k] = o), group.add(o), o);
	add('bowl', mesh(lite || far ? lathe(BOWL, 56, far > 1 ? 30 : 44) : lathe(BOWL, 108, 64), M.bowl));

	const bg = new THREE.CircleGeometry(1, 96);
	bg.rotateX(-Math.PI / 2);
	const broth = add('broth', mesh(bg, M.broth, false));
	broth.position.y = BROTH_Y;
	broth.scale.set(brothRadius(BROTH_Y), 1, brothRadius(BROTH_Y));
	broth.renderOrder = 2;

	add('noodles', mesh(far > 2 ? nest(11, 8, 6, 22, 3) : far ? nest(11, 8, 11, far > 1 ? 28 : 36, far > 1 ? 3 : 4) : lite ? nest(11, 4, 11) : mobile ? nest(11, 9, 11) : nest(11, 11, 13), M.noodle));

	add('chashu', shingle(M, [-0.12, 0.5, 1.12], { r: 0.63, y: 0.83, s: 0.78 }));
	const eggs = add('egg', new THREE.Group());
	[[-0.33, 0.86, 0.65, 0.24, 0.5, 0.14], [-0.79, 0.87, 0.06, 0.05, 0.16, 0.26]].forEach(([x, y, z, rx, ry, rz]) => {
		const e = eggHalf(M);
		e.position.set(x, y, z);
		e.rotation.set(rx, ry, rz);
		e.scale.setScalar(0.74);
		eggs.add(e);
	});
	add('nori', noriFan(M, [0.42, 0.8], { r: 0.85, y: 1.03, w: 0.74, h: 0.94 }));

	const mush = add('shiitake', shiitake(M));
	mush.position.set(-0.3, 0.78, -0.52);
	mush.rotation.set(-0.2, 0.5, 0.2);

	const r = rng(5);
	const N = lite ? 22 : far > 2 ? 16 : far ? 34 : mobile ? 56 : 90;
	const negi = add('negi', instances(far ? negiGeo(7, 3) : negiGeo(11, 7), M.negi, N, (d, i) => {
		const cluster = i < N * 0.72;
		const a = r() * 6.28, q = Math.sqrt(r()) * (cluster ? 0.28 : 0.82);
		const x = (cluster ? 0.02 : 0) + Math.cos(a) * q, z = (cluster ? 0.02 : 0) + Math.sin(a) * q;
		d.position.set(x, cluster ? 0.755 + 0.11 * (1 - q / 0.28) * r() : 0.70 + r() * 0.03, z);
		d.rotation.set((r() - 0.5) * 1.7, r() * 3, (r() - 0.5) * 1.7);
		d.scale.setScalar(0.62 + r() * 0.5);
	}));
	negi.userData.count = N;

	if (spoonOn) {
		const sp = add('spoon', spoon(M));
		sp.position.set(-0.36, 0.6, -0.1);
		sp.rotation.set(-0.08, -2.35, 0.1);
		sp.position.set(-0.42, 0.62, -0.34);
	}
	return { group, parts };
}

/* ---------------------------------------------------------- lifted noodles */
/** Strands draped over chopsticks, both ends in the bowl; Verlet integrated. */
export class Lift {
	constructor(M, strands = 34) {
		this.S = strands;
		this.N = 30;
		this.sub = 2;
		const n = strands * this.N;
		this.p = new Float32Array(n * 3);
		this.q = new Float32Array(n * 3);
		this.rest = new Float32Array(strands);
		this.pin = new Float32Array(strands * 6);
		this.top = new Float32Array(strands * 2);
		this.rings = (this.N - 1) * this.sub + 1;
		this.tubes = new Tubes(strands, this.rings, strands > 40 ? 0.0245 : 0.029, 6);
		this.mesh = mesh(this.tubes.geometry, M.noodle);
		this.mesh.frustumCulled = false;
		this.path = new Float32Array(this.rings * 3);
		const r = rng(3);
		for (let s = 0; s < strands; s++) {
			const x = (s / (strands - 1) - 0.5) * 0.92;
			this.top[s * 2] = x;
			this.top[s * 2 + 1] = (r() - 0.5) * 0.05;
			const a = r() * 0.5;
			this.pin.set([x * 1.05 + (r() - 0.5) * 0.18, 0.66, 0.16 + a * 0.5, x * 0.9 + (r() - 0.5) * 0.22, 0.66, -0.1 - a * 0.5], s * 6);
			this.rest[s] = 1.04 + r() * 0.07;
		}
		this.reset(new V3(0, 3, 0));
	}
	reset(h) {
		const { S, N, p, q, pin, top } = this;
		for (let s = 0; s < S; s++)
			for (let i = 0; i < N; i++) {
				const t = i / (N - 1), o = (s * N + i) * 3, k = s * 6, up = 1 - Math.abs(t * 2 - 1);
				const e = t < 0.5 ? 0 : 3;
				p[o] = lerp(pin[k + e], h.x + top[s * 2], smooth(up));
				p[o + 1] = lerp(pin[k + 1], h.y, up);
				p[o + 2] = lerp(pin[k + e + 2], h.z + (t < 0.5 ? 0.05 : -0.05), up);
				q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2];
			}
	}
	step(h, dt, t) {
		const { S, N, p, q, pin, top, rest } = this;
		const g = -7 * dt * dt, mid = (N - 1) / 2;
		const i0 = Math.floor(mid), i1 = Math.ceil(mid);
		for (let s = 0; s < S; s++) {
			const b = s * N * 3, k = s * 6;
			const hx = h.x + top[s * 2], hy = h.y + top[s * 2 + 1], hz = h.z;
			const seg = (rest[s] * (h.y - pin[k + 1])) / mid;
			const w = Math.sin(t * 1.1 + s * 0.35) * 0.35 * dt * dt;
			for (let i = 1; i < N - 1; i++) {
				const o = b + i * 3;
				for (let c = 0; c < 3; c++) {
					const v = (p[o + c] - q[o + c]) * 0.972;
					q[o + c] = p[o + c];
					p[o + c] += v + (c === 1 ? g : c === 0 ? w : w * 0.5);
				}
			}
			for (let it = 0; it < 9; it++) {
				p[b] = pin[k]; p[b + 1] = pin[k + 1]; p[b + 2] = pin[k + 2];
				const e = b + (N - 1) * 3;
				p[e] = pin[k + 3]; p[e + 1] = pin[k + 4]; p[e + 2] = pin[k + 5];
				const m0 = b + i0 * 3, m1 = b + i1 * 3;
				p[m0] = hx; p[m0 + 1] = hy; p[m0 + 2] = hz + 0.055;
				p[m1] = hx; p[m1 + 1] = hy; p[m1 + 2] = hz - 0.055;
				for (let i = 0; i < N - 1; i++) {
					if (i === i0 && i1 !== i0) continue;
					const a = b + i * 3, c = a + 3;
					const dx = p[c] - p[a], dy = p[c + 1] - p[a + 1], dz = p[c + 2] - p[a + 2];
					const d = Math.hypot(dx, dy, dz) || 1e-5;
					const f = ((d - seg) / d) * 0.5;
					p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f;
					p[c] -= dx * f; p[c + 1] -= dy * f; p[c + 2] -= dz * f;
				}
			}
		}
	}
	draw() {
		const { S, N, sub, p, path, rings } = this;
		for (let s = 0; s < S; s++) {
			const b = s * N;
			for (let j = 0; j < rings; j++) {
				const i = Math.min(N - 2, Math.floor(j / sub)), t = j / sub - i;
				const a = (b + Math.max(0, i - 1)) * 3, m = (b + i) * 3, n = (b + i + 1) * 3, z = (b + Math.min(N - 1, i + 2)) * 3;
				// Fresh noodles keep a little crimp from the cutter; it relaxes over the sticks.
				const crimp = 0.0085 * Math.min(1, Math.abs(j - rings / 2) / 6), wave = j * 0.62 + s * 2.1;
				for (let c = 0; c < 3; c++) {
					const p0 = p[a + c], p1 = p[m + c], p2 = p[n + c], p3 = p[z + c];
					path[j * 3 + c] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t) + (c === 0 ? Math.sin(wave) * crimp : c === 2 ? Math.cos(wave * 0.9) * crimp : 0);
				}
			}
			this.tubes.set(s, path);
		}
		this.tubes.commit();
	}
}

/* ------------------------------------------------------------------- gyoza */
const gyozaGeo = {};
/** Six folds, none quite the same width: where each begins along the seam, 0 to 1. */
const FOLDS = [0.085, 0.215, 0.365, 0.5, 0.645, 0.775, 0.9];
/** How far a wrapper stands at one place along its length: height of the seam and half-width of the foot. */
const crown = (u) => 0.455 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.7)), 0.5);
const girth = (u) => 0.205 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.5)), 0.58);
const curve = (u) => 0.2 * u * u - 0.07;
/**
 * A round wrapper folded over its filling. The back stays smooth; the front is
 * gathered into folds that lie over one another at the seam and melt into the
 * belly below. The seam is pinched thin, and the foot is flat from the pan.
 */
export function gyozaGeometry(lite = false) {
	if (gyozaGeo[lite]) return gyozaGeo[lite];
	const nu = lite > 2.5 ? 36 : lite > 1.5 ? 60 : lite > 1 ? 84 : lite ? 110 : 220, side = lite > 2.5 ? 8 : lite > 1.5 ? 11 : lite > 1 ? 14 : lite ? 20 : 36, foot = lite > 1 ? 3 : lite ? 6 : 10, nv = side * 2 + foot, pos = [], idx = [];
	/** The cloth between two folds: a long soft rise, then it tucks under the next one. */
	const cloth = (k) => {
		let i = 0;
		while (i < FOLDS.length - 1 && k > FOLDS[i + 1]) i++;
		if (k <= FOLDS[0] || k >= FOLDS[6]) return 0;
		const f = (k - FOLDS[i]) / (FOLDS[i + 1] - FOLDS[i]);
		return f < 0.76 ? smooth(f / 0.76) : 1 - smooth((f - 0.76) / 0.24);
	};
	for (let i = 0; i <= nu; i++) {
		// Rings crowd towards the tips, where the shape closes.
		const u = Math.sin(((i / nu) * 2 - 1) * Math.PI * 0.5) * 0.999, H = crown(u), W = girth(u), mid = 1 - u * u;
		for (let j = 0; j < nv; j++) {
			let front = 1, t = 1, across = 0; // t runs from the seam (0) to the foot (1)
			if (j < side) t = j / (side - 1);
			else if (j < side + foot) across = 1 - (2 * (j - side + 1)) / (foot + 1);
			else (front = -1), (t = 1 - (j - side - foot) / (side - 1));
			let y, z;
			if (j >= side && j < side + foot) {
				y = 0;
				z = across * W * 0.8;
			} else {
				// Pinched edge, shoulders, belly, and a rounded turn into the flat foot.
				const lip = 0.021 + 0.008 * range(t, 0, 0.1), swell = Math.pow(Math.sin(Math.PI * 0.5 * range(t, 0.11, 0.74)), 1.25);
				const heel = range(t, 0.8, 1), full = lip * Math.min(1, W * 9) + (W * (front > 0 ? 1.06 : 0.94) - lip * Math.min(1, W * 9)) * swell;
				z = full * (1 - 0.2 * (1 - Math.sqrt(Math.max(0, 1 - heel * heel))));
				y = H * (1 - t) + 0.012 * mid * Math.sin(Math.PI * range(t, 0.7, 1));
				if (front > 0) {
					// Folds lean as they fall, and fade out on the belly.
					const k = (u * (1 - 0.1 * t) - 0.24 * t * mid + 1) / 2, hold = smooth(range(t, 0.02, 0.14)) * (1 - smooth(range(t, 0.3, 0.8)));
					z += (cloth(k) - 0.42) * 0.058 * hold * Math.pow(mid, 0.45);
				}
				// The seam wanders a little where each fold was pressed into it.
				const pinch = 1 - smooth(range(t, 0, 0.26)), k0 = (u + 1) / 2;
				const sway = (cloth(k0) - 0.5) * 0.012 * mid * pinch - 0.05 * mid * (1 - smooth(range(t, 0, 0.6)));
				z = front * z + sway;
				y += (cloth(k0) - 0.5) * 0.006 * mid * pinch;
			}
			// Filling pushes back unevenly, but never sharply.
			const n = fbm(u * 1.7 + 4, z * 2.2, y * 2.2) - 0.45, soft = j >= side && j < side + foot ? 0.1 : smooth(range(t, 0.2, 0.6)) * (1 - 0.6 * range(t, 0.86, 1));
			pos.push(u * 0.665, y + n * 0.012 * soft * mid, z + n * 0.045 * soft * mid * front + curve(u));
		}
	}
	for (let i = 0; i < nu; i++)
		for (let j = 0; j < nv; j++) {
			const a = i * nv + j, b = i * nv + ((j + 1) % nv), c = a + nv, d = b + nv;
			idx.push(a, b, c, b, d, c);
		}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setIndex(idx);
	g.computeVertexNormals();
	return (gyozaGeo[lite] = g);
}

/** The crisp lace they arrive with: a thin fried film that follows the foot and lifts at its edge. */
function lace() {
	const n = 120, m = 16, pos = [], uv = [], idx = [];
	for (let i = 0; i <= n; i++)
		for (let j = 0; j <= m; j++) {
			const a = (i / n) * Math.PI * 2, t = j / m, c = Math.cos(a), s = Math.sin(a), u = c * 0.93;
			const x0 = u * 0.665, z0 = Math.sign(s) * girth(u) * 0.78 * Math.min(1, Math.abs(s) * 1.6) + curve(u);
			const k = 0.05 + 0.1 * fbm(c * 1.9 + 3, s * 1.9, 1);
			pos.push(x0 + c * t * k * 1.25, 0.008 + 0.03 * t * t * (0.4 + fbm(c * 3 + 5, s * 3, 2)), z0 + s * t * k * 1.3);
			uv.push(i / n, t);
		}
	for (let i = 0; i < n; i++)
		for (let j = 0; j < m; j++) {
			const a = i * (m + 1) + j, b = a + m + 1;
			idx.push(a, a + 1, b, b, a + 1, b + 1);
		}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setIndex(idx);
	g.computeVertexNormals();
	return g;
}

export function gyoza(M, withLace = true, lite = false) {
	const g = new THREE.Group();
	g.add(mesh(gyozaGeometry(lite), M.dough));
	if (withLace) g.add(mesh(lace(), M.lace));
	return g;
}

const PLATE = [[0.32, 0.03], [0.26, 0.0], [0.2, 0.02], [0.08, 0.08], [0.0, 0.17], [0.02, 0.19], [0.1, 0.12], [0.24, 0.075], [0.6, 0.07], [3, 0.07]];
export function sauceBowl(M, r = 0.42) {
	const g = new THREE.Group();
	const b = mesh(lathe([[0, 0.02], [0.24, 0.0], [0.27, 0.05], [0.38, 0.17], [0.43, 0.33], [0.415, 0.345], [0.39, 0.32], [0.34, 0.18], [0.22, 0.08], [0, 0.07]], 72, 60), M.celadon);
	const s = mesh(new THREE.CircleGeometry(0.372, thin < 0.4 ? 16 : 48).rotateX(-Math.PI / 2), M.soy, false);
	s.position.y = 0.25;
	g.add(b, s);
	g.scale.setScalar(r / 0.42);
	return g;
}

export function gyozaPlate(M) {
	const g = new THREE.Group(), pieces = [];
	g.add(mesh(loftRect(PLATE, 1.75, 0.98, 0.3), M.celadon));
	for (let i = 0; i < 4; i++) {
		const z = gyoza(M);
		z.position.set(-1.16 + i * 0.55, 0.075, 0.02 + (i % 2) * 0.03);
		z.rotation.y = Math.PI / 2 - 0.42 + (i % 2 ? 0.04 : -0.04); // three-quarter on, pleats showing
		g.add(z);
		pieces.push(z);
	}
	const s = sauceBowl(M, 0.4);
	s.position.set(1.2, 0.08, -0.12);
	g.add(s);
	return { group: g, pieces };
}

/* ----------------------------------------------------------------- karaage */
const nuggets = [];
/** Torn thigh pieces under a thick starch batter that has set in chipped terraces. */
function nuggetGeometry(k, fine = 27) {
	const id = `${k}/${fine}`;
	const step = (x, n) => {
		const k = x * n, i = Math.floor(k);
		return (i + smooth(range(k - i, 0.35, 1))) / n;
	};
	if (nuggets[id]) return nuggets[id];
	{
		let q = new THREE.IcosahedronGeometry(0.34, fine);
		q.deleteAttribute('normal');
		q.deleteAttribute('uv');
		q = mergeVertices(q, 1e-4);
		const p = q.attributes.position, v = new V3(), n = new V3();
		for (let i = 0; i < p.count; i++) {
			v.fromBufferAttribute(p, i);
			n.copy(v).normalize();
			const big = fbm(n.x * 1.35 + k * 7, n.y * 1.35, n.z * 1.35) - 0.45, fold = Math.abs(fbm(n.x * 2.6 + k * 3, n.y * 2.6 + 3, n.z * 2.6, 3) - 0.44);
			const flake = step(fbm(n.x * 4.2 + k, n.y * 4.2, n.z * 4.2 + 2), 7) - 0.45, crumb = fbm(n.x * 13, n.y * 13 + k, n.z * 13, 3) - 0.45;
			v.multiplyScalar(1 + big * 0.8 - 0.12 * Math.exp(-fold * 15) + flake * 0.15 + crumb * 0.075);
			p.setXYZ(i, v.x * 1.18, v.y * 0.84, v.z);
		}
		q.computeVertexNormals();
		return (nuggets[id] = q);
	}
}

const FINE = [27, 12, 9, 5]; // how finely the batter is cut, by distance
const KARA = [[0, 0.13], [0.55, 0.15], [1.02, 0.29], [1.4, 0.53]];
export function karaageBowl(M, far = 0) {
	const g = new THREE.Group(), pieces = [];
	g.add(mesh(lathe([[0, 0.04], [0.5, 0.02], [0.55, 0.0], [0.6, 0.06], [1.05, 0.22], [1.42, 0.5], [1.44, 0.53], [1.4, 0.53], [1.02, 0.29], [0.55, 0.15], [0, 0.13]], far ? 64 : 110, far ? 40 : 70), M.stone));
	const r = rng(8);
	// Five round the plate with a gap left for the lemon, one in the middle, three on those, one on top.
	const lay = heap(KARA), spots = [];
	for (let i = 0; i < 5; i++) spots.push([2.62 + 0.96 + i * 1.09, 0.75]);
	spots.push([0, 0.02], [-0.5, 0.42], [1.5, 0.4], [3.7, 0.42], [1, 0.05]);
	spots.forEach(([a, q], i) => {
		const c = mesh(nuggetGeometry(i % 4, FINE[far]), M.karaage);
		c.position.set(Math.cos(a) * q, 3, Math.sin(a) * q);
		c.rotation.set((r() - 0.5) * 1.1, r() * 6, (r() - 0.5) * 1.1);
		c.scale.setScalar((i < 6 ? 0.84 : 0.9) + r() * 0.1);
		g.add(lay(c, i < 6 ? 9 : 0.15));
		pieces.push(c);
	});
	for (const [x, z, a] of [[-0.74, 0.8, -0.5], [-1.06, 0.32, -0.95]]) {
		const l = lemonHalf(M);
		l.position.set(x, 3, z);
		l.rotation.set(0.1, a - 1.2, -0.75);
		l.scale.set(0.68, 0.76, 0.76);
		g.add(lay(l));
		pieces.push(l);
	}
	const crest = new THREE.Box3().setFromObject(pieces[9]).max.y;
	const r2 = rng(17);
	g.add(instances(far ? negiGeo(7, 3) : negiGeo(12, 8), M.negi, far > 2 ? 9 : far ? 20 : 34, (d) => {
		const a = r2() * 6.28, q = r2() * 0.3;
		d.position.set(Math.cos(a) * q, crest - 0.02 - q * q * 1.5 + r2() * 0.03, Math.sin(a) * q);
		d.rotation.set(r2() * 3, r2() * 3, r2() * 3);
		d.scale.setScalar(0.7);
	}));
	return { group: g, pieces };
}

/* -------------------------------------------------------------------- maki */
/** An uramaki piece: rice outside, a tempura middle. `kind` is what is in the batter: ebi, tori or yasai. */
export function makiPiece(M, lite = false, kind = 'ebi') {
	const g = new THREE.Group();
	const R = 0.36, H = 0.4;
	const core = mesh(new THREE.CylinderGeometry(R - 0.02, R - 0.02, H - 0.03, lite > 2 ? 18 : 40), M.riceCore);
	const grain = new THREE.SphereGeometry(1, lite > 1 ? 4 : lite ? 5 : 6, lite ? 3 : 4).scale(...(lite > 2 ? [0.042, 0.07, 0.024] : lite > 1 ? [0.027, 0.054, 0.021] : lite ? [0.0225, 0.047, 0.019] : [0.0185, 0.042, 0.017]));
	const r = rng(21);
	// A small one stands on its plate, so nothing is spent on the underside.
	const N = lite > 2 ? 90 : lite > 1 ? 300 : lite ? 430 : 960, side = lite > 2 ? 62 : lite > 1 ? 220 : lite ? 320 : 660, under = lite ? 0 : 1, up = new V3(), out = new V3(), axis = new V3(), basis = new THREE.Matrix4();
	const rice = instances(grain, M.rice, N, (d, i) => {
		const a = r() * 6.28, spin = r() * 6.28;
		if (i < side) out.set(Math.cos(a), 0, Math.sin(a));
		else out.set(0, i % 2 || !under ? 1 : -1, 0);
		// Lay each grain flat against the surface, pointing any which way.
		up.set(i < side ? -Math.sin(a) : 1, 0, i < side ? Math.cos(a) : 0);
		axis.copy(up).applyAxisAngle(out, spin).addScaledVector(out, (r() - 0.5) * 0.16).normalize();
		up.crossVectors(out, axis).normalize();
		basis.makeBasis(up, axis, out.clone().crossVectors(up, axis));
		d.quaternion.setFromRotationMatrix(basis);
		if (i < side) d.position.set(Math.cos(a) * (R - 0.008 + r() * 0.012), (r() - 0.5) * (H - 0.03), Math.sin(a) * (R - 0.008 + r() * 0.012));
		else {
			const q = 0.24 + Math.sqrt(r()) * 0.105;
			d.position.set(Math.cos(a) * q, (i % 2 || !under ? 1 : -1) * (H / 2 - 0.012 + r() * 0.008), Math.sin(a) * q);
		}
		d.scale.setScalar(0.88 + r() * 0.24);
	});
	const seeds = instances(new THREE.SphereGeometry(1, lite ? 5 : 7, lite ? 3 : 5).scale(0.011, 0.02, 0.006), M.sesame, lite > 2 ? 8 : lite ? 16 : 34, (d) => {
		const a = r() * 6.28;
		d.position.set(Math.cos(a) * (R + 0.017), (r() - 0.5) * (H - 0.06), Math.sin(a) * (R + 0.017));
		d.rotation.set(0, -a + Math.PI / 2, r() * 6, 'YXZ');
	});
	const nori = mesh(new THREE.CylinderGeometry(0.215, 0.215, H + 0.012, lite > 2 ? 18 : 40, 1, true), M.nori);
	const fill = new THREE.Group();
	// Cut fillings packed round the middle, the way a knife leaves them: rounded wedges with a little rice between.
	const wedge = (m, a0, a1, r0, r1, lift = 0) => {
		const sh = new THREE.Shape(), b = 0.012, k = 0.028;
		const at = (a, q) => [Math.cos(a) * q, Math.sin(a) * q];
		const A = a0 + k / r1, B = a1 - k / r1, C = a1 - k / r0, D = a0 + k / r0;
		sh.moveTo(...at(A, r1));
		for (let q = 1; q <= 14; q++) sh.lineTo(...at(A + ((B - A) * q) / 14, r1 * (1 - 0.03 * Math.sin(q * 1.3 + a0))));
		sh.quadraticCurveTo(...at(a1, r1), ...at(a1, r1 - k));
		sh.lineTo(...at(a1, r0 + k));
		sh.quadraticCurveTo(...at(a1, r0), ...at(C, r0));
		sh.lineTo(...at(D, r0));
		sh.quadraticCurveTo(...at(a0, r0), ...at(a0, r0 + k));
		sh.lineTo(...at(a0, r1 - k));
		sh.quadraticCurveTo(...at(a0, r1), ...at(A, r1));
		const q = new THREE.ExtrudeGeometry(sh, { depth: H - b * 2, bevelEnabled: true, bevelSize: b * 0.7, bevelThickness: b, bevelSegments: lite ? 1 : 3, curveSegments: lite ? 2 : 6, steps: 1 });
		q.translate(0, 0, b - H / 2).rotateX(-Math.PI / 2);
		const o = mesh(q, m);
		o.scale.y = 1 + lift;
		fill.add(o);
	};
	// Tempura: a rough golden jacket with the cut filling showing inside, packed in beside cucumber and avocado.
	const TX = -0.058, batter = new THREE.CylinderGeometry(0.138, 0.138, H + 0.03, lite > 2 ? 14 : lite ? 40 : 84, lite > 2 ? 1 : lite ? 4 : 8), bp = batter.attributes.position;
	for (let i = 0; i < bp.count; i++) {
		const x = bp.getX(i), z = bp.getZ(i), y = bp.getY(i), a = Math.atan2(z, x), q = Math.hypot(x, z);
		const k = q < 0.01 ? 1 : 1 + 0.14 * (fbm(Math.cos(a) * 2.6 + 4, Math.sin(a) * 2.6, y * 4) - 0.45) + 0.1 * (fbm(Math.cos(a) * 8, Math.sin(a) * 8 + 2, y * 14) - 0.45);
		bp.setXYZ(i, x * k + TX, y, z * k);
	}
	batter.computeVertexNormals();
	fill.add(mesh(batter, M.karaage));
	// A cut face: flat, just proud of the batter, soft at its edge.
	const inside = (m, r, x, z) => {
		const c = mesh(lathe([[r, H / 2 - 0.01], [r, H / 2 + 0.017], [r * 0.93, H / 2 + 0.0235], [r * 0.6, H / 2 + 0.026], [0, H / 2 + 0.027]], lite ? 22 : 40, 9), m);
		c.scale.z = 0.92;
		c.position.set(x + TX, 0, z);
		fill.add(c);
	};
	if (kind === 'yasai') inside(M.ninjin, 0.05, -0.045, 0.04), inside(M.avocado, 0.046, 0.054, 0.032), inside(M.kyuri, 0.044, 0, -0.06);
	else inside(M[kind], 0.103, 0, 0);
	wedge(M.kyuri, -1.02, -0.06, 0.1, 0.2, 0.02);
	wedge(M.avocado, 0.06, 1.02, 0.1, 0.2, 0.01);
	// Between them it is dark, not white.
	const pit = mesh(new THREE.CylinderGeometry(0.212, 0.212, H - 0.012, lite > 2 ? 16 : 30), M.nori);
	fill.add(pit);
	if (kind !== 'ebi') return g.add(core, rice, seeds, nori, fill), g;
	const r3 = rng(5), roe = instances(new THREE.SphereGeometry(0.0135, lite ? 5 : 10, lite ? 4 : 8), M.tobiko, lite > 2 ? 12 : lite ? 26 : 46, (d, i) => {
		const n = lite > 2 ? 12 : lite ? 26 : 46, q = Math.sqrt((i + 0.4) / n) * 0.082, a = i * 2.39996;
		d.position.set(TX + Math.cos(a) * q + (r3() - 0.5) * 0.008, H / 2 + 0.03 + (0.082 - q) * 0.28 + r3() * 0.006, Math.sin(a) * q + (r3() - 0.5) * 0.008);
	});
	g.add(core, rice, seeds, nori, fill, roe);
	return g;
}

export function makiPlate(M) {
	const g = new THREE.Group(), pieces = [];
	g.add(mesh(loftRect(PLATE, 1.95, 0.8, 0.3), M.celadon));
	for (let i = 0; i < 5; i++) {
		const m = makiPiece(M);
		m.position.set(-1.28 + i * 0.6, 0.275, i % 2 ? 0.06 : -0.06);
		m.rotation.y = i * 1.3;
		g.add(m);
		pieces.push(m);
	}
	const lying = pieces[4];
	lying.rotation.set(Math.PI / 2 - 0.05, 0.0, 0.35);
	lying.position.set(1.25, 0.44, 0.08);
	return { group: g, pieces };
}

/* ------------------------------------------------------------------ drinks */
export function iceCube(M) {
	return mesh(new RoundedBoxGeometry(0.34, 0.34, 0.34, 4, 0.06), M.ice, false, false);
}
export function drink(M, kind, saucerOn = true) {
	const g = new THREE.Group(), pieces = [];
	const liquid = mesh(lathe([[0, 0.078], [0.4, 0.078], [0.446, 0.125], [0.469, 0.35], [0.495, 0.7], [0.521, 1.05], [0.545, 1.38], [0.553, 1.5], [0.545, 1.53], [0, 1.53]], 96, 110), kind === 'kohi' ? M.kohi : M.matcha);
	const glass = mesh(lathe([[0, 0], [0.42, 0], [0.452, 0.012], [0.468, 0.05], [0.492, 0.35], [0.518, 0.7], [0.544, 1.05], [0.57, 1.4], [0.598, 1.77], [0.59, 1.795], [0.58, 1.77], [0.552, 1.4], [0.526, 1.05], [0.5, 0.7], [0.474, 0.35], [0.455, 0.12], [0.41, 0.075], [0, 0.07]], 96, 150), M.glass, false, false);
	glass.renderOrder = 5;
	g.add(liquid, glass);
	const r = rng(kind === 'kohi' ? 4 : 9);
	for (let i = 0; i < 4; i++) {
		const c = mesh(new RoundedBoxGeometry(0.34, 0.34, 0.34, thin < 0.4 ? 1 : 4, 0.06), M.ice, false, false);
		c.position.set(Math.cos(i * 1.7) * 0.22, 1.53 + (i % 2) * 0.05, Math.sin(i * 1.7) * 0.22);
		c.rotation.set(r() * 2, r() * 2, r() * 2);
		c.renderOrder = 4;
		if (kind === 'matcha') { g.add(c); pieces.push(c); }
	}
	if (kind === 'kohi') {
		const nu = 120, nv = 60, pos = [], idx = [];
		for (let j = 0; j <= nv; j++)
			for (let i = 0; i < nu; i++) {
				const t = j / nv, a = (i / nu) * 6.28318;
				const ridge = 0.5 + 0.5 * Math.sin(a * 5 + t * 15);
				const rad = 0.52 * Math.pow(1 - t, 0.62) * (0.84 + 0.2 * ridge) + 0.002;
				pos.push(Math.cos(a) * rad, 1.52 + t * 0.62 + 0.03 * ridge * (1 - t), Math.sin(a) * rad);
			}
		for (let j = 0; j < nv; j++)
			for (let i = 0; i < nu; i++) {
				const a = j * nu + i, b = j * nu + ((i + 1) % nu);
				idx.push(a, a + nu, b, b, a + nu, b + nu);
			}
		const cg = new THREE.BufferGeometry();
		cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
		cg.setIndex(idx);
		cg.computeVertexNormals();
		const cr = mesh(cg, M.cream);
		g.add(cr);
		pieces.push(cr);
	}
	const saucer = mesh(lathe([[0, 0.02], [0.5, 0], [0.8, 0.06], [0.98, 0.13], [0.99, 0.15], [0.96, 0.15], [0.76, 0.09], [0.45, 0.05], [0, 0.05]], 90, 50), kind === 'kohi' ? M.stone : M.celadon);
	saucer.position.y = -0.05;
	if (saucerOn) g.add(saucer);
	return { group: g, pieces, liquid };
}

/* --------------------------------------------------------------- the guitar */
export function guitar(M) {
	const g = new THREE.Group();
	const half = [[0, -1.32], [0.45, -1.27], [0.82, -1.0], [0.93, -0.62], [0.8, -0.2], [0.6, 0.12], [0.6, 0.38], [0.7, 0.68], [0.62, 0.96], [0.36, 1.12], [0.12, 1.14]];
	const pts = [...half.map(([x, y]) => new THREE.Vector2(x, y)), ...half.slice(1).reverse().map(([x, y]) => new THREE.Vector2(-x, y))];
	const sh = new THREE.Shape(new THREE.SplineCurve([...pts, pts[0]]).getPoints(140));
	const hole = new THREE.Path();
	hole.absarc(0, 0.2, 0.245, 0, Math.PI * 2, true);
	sh.holes.push(hole);
	const body = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 4, curveSegments: 48 }), M.spruce);
	body.position.z = -0.3;
	g.add(body);
	const back = mesh(new THREE.CircleGeometry(0.3, 40), new THREE.MeshStandardMaterial({ color: '#120805', roughness: 0.9 }));
	back.position.set(0, 0.2, -0.2);
	g.add(back);
	for (const [a, b, m] of [[0.262, 0.285, M.rosewood], [0.295, 0.302, M.brass], [0.312, 0.33, M.rosewood]]) {
		const q = mesh(new THREE.RingGeometry(a, b, 64), m);
		q.position.set(0, 0.2, 0.028);
		g.add(q);
	}
	const box = (w, h, d, x, y, z, m, rad = 0.012) => {
		const b = mesh(new RoundedBoxGeometry(w, h, d, 3, rad), m);
		b.position.set(x, y, z);
		g.add(b);
		return b;
	};
	box(0.62, 0.12, 0.05, 0, -0.62, 0.045, M.rosewood, 0.02);
	box(0.42, 0.022, 0.03, 0, -0.6, 0.082, new THREE.MeshStandardMaterial({ color: '#efe3cc', roughness: 0.4 }), 0.005);
	box(0.25, 2.3, 0.07, 0, 1.58, 0.045, M.rosewood);
	box(0.23, 2.0, 0.16, 0, 1.72, -0.05, M.spruce, 0.05);
	for (let i = 0; i < 17; i++) box(0.25, 0.011, 0.012, 0, 2.7 - 2.15 * (1 - Math.pow(2, -i / 9)) , 0.084, M.steel, 0.004);
	box(0.36, 0.66, 0.1, 0, 3.05, 0.0, M.rosewood, 0.03);
	for (let i = 0; i < 6; i++) {
		const s = i < 3 ? -1 : 1, y = 2.86 + (i % 3) * 0.19;
		const post = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 12).rotateX(Math.PI / 2), M.steel);
		post.position.set(s * 0.1, y, 0.08);
		const knob = mesh(new RoundedBoxGeometry(0.1, 0.075, 0.04, 3, 0.015), M.brass);
		knob.position.set(s * 0.25, y, 0);
		g.add(post, knob);
	}
	const strings = [];
	for (let i = 0; i < 6; i++) {
		const x = (i - 2.5) * 0.034;
		const s = mesh(new THREE.CylinderGeometry(0.0045 - i * 0.0004, 0.0045 - i * 0.0004, 3.33, 6), i < 3 ? M.brass : M.steel, false, false);
		s.position.set(x, 1.06, 0.098);
		s.userData = { x, amp: 0, f: 26 + i * 5 };
		g.add(s);
		strings.push(s);
	}
	return { group: g, strings };
}

/* ----------------------------------------------------------------- the room */
export function fluted(M, w, h, pitch = 0.16) {
	const n = Math.round(w / pitch), seg = n * 6;
	const g = new THREE.PlaneGeometry(w, h, seg, 1), p = g.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const f = (((p.getX(i) + w / 2) / pitch) % 1 + 1) % 1;
		p.setZ(i, Math.sqrt(Math.max(0, 1 - Math.pow(f * 2 - 1, 2))) * pitch * 0.36);
	}
	g.computeVertexNormals();
	return mesh(g, M.flute, false, true);
}

export function ferns(M, list, seed = 2) {
	const leaf = new THREE.PlaneGeometry(1, 1, 2, 4), p = leaf.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const y = p.getY(i) + 0.5;
		p.setXYZ(i, p.getX(i) * 0.42 * Math.sin(Math.PI * Math.min(1, y * 0.92 + 0.06)), -y, -0.35 * y * y + Math.abs(p.getX(i)) * 0.12);
	}
	leaf.computeVertexNormals();
	const r = rng(seed), mats = [];
	for (const [x, y, z, len, spread, n] of list)
		for (let s = 0; s < n; s++) {
			const bx = x + (r() - 0.5) * spread[0], bz = z + (r() - 0.5) * spread[1], L = len * (0.45 + r() * 0.75), sway = (r() - 0.5) * 0.3, k = Math.round(L * 15);
			for (let i = 0; i < k; i++) {
				const t = i / k, side = i % 2 ? 1 : -1;
				dummy.position.set(bx + sway * t, y - L * t + 0.05, bz + sway * 0.6 * t);
				dummy.rotation.set(0.4 + r() * 0.5, r() * 6.28, side * (0.75 + r() * 0.4));
				dummy.scale.setScalar((0.17 + r() * 0.08) * (1 - t * 0.55));
				dummy.updateMatrix();
				mats.push(dummy.matrix.clone());
			}
		}
	const im = new THREE.InstancedMesh(leaf, M.leaf, mats.length);
	mats.forEach((m, i) => im.setMatrixAt(i, m));
	im.castShadow = false;
	im.receiveShadow = true;
	im.frustumCulled = false;
	return im;
}

export function lantern(M, warm = 5) {
	const g = new THREE.Group();
	const shade = mesh(lathe([[0.14, 0.62], [0.27, 0.52], [0.36, 0.25], [0.38, 0], [0.33, -0.3], [0.2, -0.5], [0.13, -0.54]], 72, 50), M.wicker, false, false);
	const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.2).multiplyScalar(warm) }));
	const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 4), new THREE.MeshStandardMaterial({ color: '#0b0808' }));
	cord.position.y = 2.6;
	g.add(shade, bulb, cord);
	g.userData.bulb = bulb;
	return g;
}

/* ------------------------------------------------------------ loose pieces */
function lemonHalf(M) {
	const l = new THREE.Group();
	const lem = new THREE.SphereGeometry(0.34, Math.ceil(56 * thin), Math.ceil(28 * thin), 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2);
	const face = new THREE.CircleGeometry(0.336, 64).rotateY(-Math.PI / 2);
	l.add(mesh(lem, M.lemon), mesh(face, M.lemon));
	return l;
}

/** A small red chilli: tapered tube on a bent spine, green cap and stem. */
function chili(M) {
	const g = new THREE.Group(), n = 64, m = 32, pos = [], idx = [];
	const spine = new THREE.CatmullRomCurve3([new V3(-0.52, 0.1, 0), new V3(-0.2, -0.03, 0.02), new V3(0.16, -0.04, 0), new V3(0.5, 0.12, -0.03)]);
	for (let i = 0; i <= n; i++) {
		const t = i / n, c = spine.getPoint(t), d = spine.getTangent(t), up = new V3(0, 0, 1), s = new V3().crossVectors(up, d).normalize();
		const r = 0.092 * Math.pow(Math.min(1, t * 9), 0.5) * Math.pow(1 - t, 0.62) + 0.001;
		for (let j = 0; j < m; j++) {
			const a = (j / m) * 6.28318, w = r * (1 + 0.06 * Math.sin(a * 3 + t * 5) + 0.05 * fbm(t * 9, a, 1));
			pos.push(c.x + s.x * Math.cos(a) * w, c.y + s.y * Math.cos(a) * w, c.z + Math.sin(a) * w);
		}
	}
	for (let i = 0; i < n; i++)
		for (let j = 0; j < m; j++) {
			const a = i * m + j, b = i * m + ((j + 1) % m);
			idx.push(a, b, a + m, b, b + m, a + m);
		}
	const q = new THREE.BufferGeometry();
	q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	q.setIndex(idx);
	q.computeVertexNormals();
	g.add(mesh(q, M.chili));
	const stem = new THREE.CatmullRomCurve3([new V3(-0.5, 0.093, 0), new V3(-0.62, 0.15, 0.01), new V3(-0.72, 0.26, 0.03)]);
	g.add(mesh(new THREE.TubeGeometry(stem, 12, 0.02, 8), M.stem));
	const cap = mesh(lathe([[0.02, 0.01], [0.07, -0.022], [0.085, -0.02], [0.06, 0.03], [0.022, 0.05]], 28, 16), M.stem);
	cap.position.set(-0.505, 0.095, 0);
	cap.rotation.z = 1.12;
	g.add(cap);
	return g;
}

/** Walnut tray with a soft rolled edge: round when w equals d, a long rounded board otherwise. */
export function board(M, w, d, r = Math.min(w, d) / 2) {
	const b = 0.035, x = w / 2 - b, z = d / 2 - b, q = r - b, s = new THREE.Shape();
	s.moveTo(-x + q, -z).lineTo(x - q, -z).absarc(x - q, -z + q, q, -Math.PI / 2, 0).lineTo(x, z - q).absarc(x - q, z - q, q, 0, Math.PI / 2);
	s.lineTo(-x + q, z).absarc(-x + q, z - q, q, Math.PI / 2, Math.PI).lineTo(-x, -z + q).absarc(-x + q, -z + q, q, Math.PI, Math.PI * 1.5);
	const g = new THREE.ExtrudeGeometry(s, { depth: 0.11 - b * 2, bevelSize: b, bevelThickness: b, bevelSegments: 5, curveSegments: 40 });
	g.translate(0, 0, b - 0.055).rotateX(-Math.PI / 2);
	return mesh(g, M.board);
}

/** Naruto fish cake: a scalloped slice with a pink whirl. */
export function naruto(M) {
	const g = lathe([[0, -0.065], [0.3, -0.065], [0.375, -0.06], [0.4, -0.04], [0.4, 0.04], [0.375, 0.06], [0.3, 0.065], [0, 0.065]], 112, 20), p = g.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), k = 1 + 0.055 * Math.cos(Math.atan2(z, x) * 14) * smooth(range(r, 0.24, 0.4));
		p.setXYZ(i, x * k, p.getY(i) + 0.05 * x * x, z * k);
	}
	g.computeVertexNormals();
	return mesh(g, M.naruto);
}

/** One free-floating piece, centred on its own middle. */
export function loose(M, kind, lite = false) {
	const g = new THREE.Group();
	const put = (o, y = 0, s = 1) => (o.position.y = y, o.scale.setScalar(s), g.add(o));
	if (kind === 'egg') put(eggHalf(M), 0.13);
	else if (kind === 'gyoza') put(gyoza(M, false, lite), -0.21);
	else if (kind === 'negi') put(mesh(negiGeo(48, 22), M.negi));
	else if (kind === 'chashu') put(chashu(M, 7.4));
	else if (kind === 'shiitake') put(shiitake(M), -0.07);
	else if (kind === 'maki') put(makiPiece(M, lite));
	else if (kind === 'lemon') put(lemonHalf(M));
	else if (kind === 'naruto') put(naruto(M));
	else if (kind === 'chili') put(chili(M));
	else if (kind === 'nori') put(noriSheet(M));
	else if (kind === 'karaage') put(mesh(nuggetGeometry(1), M.karaage));
	return g;
}
export function miniBowl(M) {
	return ramen(M, { mobile: true, spoonOn: false, lite: true }).group;
}

/* ---------------------------------------------- the room's own bowl: wide, flared, mended with gold */
const KIN = [
	[0, 0.06], [0.34, 0.06], [0.39, 0.0], [0.43, 0.02], [0.45, 0.13], [0.6, 0.2], [0.95, 0.47], [1.24, 0.79], [1.35, 0.95], [1.362, 0.972],
	[1.335, 0.968], [1.21, 0.8], [0.92, 0.52], [0.58, 0.28], [0.3, 0.2], [0, 0.19],
];
/** Noodles combed straight and folded over once, the way they are laid in a wide bowl. */
function combed(strands, layers, rings = 46, sides = 6) {
	const tubes = new Tubes(strands * layers, rings, 0.0255, sides), path = new Float32Array(rings * 3), r = rng(23);
	for (let l = 0, s = 0; l < layers; l++)
		for (let k = 0; k < strands; k++, s++) {
			const u = (k / (strands - 1)) * 2 - 1, ph = r() * 6.28, jit = (r() - 0.5) * 0.03, half = 0.96 * Math.sqrt(1 - u * u * 0.5);
			for (let j = 0; j < rings; j++) {
				const t = (j / (rings - 1)) * 2 - 1, x = t * half, bow = 0.2 * Math.cos(t * 1.7 + 0.3) - 0.08;
				path[j * 3] = x;
				path[j * 3 + 1] = 0.6 + l * 0.043 + 0.15 * (1 - t * t) * (1 - u * u * 0.55) + 0.03 * Math.sin(t * 5 + u * 3 + l) + 0.006 * Math.sin(t * 24 + ph) - 0.12 * Math.abs(t) ** 7;
				path[j * 3 + 2] = u * 0.5 * (1 - 0.16 * t * t) + bow + jit + 0.012 * Math.sin(t * 8 + ph) + (l % 2 ? 0.016 : 0);
			}
			tubes.set(s, path);
		}
	return tubes.geometry;
}
/** Chilli cut into threads, piled loosely. */
function threads(n) {
	const rings = 26, tubes = new Tubes(n, rings, 0.0062, 4), path = new Float32Array(rings * 3), r = rng(41);
	for (let s = 0; s < n; s++) {
		const a = r() * 6.28, cx = (r() - 0.5) * 0.14, cz = (r() - 0.5) * 0.14, len = 0.2 + r() * 0.16, k = 2 + r() * 3, up = r() * 0.14, ph = r() * 6.28;
		for (let j = 0; j < rings; j++) {
			const t = (j / (rings - 1)) * 2 - 1, b = a + Math.sin(t * k + ph) * 0.7;
			path[j * 3] = cx + Math.cos(b) * t * len;
			path[j * 3 + 1] = up + 0.13 * (1 - t * t) + 0.03 * Math.sin(t * 7 + ph);
			path[j * 3 + 2] = cz + Math.sin(b) * t * len;
		}
		tubes.set(s, path);
	}
	return tubes.geometry;
}
export function kintsugi(M, { lite = false, far = 0, broth = M.broth } = {}) {
	const g = new THREE.Group(), add = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => (o.position.set(x, y, z), o.rotation.set(rx, ry, rz), o.scale.multiplyScalar(s), g.add(o), o);
	add(mesh(lathe(KIN, lite ? 84 : 132, lite ? 56 : 84), M.kin));
	const soup = mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), broth, false);
	soup.scale.set(1.085, 1, 1.085);
	soup.renderOrder = 2;
	add(soup, 0, 0.665);
	add(mesh(far > 2 ? combed(16, 1, 18, 3) : far ? combed(24, 2, 30, 4) : combed(lite ? 24 : 32, lite ? 2 : 3), M.noodle), 0.02, 0.02, 0.1, 0, 0.5, 0);
	// Clockwise from the back: seaweed, pork, bamboo shoots, egg, fishcake, mushroom.
	add(noriFan(M, [-0.36, 0, 0.36], { r: 0.9, y: 1.13, w: 0.6, h: 0.9 }));
	add(shingle(M, [-0.5, 0.02, 0.54], { r: 0.76, y: 0.88, s: 0.72, seed: 5 }));
	for (let i = 0; i < 5; i++) add(mesh(new RoundedBoxGeometry(0.54, 0.055, 0.12, far > 2 ? 1 : 3, 0.022), M.menma), 0.24 + (i % 3) * 0.02, 0.83 + (i % 2) * 0.066, 0.72 + (i - 2) * 0.066, 0.1, -0.3 + (i % 2) * 0.12, 0);
	add(eggHalf(M), -0.32, 0.92, 0.74, 0.3, 0.45, 0.1, 0.7);
	add(eggHalf(M), -0.86, 0.93, 0.28, 0.14, 0.3, 0.26, 0.7);
	add(naruto(M), -0.82, 0.96, -0.3, 0.75, 1.0, 0.1, 0.64);
	add(naruto(M), -0.58, 0.95, -0.58, 0.85, 0.55, 0.1, 0.64);
	add(shiitake(M), 0.1, 0.9, -0.46, -0.1, 0.4, -0.12, 0.92);
	const r = rng(15), n = far > 2 ? 12 : lite ? 30 : 58;
	add(instances(far ? negiGeo(7, 3) : negiGeo(11, 7), M.negi, n, (d, i) => {
		const heap = i < n * 0.8, a = r() * 6.28, q = Math.sqrt(r()) * (heap ? 0.23 : 0.75);
		d.position.set(-0.06 + Math.cos(a) * q, heap ? 0.93 + 0.13 * (1 - q / 0.23) * r() : 0.8 + 0.05 * r(), 0.02 + Math.sin(a) * q);
		d.rotation.set((r() - 0.5) * 1.8, r() * 3, (r() - 0.5) * 1.8);
		d.scale.setScalar(0.6 + r() * 0.45);
	}));
	const red = new THREE.MeshStandardMaterial({ color: '#b3170c', roughness: 0.5, emissive: '#3a0502' });
	add(mesh(threads(far > 2 ? 8 : lite ? 20 : 34), red, false), -0.06, 1.02, 0.02);
	return g;
}

/* ------------------------------------------------------- round plates for the turning table */
const FLAT = [[0, 0.11], [1.0, 0.11], [1.09, 0.135], [1.17, 0.2], [1.215, 0.262]];
const DISC = [[0, 0.05], [0.7, 0.045], [0.74, 0.0], [0.8, 0.02], [0.84, 0.052], [1.05, 0.062], [1.14, 0.1], [1.212, 0.19], [1.238, 0.262], [1.23, 0.274], ...FLAT.slice().reverse()];
export const disc = (M, mat) => mesh(lathe(DISC, 96, 60), mat);
/** Dumplings set in a ring round their sauce, pleats outwards. */
export function gyozaRound(M, lite = false) {
	const g = new THREE.Group();
	g.add(disc(M, M.stone));
	for (let i = 0; i < 5; i++) {
		const z = gyoza(M, false, lite), a = (i / 5) * 6.2832 + 0.3;
		z.position.set(Math.cos(a) * 0.65, 0.11, Math.sin(a) * 0.65);
		z.rotation.y = -a + Math.PI / 2 + 0.3;
		z.scale.setScalar(0.78);
		g.add(seat(z, FLAT));
	}
	const s = sauceBowl(M, 0.27);
	g.add(seat(s, FLAT));
	return g;
}
export function makiRound(M, lite = false) {
	const g = new THREE.Group();
	g.add(disc(M, M.celadon));
	for (let i = 0; i < 6; i++) {
		const m = makiPiece(M, lite, ['ebi', 'yasai'][i % 2]), a = i * 1.2566;
		m.position.set(i ? Math.cos(a) * 0.68 : 0, 0.32, i ? Math.sin(a) * 0.68 : 0);
		m.rotation.y = i * 1.7;
		m.scale.setScalar(0.84);
		g.add(seat(m, FLAT, 0));
	}
	return g;
}
/** A bit of everything, for sharing. Each kind keeps its own part of the plate. */
export function platter(M, lite = false) {
	const g = new THREE.Group(), put = (o, x, z, ry = 0, s = 1) => (o.position.set(x, 0.3, z), (o.rotation.y = ry), o.scale.setScalar(s), g.add(seat(o, FLAT)), o);
	g.add(disc(M, M.kin));
	put(gyoza(M, false, lite ? lite + 0.3 : false), -0.6, 0.12, 0.62, 0.72);
	put(gyoza(M, false, lite ? lite + 0.3 : false), -0.28, 0.62, 0.62, 0.72);
	put(makiPiece(M, lite, 'yasai'), 0.74, -0.2, 1, 0.8);
	put(makiPiece(M, lite, 'ebi'), 0.62, 0.42, 2, 0.8);
	put(eggHalf(M), 0.1, 0.06, 1.35, 0.6);
	const lay = heap(FLAT);
	[[-0.46, -0.58, 0.78], [0.2, -0.7, 0.76], [-0.13, -0.66, 0.72]].forEach(([x, z, k], i) => {
		const c = mesh(nuggetGeometry(i, FINE[+lite]), M.karaage);
		c.position.set(x, 3, z);
		c.rotation.set(i * 0.5, i * 2, i * 0.4);
		c.scale.setScalar(k);
		g.add(lay(c, i < 2 ? 9 : 0.13));
	});
	return g;
}
/** The table itself: a thick lacquered wheel on a low foot. `top` is the painted face, which changes colour. */
export function turntable(M, R) {
	const g = new THREE.Group(), top = new THREE.MeshStandardMaterial({ color: '#f3b700', roughness: 0.56, envMapIntensity: 0.6 });
	const face = mesh(new THREE.CircleGeometry(R - 0.17, 128).rotateX(-Math.PI / 2), top, false);
	const rim = mesh(lathe([[0, -0.44], [R - 0.7, -0.44], [R - 0.2, -0.4], [R - 0.02, -0.27], [R + 0.03, -0.12], [R, 0.02], [R - 0.07, 0.07], [R - 0.14, 0.06], [R - 0.17, 0.0], [R - 0.19, -0.05]], 128, 34), M.lacquer);
	const gold = new THREE.MeshStandardMaterial({ color: '#fff1cf', metalness: 0, roughness: 0.5 }), ring = (r, w) => {
		const o = mesh(new THREE.RingGeometry(r, r + w, 160).rotateX(-Math.PI / 2), gold, false);
		o.position.y = 0.004;
		return o;
	};
	const foot = mesh(new THREE.CylinderGeometry(R * 0.42, R * 0.5, 0.36, 96), M.lacquer);
	foot.position.y = -0.6;
	// A slice of narutomaki in the middle, as on the menu button.
	const hub = mesh(lathe([[1.0, 0], [0.98, 0.05], [0.94, 0.1], [0.86, 0.12], [0, 0.12]], 64, 12), M.lacquer), eye = naruto(M);
	eye.scale.setScalar(1.9);
	eye.position.y = 0.23;
	// Fine ivory inlay round the edge and between the dishes: without it a plain wheel does not look as if it turns.
	const inlay = (n, r, w, h, skip = 0) => {
		const o = instances(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), gold, n, (d, i) => {
			const a = ((i + 0.5) / n) * Math.PI * 2;
			d.position.set(Math.sin(a) * r, 0.005, Math.cos(a) * r);
			d.rotation.y = a;
			if (skip && i % skip === 0) d.scale.z = 1.9;
		});
		o.castShadow = false;
		return o;
	};
	g.add(rim, face, ring(R - 0.36, 0.025), ring(1.12, 0.025), inlay(96, R - 0.48, 0.016, 0.1, 6), inlay(8, 2.62, 0.02, 1.7), foot, hub, eye);
	return { group: g, top };
}

/* ------------------------------------------------- dishes for the menu book: black plates, seen from above */
export function menuPlate(M, dish) {
	const g = new THREE.Group(), r = rng(31);
	const flecks = (n, spot) => g.add(instances(negiGeo(12, 8), M.negi, n, (d, i) => {
		const [x, y, z] = spot(i);
		d.position.set(x, y, z);
		d.rotation.set(r() * 3, r() * 3, r() * 3);
		d.scale.setScalar(0.3 + r() * 0.22);
	}));
	if (dish === 'gyoza') {
		g.add(mesh(loftRect(PLATE, 1.02, 1.95, 0.24), M.black));
		for (let i = 0; i < 4; i++) {
			const z = gyoza(M);
			z.position.set(0.02 * (i % 2 ? 1 : -1), 0.075, -1.2 + i * 0.8);
			z.rotation.y = (i % 2 ? 0.05 : -0.05) + 0.03;
			z.scale.setScalar(1.12);
			// Every other one is turned over to show where the pan caught it.
			if (i % 2) z.rotation.set(-1.95, 0.04, 0, 'YXZ'), (z.position.y = 0.42), (z.position.z += 0.2);
			g.add(z);
		}
		flecks(46, () => [(r() - 0.5) * 1.5, 0.12 + r() * 0.02, (r() - 0.5) * 3.3]);
	} else if (dish === 'karaage') {
		const b = karaageBowl({ ...M, stone: M.black });
		g.add(b.group);
	} else {
		const row = dish === 'yugen', w = row ? 2.1 : 2.0;
		g.add(mesh(loftRect(PLATE, w, row ? 0.74 : 1.12, row ? 0.16 : 1.0), M.black));
		const n = row ? 4 : 8;
		for (let i = 0; i < n; i++) {
			const m = makiPiece(M, false, row ? 'ebi' : dish), c = i % 4;
			m.position.set(row ? -1.28 + i * 0.85 : -1.1 + c * 0.76 + (i > 3 ? 0.1 : -0.1), 0.275, row ? 0 : i > 3 ? 0.42 : -0.42);
			m.rotation.y = i * 1.7;
			m.scale.setScalar(row ? 1.08 : 1);
			g.add(m);
		}
		if (dish !== 'yasai') g.add(instances(new THREE.SphereGeometry(0.019, 8, 6), dish === 'tori' ? M.sesame : M.tobiko, n * 34, (d, i) => {
			const m = g.children[1 + (i % n)].position, a = r() * 6.28, q = Math.sqrt(r()) * 0.2;
			d.position.set(m.x + Math.cos(a) * q, 0.53 + (0.2 - q) * 0.3 * r() + (row ? 0.02 : 0), m.z + Math.sin(a) * q);
			d.scale.setScalar(0.8 + r() * 0.4);
		}));
		if (dish === 'yasai') flecks(44, (i) => [-1.1 + (i % 4) * 0.76 + (r() - 0.5) * 0.34 + (i % 8 > 3 ? 0.1 : -0.1), 0.51, (i % 8 > 3 ? 0.42 : -0.42) + (r() - 0.5) * 0.34]);
	}
	return g;
}
