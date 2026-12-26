/**
 * Takes "photographs" of the 3D dishes. Each still averages many exposures with
 * the camera moved across a lens aperture and the lamp moved across a softbox,
 * which gives true depth of field, soft shadows and round bokeh.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { createMaterials, steam } from '../src/gl/materials.js';
import { occlude, surface } from '../src/gl/surface.js';
import { studio } from '../src/gl/engine.js';
import { BROTHS, KOHI, MATCHA } from '../src/gl/views.js';
import * as X from '../src/gl/models.js';
import { room } from './room.js';

const V3 = THREE.Vector3;
const R = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFShadowMap;
R.toneMapping = THREE.NoToneMapping;
const M = createMaterials(R, {}), env = studio(R);
const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (frag, uniforms, extra) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra }));
const add = pass('varying vec2 v; uniform sampler2D t; uniform float k; void main(){ gl_FragColor=vec4(min(texture2D(t,v).rgb,vec3(60.))*k,1.); }', { t: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
const show = pass(`varying vec2 v; uniform sampler2D t; uniform float ex,vig,sat;
	vec3 aces(vec3 c){ const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
		c=I*c; vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.4329510)+.238081; return clamp(O*(a/b),0.,1.); }
	void main(){ vec3 c=texture2D(t,v).rgb;
		vec3 g=vec3(0.); float w=0.; for(int i=0;i<40;i++){ float a=float(i)*2.4, r=sqrt(float(i)/40.)*.05; vec3 s=texture2D(t,v+vec2(cos(a),sin(a))*r).rgb; g+=max(s-1.,0.); w+=1.; } c+=g/w*.10;
		c*=1.-vig*smoothstep(.3,.95,length(v-.5)*1.3); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,sat),0.);
		c=aces(c*ex/.6); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); gl_FragColor=vec4(c,1.); }`,
	{ t: { value: null }, ex: { value: 1 }, vig: { value: 0.35 }, sat: { value: 1 } });

/** Resolves when the GPU has finished, so exposures never pile up and trip the driver watchdog. */
async function wait() {
	const g = R.getContext(), f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0);
	g.flush();
	for (let i = 0; i < 2000 && !g.isContextLost(); i++) {
		await new Promise((r) => setTimeout(r, 0));
		if (g.clientWaitSync(f, 0, 0) !== g.TIMEOUT_EXPIRED) break;
	}
	g.deleteSync(f);
}
async function save(name, q = 0.86) {
	if (R.getContext().isContextLost()) throw new Error('GPU context lost, reload and bake again');
	const c = document.createElement('canvas');
	c.width = R.domElement.width;
	c.height = R.domElement.height;
	c.getContext('2d').drawImage(R.domElement, 0, 0);
	document.getElementById('o').append(c);
	const b = await new Promise((f) => c.toBlob(f, 'image/webp', q));
	await fetch('/__still?name=' + name, { method: 'POST', body: b });
	return Math.round(b.size / 1024);
}
/** Average n exposures over the aperture `ap`, focused at `focus`. */
async function expose({ scene, camera, w, h, n = 96, ap = 0.1, focus, key, soft = 1, ex = 1, vig = 0.35, sat = 1, fixed }) {
	R.setPixelRatio(1);
	R.setSize(w, h, false);
	const one = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), sum = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false });
	R.setRenderTarget(sum);
	R.clear();
	const p0 = camera.position.clone(), k0 = key?.position.clone(), q0 = camera.quaternion.clone();
	const rt = new V3(1, 0, 0).applyQuaternion(q0), up = new V3(0, 1, 0).applyQuaternion(q0), fw = new V3(0, 0, -1).applyQuaternion(q0);
	const fd = focus.clone().sub(p0).dot(fw), hh = Math.tan((camera.fov * Math.PI) / 360) * fd;
	camera.aspect = w / h;
	for (let i = 0; i < n; i++) {
		const a = i * 2.399963, r = Math.sqrt((i + 0.5) / n), dx = Math.cos(a) * r * ap, dy = Math.sin(a) * r * ap;
		camera.position.copy(p0).addScaledVector(rt, dx).addScaledVector(up, dy);
		// Shift the frustum so the focal plane stays put: a real lens, not a spin.
		const jx = ((i * 0.7548776662) % 1) - 0.5, jy = ((i * 0.5698402909) % 1) - 0.5;
		camera.clearViewOffset();
		camera.setViewOffset(w, h, (dx / (2 * hh)) * h * -1 + jx, (dy / (2 * hh)) * h + jy, w, h);
		camera.updateProjectionMatrix();
		if (key) {
			const b = i * 3.88322, s = Math.sqrt(((i * 0.618034) % 1)) * soft;
			key.position.set(k0.x + Math.cos(b) * s, k0.y + Math.sin(b * 1.7) * s * 0.4, k0.z + Math.sin(b) * s);
		}
		R.setRenderTarget(one);
		R.render(scene, camera);
		add.material.uniforms.t.value = one.texture;
		add.material.uniforms.k.value = 1 / n;
		R.autoClear = false;
		R.setRenderTarget(sum);
		add.render(R);
		R.autoClear = true;
		await wait();
	}
	camera.position.copy(p0);
	camera.clearViewOffset();
	key?.position.copy(k0);
	Object.assign(show.material.uniforms.ex, { value: ex });
	show.material.uniforms.vig.value = vig;
	show.material.uniforms.sat.value = sat;
	show.material.uniforms.t.value = sum.texture;
	R.setRenderTarget(null);
	show.render(R);
	one.dispose();
	return sum;
}

/** Lay the picture just taken over how much of each pixel the dish covers, trimmed to the dish. */
async function cut(name, s, n) {
	const c = document.createElement('canvas'), k = document.createElement('canvas');
	c.width = k.width = s.w;
	c.height = k.height = s.h;
	const g = c.getContext('2d'), q = k.getContext('2d', { willReadFrequently: true });
	g.drawImage(R.domElement, 0, 0);
	const bg = s.scene.background, env = s.scene.environment;
	s.scene.background = new THREE.Color(0);
	s.scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide });
	const flat = await expose({ ...s, n: 24, ex: 1, vig: 0, key: null });
	q.drawImage(R.domElement, 0, 0);
	flat.dispose();
	const a = g.getImageData(0, 0, s.w, s.h), m = q.getImageData(0, 0, s.w, s.h), top = Math.max(...m.data.filter((_, i) => i % 4 === 0 && i % 64 === 0));
	let x0 = s.w, x1 = 0, y0 = s.h, y1 = 0;
	for (let i = 0; i < a.data.length; i += 4) {
		const v = Math.min(1, m.data[i] / top), lin = v ** 2.0;
		a.data[i + 3] = lin * 255;
		if (lin > 0.02) { const x = (i / 4) % s.w, y = Math.floor(i / 4 / s.w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
	}
	g.putImageData(a, 0, 0);
	const o = document.createElement('canvas');
	o.width = x1 - x0 + 1;
	o.height = y1 - y0 + 1;
	o.getContext('2d').drawImage(c, -x0, -y0);
	document.getElementById('o').append(o);
	const b = await new Promise((f) => o.toBlob(f, 'image/webp', 0.88));
	await fetch('/__still?name=' + name, { method: 'POST', body: b });
	s.scene.background = bg;
	s.scene.environment = env;
	s.scene.overrideMaterial = null;
	return `${Math.round(b.size / 1024)}(${o.width}x${o.height}${x0 < 1 || y0 < 1 || x1 > s.w - 2 || y1 > s.h - 2 ? ' CLIPPED' : ''})`;
}

let shot = 0;
/** Table for one: dark wood, window-soft back light, blurred lamps behind. */
function set(place, { cam, look, fov = 24, page } = {}) {
	const scene = new THREE.Scene();
	scene.background = new THREE.Color(page ? '#4a0a06' : '#0d0504');
	scene.environment = env;
	scene.environmentIntensity = 0.34;
	scene.environmentRotation.y = 2.4;
	const key = new THREE.DirectionalLight('#ffcf9a', 3.7);
	key.position.set(-3.6, 5.2, -2.6);
	key.castShadow = true;
	const c = key.shadow.camera;
	c.left = c.bottom = -3.4; c.right = c.top = 3.4; c.near = 0.5; c.far = 20;
	key.shadow.mapSize.set(2048, 2048);
	key.shadow.bias = -0.0004;
	key.shadow.normalBias = 0.015;
	const fill = new THREE.DirectionalLight('#ffe9d2', 1.05);
	fill.position.set(3, 4, 6);
	const red = new THREE.DirectionalLight('#ff4a2a', 0.12);
	red.position.set(5, 2, -4);
	scene.add(key, fill, red, new THREE.HemisphereLight('#ffe2c0', '#4a1c10', 0.28));
	const table = new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 7.4), M.tableWarm);
	table.position.set(0, -0.1, 0.4);
	table.receiveShadow = true;
	if (!page) scene.add(table);
	const r = X.rng(7), geo = new THREE.SphereGeometry(1, 12, 8);
	for (let i = 0; i < (page ? 0 : 46); i++) {
		const isRed = r() < 0.4, k = isRed ? 7 : 9 + r() * 10;
		const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(isRed ? '#ff1a10' : '#ff9a44').multiplyScalar(k) }));
		m.position.set((r() - 0.5) * 11, 0.5 + r() * 4.2, -5 - r() * 5);
		m.scale.setScalar(0.035 + r() * 0.05);
		scene.add(m);
	}
	const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshBasicMaterial({ color: '#2a0b06' }));
	wall.position.set(0, 4, -12);
	if (!page) scene.add(wall);
	const before = scene.children.length;
	place(scene);
	// Contact shade as on the site, but keep every live shadow: a still can afford them.
	for (const g of scene.children.slice(before))
		if (g.isGroup) {
			const cast = [];
			g.traverse((m) => m.isMesh && m.castShadow && cast.push(m));
			occlude(R, g, 'still-' + shot++, {});
			cast.forEach((m) => (m.castShadow = true));
		}
	const camera = new THREE.PerspectiveCamera(fov, 0.8, 0.1, 60);
	camera.position.set(...cam);
	camera.lookAt(...look);
	camera.updateMatrixWorld();
	if (page) key.position.set(-3.2, 6.4, -1.6), (key.intensity = 3.1), (fill.intensity = 1.25), (scene.environmentIntensity = 0.42);
	return { scene, camera, key, page };
}
/** Dishes cut out for the printed menu: black plates, no table. */
const onPage = (dish, cam, look, w, h, fov = 24, kind) => () => {
	if (kind) broth(kind);
	if (dish === 'kohi') tint(M.kohi, KOHI.Caramel, ['uA', 'uB', 'uC']);
	if (dish === 'matcha') tint(M.matcha, MATCHA.Strawberry, ['uA', 'uB']);
	const N = { ...M, celadon: M.black };
	return { ...set((s) => {
		const g = dish === 'ramen' ? X.ramen(M).group : dish === 'kohi' || dish === 'matcha' ? X.drink(N, dish).group : X.menuPlate(N, dish);
		if (dish === 'ramen') g.rotation.y = kind === 'red' ? -1.1 : kind === 'dark' ? -0.35 : 0.3;
		s.add(g);
	}, { cam, look, fov, page: true }), focus: new V3(0, 0.4, 0.2), w, h, ap: 0.02, vig: 0, ex: 0.92 };
};
const tint = (mat, list, names) => list.forEach((h, i) => (typeof h === 'string' ? mat.userData.u[names[i]].value.set(h) : (mat.userData.u.uSpice.value = h)));
const broth = (k) => tint(M.broth, BROTHS[k], ['uDeep', 'uShal', 'uOil', 'uFlake']);
const sticksOn = (s, x, z, a) => {
	for (const d of [0, 0.13]) {
		const c = X.chopstick(M, 3.6, 0.045);
		c.rotation.set(Math.PI / 2, 0, a + d * 0.3);
		c.position.set(x + d, 0.045, z);
		s.add(c);
	}
};
const smoke = (s, x, y, z, k = 0.16) => {
	const m = steam(3.4, 2.4, k * 0.45, '#ffd9b0');
	m.position.set(x, y, z);
	m.material.uniforms.uT.value = 4.2;
	s.add(m);
};
const bowlShot = (rot, kind, cam, look, focus, extra = {}) => () => {
	broth(kind);
	const S = set((s) => {
		const b = X.ramen(M);
		b.group.rotation.y = rot;
		s.add(b.group);
		sticksOn(s, 1.75, 0.6, 0.35);
		const far = X.sauceBowl(M, 0.5);
		far.position.set(-1.9, 0, -2.1);
		s.add(far);
		const cup = X.drink(M, 'kohi', false).group;
		cup.position.set(1.8, 0, -2.6);
		s.add(cup);
		smoke(s, 0.1, 1.7, -0.3);
	}, { cam, look, fov: extra.fov });
	return { ...S, focus: new V3(...focus), w: 900, h: 1125, ap: 0.075, ...extra };
};
const SHOTS = {
	'c-gyoza': onPage('gyoza', [0, 9.4, 4.2], [0, 0.1, 0], 560, 900),
	'c-karaage': onPage('karaage', [0, 6.6, 7.4], [0, 0.55, 0], 800, 640),
	'c-yugen': onPage('yugen', [0, 5.6, 8.6], [0, 0.2, 0], 960, 400, 22),
	'c-yasai': onPage('yasai', [-2.6, 6.4, 7.4], [0, 0.2, 0], 860, 600),
	'c-tori': onPage('tori', [2.4, 6.2, 7.6], [0, 0.2, 0], 860, 600),
	'c-ebi': onPage('ebi', [0.8, 6.8, 7.2], [0, 0.2, 0], 900, 620),
	'c-clear': onPage('ramen', [0, 7.6, 6.2], [0, 0.5, 0], 760, 700, 24, 'clear'),
	'c-red': onPage('ramen', [0, 7.6, 6.2], [0, 0.5, 0], 760, 700, 24, 'red'),
	'c-dark': onPage('ramen', [0, 7.6, 6.2], [0, 0.5, 0], 760, 700, 24, 'dark'),
	'c-kohi': onPage('kohi', [0.3, 3.2, 8.4], [0, 0.98, 0], 620, 800),
	'c-matcha': onPage('matcha', [-0.3, 3.2, 8.4], [0, 0.9, 0], 620, 800),
	ramen: bowlShot(0.2, 'clear', [0.6, 3.3, 6.9], [0.05, 0.72, 0], [-0.1, 0.8, 0.5], { ex: 0.78 }),
	red: bowlShot(-1.1, 'red', [-1.6, 4.5, 5.4], [0.02, 0.62, 0], [0, 0.8, 0.3]),
	macro: bowlShot(0.35, 'clear', [-1.5, 2.1, 2.7], [-0.18, 0.72, 0.12], [-0.4, 0.8, 0.45], { ex: 0.78, ap: 0.04, fov: 34, w: 1000, h: 1000 }),
	gyoza: () => ({ ...set((s) => {
		const p = X.gyozaPlate(M);
		p.group.rotation.y = -0.62;
		s.add(p.group);
		sticksOn(s, 1.5, 1.4, 1.1);
		const b = X.miniBowl(M);
		b.position.set(-1.1, 0, -2.9);
		s.add(b);
		smoke(s, -0.3, 1.2, -0.6, 0.12);
	}, { cam: [-0.4, 3.3, 6.8], look: [0.02, 0.4, 0] }), focus: new V3(0, 0.35, 0.3), w: 900, h: 1125, ap: 0.075 }),
	yasai: () => ({ ...set((s) => {
		const p = X.gyozaPlate(M);
		p.group.rotation.y = 0.5;
		s.add(p.group);
	}, { cam: [1.6, 1.7, 3.6], look: [-0.3, 0.3, 0], fov: 26 }), focus: new V3(-0.2, 0.35, 0.5), w: 1000, h: 1000, ap: 0.06 }),
	karaage: () => ({ ...set((s) => {
		const p = X.karaageBowl(M);
		p.group.rotation.y = 0.35;
		s.add(p.group);
		const b = X.sauceBowl(M, 0.46);
		b.position.set(1.65, 0, 1.0);
		s.add(b);
		smoke(s, 0, 2, -0.5, 0.12);
	}, { cam: [0.2, 2.7, 7.6], look: [0.05, 0.78, 0] }), focus: new V3(0, 0.95, 0.6), w: 900, h: 1125, ap: 0.1 }),
	maki: () => ({ ...set((s) => {
		const p = X.makiPlate(M);
		p.group.rotation.y = 1.0;
		s.add(p.group);
		const b = X.sauceBowl(M, 0.46);
		b.position.set(-1.35, 0, 0.6);
		s.add(b);
	}, { cam: [0.5, 2.9, 6.3], look: [0.05, 0.45, 0] }), focus: new V3(-0.1, 0.45, 0.35), w: 900, h: 1125, ap: 0.075 }),
	kohi: () => {
		tint(M.kohi, KOHI.Caramel, ['uA', 'uB', 'uC']);
		return { ...set((s) => {
			const p = X.drink(M, 'kohi');
			s.add(p.group);
			const r = X.rng(5);
			for (let i = 0; i < 16; i++) {
				const b = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 14).scale(1, 0.62, 0.74), M.bean);
				const a = r() * 6.28, q = 1.15 + r() * 0.8;
				b.position.set(Math.cos(a) * q, 0.05, Math.sin(a) * q);
				b.rotation.set(r(), r() * 6, r());
				b.castShadow = true;
				s.add(b);
			}
		}, { cam: [0.3, 2.4, 7.4], look: [0, 1.0, 0] }), focus: new V3(0, 1.2, 0.5), w: 900, h: 1125, ap: 0.13 };
	},
	matcha: () => {
		tint(M.matcha, MATCHA.Strawberry, ['uA', 'uB']);
		return { ...set((s) => {
			s.add(X.drink(M, 'matcha').group);
			const k = X.drink(M, 'kohi', false).group;
			k.position.set(-1.5, 0, -2.2);
			s.add(k);
		}, { cam: [-0.4, 2.5, 7.0], look: [0, 0.9, 0] }), focus: new V3(0, 1.0, 0.5), w: 900, h: 1125, ap: 0.13 };
	},
};
M.tableWarm = surface('tableWarm', `vec3 q=p.xzy; float plank=floor(q.y*1.05+.3), e=abs(fract(q.y*1.05+.3)-.5);
	float g=fbm(vec3(q.x*.9+plank*7.,q.y*11.+1.7*vn(vec3(q.xy*.9,plank)),plank)); float pore=vn(vec3(q.x*5.,q.y*120.,1.));
	col=mix(S(.34,.15,.065),S(.74,.43,.20),g*1.25)*(.74+.36*pore)*(.86+.2*hash13(vec3(plank))); col*=smoothstep(.5,.488,e)*.8+.2;
	rough=.34+.22*pore; h=pore*.003;`, { clearcoat: 0.35, clearcoatRoughness: 0.25 });
M.black = new THREE.MeshPhysicalMaterial({ color: '#0f0a09', roughness: 0.62, envMapIntensity: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3 });
M.bean = new THREE.MeshStandardMaterial({ color: '#2a1209', roughness: 0.42 });

const INK = pass(`varying vec2 v; uniform sampler2D tN,tC,tD; uniform vec2 px; uniform float near,far;
	float dz(vec2 u){ float d=texture2D(tD,u).r*2.-1.; return 2.*near*far/(far+near-d*(far-near)); }
	float lum(vec2 u){ vec3 c=texture2D(tC,u).rgb; c=c/(1.+c); return dot(c,vec3(.45,.4,.15)); }
	void main(){ float e=0.; vec3 n0=texture2D(tN,v).rgb; float d0=dz(v);
		for(int i=0;i<16;i++){ float a=float(i)*.3927*2., r=(i<8?1.2:2.3); vec2 o=vec2(cos(a),sin(a))*px*r; e=max(e,smoothstep(.34,.6,length(texture2D(tN,v+o).rgb-n0))); e=max(e,smoothstep(.05,.09,abs(dz(v+o)-d0)/d0)); }
		float l=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++) l+=lum(v+vec2(x,y)*px*1.8); l/=25.;
		float ink=max(e, smoothstep(THR+.012,THR-.012,l));
		gl_FragColor=vec4(mix(vec3(.949,.925,.867),vec3(.40,.067,.094),ink),1.); }`.replaceAll('THR', '.040'),
	{ tN: { value: null }, tC: { value: null }, tD: { value: null }, px: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 60 } });

window.bake = async (name, n = 96) => {
	const t = performance.now();
	if (name !== 'room') {
		const s = SHOTS[name]();
		const sum = await expose({ ...s, n, ex: s.ex ?? 0.95, soft: 1.1 });
		const kb = s.page ? await cut(name, s, n) : await save(name);
		sum.dispose();
		s.key.shadow.map?.dispose();
		return `${name} ${kb}KB ${Math.round(performance.now() - t)}ms`;
	}
	// Seen from a seat: a hot bowl on the near table, the guitar wall beyond. One wide picture, one tall one for phones.
	const s = room({ M, mobile: false, noir: env }), out = [];
	s.update(1, 0.4, 1.6, { p: { room: 0.36 }, lights: true, mx: 0, my: 0 });
	s.scene.environmentIntensity = 0.2;
	const bowl = X.ramen(M, {}).group, table = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.07, 96), M.tableWarm);
	bowl.scale.setScalar(0.3);
	bowl.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
	table.receiveShadow = true;
	const lamp = new THREE.SpotLight('#ffd9ae', 26, 9, 0.42, 0.75, 1.7), back = new THREE.SpotLight('#ff8a4a', 22, 9, 0.5, 0.8, 1.7);
	lamp.castShadow = true;
	lamp.shadow.mapSize.set(2048, 2048);
	lamp.shadow.bias = -0.0004;
	lamp.shadow.normalBias = 0.01;
	lamp.shadow.radius = 6;
	s.scene.add(bowl, table, lamp, lamp.target, back, back.target);
	for (const [name, w, h, fov, cam, look, at] of [
		['room', 1920, 1080, 40, [0.1, 2.0, 4.3], [0.1, 1.86, -5.4], [1.0, 1.1, 1.7]],
		['room-tall', 900, 1800, 60, [0.0, 2.2, 4.6], [0.0, 1.9, -5.4], [0.0, 1.0, 2.35]],
	]) {
		bowl.position.set(at[0], at[1] + 0.036, at[2]);
		bowl.rotation.y = -0.35;
		table.position.set(at[0], at[1], at[2]);
		lamp.position.set(at[0] - 0.9, at[1] + 3.1, at[2] + 1.2);
		lamp.target.position.set(...at);
		back.position.set(at[0] + 1.2, at[1] + 1.8, at[2] - 2.6);
		back.target.position.set(...at);
		s.camera.clearViewOffset();
		s.camera.fov = fov;
		s.camera.aspect = w / h;
		s.camera.position.set(...cam);
		s.camera.lookAt(...look);
		s.camera.updateProjectionMatrix();
		s.camera.updateMatrixWorld();
		if (h > w) [[-9], [1.28, 3.75, -4.2], [-1.28, 4.0, -4.3]].forEach((q, i) => (s.lamps[i].l.position.set(q[0], q[1] ?? 4, q[2] ?? 0), s.lamps[i].position.copy(s.lamps[i].l.position)));
		s.scene.updateMatrixWorld(true);
		const sum = await expose({ scene: s.scene, camera: s.camera, w, h, n, ap: 0.016, focus: new V3(at[0], at[1] + 0.3, at[2] - 0.5), ex: 1.05, vig: 0.3 });
		const kb = await save(name, 0.84);
		sum.dispose();
		const pc = (v) => { const q = v.project(s.camera); return [+((q.x + 1) * 50).toFixed(2), +((1 - q.y) * 50).toFixed(2)]; };
		const lights = [];
		s.lamps.forEach((o) => lights.push(pc(o.getWorldPosition(new V3()))));
		const strings = s.strings.map((o) => [1, -1].map((k) => pc(o.localToWorld(new V3(0, k * 1.5, 0)))));
		out.push({ name, kb, lights, strings });
	}
	return JSON.stringify(out);
};
document.getElementById('s').textContent = 'loaded';
