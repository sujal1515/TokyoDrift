/**
 * What makes the food read as food rather than plastic:
 *  1. detail tiles: pores, crust, fibre and grain, drawn once at start-up into
 *     mip-mapped normal maps, so close-ups stay crisp and never sparkle;
 *  2. light through soft things: egg white, dough, rice, fat and nori let the
 *     key light bleed past the terminator and glow at thin edges;
 *  3. contact shade: every dish is looked at from many directions while the page
 *     loads, and each point remembers how much sky it can see.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/* ------------------------------------------------------------ shared noise */
const N3 = { value: null };
/** A 32-cube of random values. One filtered fetch replaces eight hashes per octave. */
export function noiseCube() {
	if (N3.value) return N3;
	const n = 32, d = new Uint8Array(n ** 3);
	let s = 12345;
	for (let i = 0; i < d.length; i++) {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		d[i] = s >>> 16;
	}
	const t = new THREE.Data3DTexture(d, n, n, n);
	t.format = THREE.RedFormat;
	t.unpackAlignment = 1;
	t.minFilter = t.magFilter = THREE.LinearFilter;
	t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
	t.needsUpdate = true;
	N3.value = t;
	return N3;
}

export const NOISE = /* glsl */ `
#define S(r,g,b) pow(vec3(r,g,b), vec3(2.2))
uniform highp sampler3D uN3;
float hash13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return textureLod(uN3, (i+f+.5)/32., 0.).r; }
float fbm2(vec3 p){ return .56*vn(p)+.30*vn(p*2.03+7.1)+.08; }
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s += a*vn(p); p = p*2.03 + 7.1; a *= .5; } return s; }
// F1, F2 and the random id of the nearest cell
vec3 voro(vec2 p){
  vec2 i = floor(p), f = fract(p); float a=8., b=8., id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g = vec2(x,y), o = hash22(i+g); float d = length(g+o-f);
    if(d<a){ b=a; a=d; id=o.x; } else if(d<b) b=d;
  }
  return vec3(a,b,id);
}
`;

/* ------------------------------------------------------------ detail tiles */
const TILE = {
	// Starch crust: chipped plates of batter, each at its own height, with crumbs on top.
	crust: ['float h=0.; vec3 v=pv(q,9.); h+=.42*(v.z*.75+.25*smoothstep(0.,.35,v.y-v.x)); v=pv(q+.31,21.); h+=.30*(v.z*.7+.3*smoothstep(0.,.3,v.y-v.x)); v=pv(q+.17,52.); h+=.16*(1.-v.x); h+=.22*pf(q,14.);', 0.05],
	// Soft skin: shallow undulation and a few pores.
	skin: ['float h=.62*pf(q,10.)+.38*pf(q+.4,34.); vec3 v=pv(q,40.); h-=.10*step(.72,v.z)*smoothstep(.34,.05,v.x);', 0.02],
	// Long strands that wander a little.
	fibre: ['vec2 w=vec2(q.x+.02*sin(q.y*6.2832+3.*pn(q*vec2(3.),vec2(3.))),q.y); float h=.5*pn(w*vec2(56.,5.),vec2(56.,5.))+.3*pn(w*vec2(120.,9.),vec2(120.,9.))+.2*pf(q,20.);', 0.022],
	// Packed grains.
	grain: ['vec3 v=pv(q,30.); float h=.6*sqrt(max(0.,1.-v.x*v.x*1.3))+.25*v.z; v=pv(q+.2,76.); h+=.2*(1.-v.x);', 0.02],
};
const tiles = {};
export function makeTiles(renderer, size) {
	for (const _ of tileSteps(renderer, size));
}
/** One tile at a time, so the page can breathe between them. */
export function* tileSteps(renderer, size = 512) {
	if (tiles.crust) return;
	const vs = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
	const lib = `varying vec2 v;
		vec2 hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
		#define K(a) hh(mod(i+a,per)+per*3.).x
		float pn(vec2 p, vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
			return mix(mix(K(vec2(0.)),K(vec2(1.,0.)),f.x),mix(K(vec2(0.,1.)),K(vec2(1.)),f.x),f.y); }
		float pf(vec2 q,float n){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*pn(q*n,vec2(n)); n*=2.; a*=.5; } return s; }
		vec3 pv(vec2 q,float n){ vec2 p=q*n,i=floor(p),f=fract(p); float a=8.,b=8.,id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=hh(mod(i+g,vec2(n))+n); float d=length(g+o-f); if(d<a){b=a;a=d;id=o.y;} else if(d<b) b=d; } return vec3(a,b,id); }`;
	const hRT = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
	const nMat = new THREE.ShaderMaterial({
		depthTest: false, vertexShader: vs, uniforms: { t: { value: hRT.texture }, k: { value: 1 }, e: { value: 1 / size } },
		fragmentShader: `varying vec2 v; uniform sampler2D t; uniform float k,e;
			float H(float x,float y){ return texture2D(t,v+vec2(x,y)*e).r; }
			void main(){ vec2 g=vec2(H(-1.,0.)-H(1.,0.),H(0.,-1.)-H(0.,1.))*k/(2.*e);
			gl_FragColor=vec4(clamp(g*.25,-.5,.5)+.5,clamp(H(0.,0.),0.,1.),1.); }`,
	});
	const nq = new FullScreenQuad(nMat), prev = renderer.getRenderTarget(), made = {};
	for (const [name, [body, amp]] of Object.entries(TILE)) {
		const hq = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, vertexShader: vs, fragmentShader: `${lib} void main(){ vec2 q=v; ${body} gl_FragColor=vec4(h,0.,0.,1.); }` }));
		renderer.setRenderTarget(hRT);
		hq.render(renderer);
		const rt = new THREE.WebGLRenderTarget(size, size, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false, anisotropy: 4 });
		nMat.uniforms.k.value = amp;
		renderer.setRenderTarget(rt);
		nq.render(renderer);
		made[name] = rt.texture;
		hq.material.dispose();
		hq.dispose();
		renderer.setRenderTarget(prev);
		yield;
	}
	Object.assign(tiles, made);
	hRT.dispose();
	nMat.dispose();
	nq.dispose();
}

/* ---------------------------------------------------------------- surfaces */
const cache = new Map();
/**
 * MeshPhysicalMaterial driven by a short GLSL function of the object-space
 * position. Besides colour, roughness, metalness, height, glow and alpha, a
 * surface may set these globals:
 *   gN     fine normal detail, from det()      gAO    painted-in shade, 0..1
 *   gSss   colour of light bleeding through    gThin  glow at thin edges
 *   gCoat  how wet it is                       gCN    how far the wet film follows the detail
 *   gOcc   how strongly contact shade shows (rice is too see-through to go dark)
 */
export function surface(name, glsl, params = {}, uniforms = {}, decl = '') {
	if (cache.has(name)) return cache.get(name);
	const { detail = 'skin', ...rest } = params;
	const m = new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, ...rest });
	m.name = name;
	m.userData.u = uniforms;
	m.customProgramCacheKey = () => name;
	m.onBeforeCompile = (sh) => {
		Object.assign(sh.uniforms, uniforms, { uN3: noiseCube(), uD: { value: tiles[detail] } });
		sh.vertexShader = sh.vertexShader
			.replace('#include <common>', '#include <common>\nattribute float aOcc; attribute vec4 aP; attribute vec3 aN; attribute vec4 aQ; varying vec3 vP; varying vec3 vNo; varying vec2 vU; varying vec2 vSO; varying mat3 vO2V;')
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				vP = position; vNo = normal; vU = uv; vSO = vec2(0., aOcc); mat3 o2v = normalMatrix;
				#ifdef USE_INSTANCING
				vSO.x = fract(float(gl_InstanceID) * .61803 + .137); o2v = o2v * mat3(instanceMatrix);
				#endif
				// A fused piece (see below) keeps its seed as a negative here; anywhere else this reads one.
				if (aP.w < 0.) { vP = aP.xyz; vNo = aN; vSO.x = -1. - aP.w; vec4 q = aQ;
				o2v = o2v * mat3(1.-2.*(q.y*q.y+q.z*q.z), 2.*(q.x*q.y+q.w*q.z), 2.*(q.x*q.z-q.w*q.y), 2.*(q.x*q.y-q.w*q.z), 1.-2.*(q.x*q.x+q.z*q.z), 2.*(q.y*q.z+q.w*q.x), 2.*(q.x*q.z+q.w*q.y), 2.*(q.y*q.z-q.w*q.x), 1.-2.*(q.x*q.x+q.y*q.y)); }
				vO2V = o2v / max(length(o2v[0]), 1e-6);`
			);
		sh.fragmentShader = sh.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				varying vec3 vP; varying vec3 vNo; varying vec2 vU; varying vec2 vSO; varying mat3 vO2V;
				uniform sampler2D uD;
				${NOISE}
				float gPx = 0.; // how much of the piece one pixel covers
				vec3 gN = vec3(0.), gSss = vec3(0.), gThin = vec3(0.); float gAO = 1., gCoat = 1., gCN = .35, gOcc = 1.;
				// The tile laid on from three sides: xyz is the slope, w the height.
				vec4 det(vec3 p, vec3 n, float s){
					vec3 w = pow(abs(n), vec3(4.)); w /= w.x+w.y+w.z+1e-4;
					vec3 a = texture2D(uD, p.zy*s).xyz, b = texture2D(uD, p.xz*s).xyz, c = texture2D(uD, p.xy*s).xyz;
					vec2 A = (a.xy-.5)*4., B = (b.xy-.5)*4., C = (c.xy-.5)*4.;
					return vec4(w.x*vec3(0.,A.y,A.x) + w.y*vec3(B.x,0.,B.y) + w.z*vec3(C,0.), w.x*a.z+w.y*b.z+w.z*c.z);
				}
				${decl}
				vec3 bumpN(vec3 pos, vec3 N, float h){
					vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy,N), r2 = cross(N,sx);
					float det = dot(sx,r1); vec3 g = sign(det)*(dFdx(h)*r1 + dFdy(h)*r2);
					return normalize(abs(det)*N - g);
				}
				void surf(vec3 p, vec3 n, vec2 uv, float seed, inout vec3 col, inout float rough, inout float metal, inout float h, inout vec3 emi, inout float alpha){
					${glsl}
				}`
			)
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				vec3 sC = diffuseColor.rgb, sE = vec3(0.); float sR = roughness, sM = metalness, sH = 0., sA = diffuseColor.a;
				gPx = length(fwidth(vP));
				surf(vP, normalize(vNo), vU, vSO.x, sC, sR, sM, sH, sE, sA);
				diffuseColor = vec4(sC, sA);`
			)
			.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sR, .03, 1.);')
			.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sM;')
			.replace(
				'#include <normal_fragment_maps>',
				`// Ripples finer than a pixel or two come out as square blocks, so they fade away with distance.
				normal = normalize(mix(normal, bumpN(-vViewPosition, normal, sH), smoothstep(.0075, .002, gPx)));
				vec3 fineN = vO2V * gN; normal = normalize(normal + (fineN - normal*dot(fineN,normal)) * faceDirection);
				// Along an outline a slope can end up facing away from the eye, which would light it as a black speck.
				vec3 eye = normalize(vViewPosition); normal = normalize(normal + eye*max(0., .12 - dot(normal, eye)));`
			)
			.replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\nvec3 clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, gCN)); clearcoatNormal = normalize(clearcoatNormal + eye*max(0., .12 - dot(clearcoatNormal, eye)));\n#endif')
			.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sE;')
			.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= gCoat;\n#endif')
			.replace(
				'#include <aomap_fragment>',
				`{
					float ao = clamp((1. - vSO.y*gOcc) * gAO, 0., 1.), nv = saturate(dot(normal, geometryViewDir));
					// Light bounced between coloured surfaces keeps its colour in the creases.
					vec3 al = material.diffuseContribution, aa = 2.0404*al-.3324, bb = -4.7951*al+.6417, cc = 2.7552*al+.6903;
					vec3 bounce = max(vec3(ao), ((ao*aa+bb)*ao+cc)*ao);
					float so = saturate(pow(nv + ao, exp2(-16.*material.roughness-1.)) - 1. + ao);
					reflectedLight.indirectDiffuse *= bounce;
					reflectedLight.indirectSpecular *= so;
					reflectedLight.directDiffuse *= mix(vec3(1.), bounce, .45);
					reflectedLight.directSpecular *= mix(1., so, .6);
					#ifdef USE_CLEARCOAT
					clearcoatSpecularIndirect *= so; clearcoatSpecularDirect *= mix(1., so, .6);
					#endif
					#if NUM_DIR_LIGHTS > 0
					float nl = dot(nonPerturbedNormal, directionalLights[0].direction), wr = max(0., (nl+.6)/1.6);
					float past = max(0., wr*wr - max(nl, 0.)), through = pow(saturate(dot(geometryViewDir, -directionalLights[0].direction)*.5+.5), 2.);
					vec3 lit = directionalLights[0].color * RECIPROCAL_PI * mix(.35, 1., ao);
					reflectedLight.directDiffuse += lit * (gSss*(past*1.6+.10) + gThin*(pow(1.-nv, 2.)*.7 + through*.8));
					#endif
				}`
			);
	};
	cache.set(name, m);
	return m;
}

/* ------------------------------------------------------------------ fusing */
/**
 * Joins everything of one surface into a single piece. A slow processor spends its frame on the number of things it asks
 * the graphics chip to draw, not on their size. Each vertex remembers where it was, and which way up, on the piece it came
 * from, so the surfaces come out the same. Soup and anything see-through are left as they are.
 * rest: awaited every few milliseconds, so that the page can go on moving.
 */
export async function fuse(group, rest = () => new Promise((f) => setTimeout(f))) {
	let since = performance.now();
	group.updateMatrixWorld(true);
	const home = group.matrixWorld.clone().invert(), sets = new Map(), out = new THREE.Group();
	group.traverse((m) => {
		if (!m.isMesh || !m.visible) return;
		const t = m.material, whole = t.transparent || t.transmission > 0 || t.isShaderMaterial || t.name === 'broth';
		const key = whole ? m.uuid : t.uuid + m.castShadow + m.receiveShadow;
		(sets.get(key) || sets.set(key, Object.assign([], { whole })).get(key)).push(m);
	});
	const mat = new THREE.Matrix4(), at = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3();
	for (const set of sets.values()) {
		const first = set[0];
		if (set.whole) {
			const o = first.clone(false);
			mat.multiplyMatrices(home, first.matrixWorld).decompose(o.position, o.quaternion, o.scale);
			out.add(o);
			continue;
		}
		let nv = 0, ni = 0;
		for (const m of set) {
			const k = m.isInstancedMesh ? m.count : 1, g = m.geometry;
			nv += g.attributes.position.count * k;
			ni += (g.index ? g.index.count : g.attributes.position.count) * k;
		}
		const pos = new Float32Array(nv * 3), nor = new Int16Array(nv * 4), uv = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
		const aP = new Float32Array(nv * 4), aN = new Int16Array(nv * 4), aQ = new Int16Array(nv * 4), aOcc = new Float32Array(nv);
		let o = 0, e = 0;
		for (const m of set) {
			const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, O = g.attributes.aOcc, I = g.index;
			for (let c = 0; c < (m.isInstancedMesh ? m.count : 1); c++) {
				mat.multiplyMatrices(home, m.matrixWorld);
				if (m.isInstancedMesh) m.getMatrixAt(c, at), mat.multiply(at);
				nm.getNormalMatrix(mat);
				mat.decompose(a, q, b);
				if (performance.now() - since > 5) await rest(), (since = performance.now());
				const seed = m.isInstancedMesh ? (c * 0.61803 + 0.137) % 1 : 0;
				for (let i = 0; i < P.count; i++) {
					const j = o + i;
					v.fromBufferAttribute(P, i).toArray(aP, j * 4);
					v.applyMatrix4(mat).toArray(pos, j * 3);
					v.fromBufferAttribute(N, i).normalize();
					aN[j * 4] = v.x * 32767; aN[j * 4 + 1] = v.y * 32767; aN[j * 4 + 2] = v.z * 32767;
					v.applyMatrix3(nm).normalize();
					nor[j * 4] = v.x * 32767; nor[j * 4 + 1] = v.y * 32767; nor[j * 4 + 2] = v.z * 32767;
					aQ[j * 4] = q.x * 32767; aQ[j * 4 + 1] = q.y * 32767; aQ[j * 4 + 2] = q.z * 32767; aQ[j * 4 + 3] = q.w * 32767;
					if (U) (uv[j * 2] = U.getX(i)), (uv[j * 2 + 1] = U.getY(i));
					aP[j * 4 + 3] = -1 - seed;
					if (O) aOcc[j] = O.isInstancedBufferAttribute ? O.getX(c) : O.getX(i);
				}
				// A mirrored piece would otherwise come out inside out.
				const n = I ? I.count : P.count, flip = mat.determinant() < 0;
				for (let i = 0; i < n; i++) {
					const k = flip ? i - (i % 3) + (2 - (i % 3)) : i;
					idx[e + i] = o + (I ? I.getX(k) : k);
				}
				o += P.count;
				e += n;
			}
		}
		const g = new THREE.BufferGeometry(), put = (n, arr, size, norm = false) => g.setAttribute(n, new THREE.BufferAttribute(arr, size, norm));
		put('position', pos, 3);
		put('normal', nor, 4, true);
		if (first.material.userData.u) put('uv', uv, 2), put('aP', aP, 4), put('aN', aN, 4, true), put('aQ', aQ, 4, true), put('aOcc', aOcc, 1);
		g.setIndex(new THREE.BufferAttribute(idx, 1));
		const w = new THREE.Mesh(g, first.material);
		w.castShadow = first.castShadow;
		w.receiveShadow = first.receiveShadow;
		w.renderOrder = first.renderOrder;
		out.add(w);
	}
	return out;
}

/* ----------------------------------------------------------- contact shade */
const Z = new THREE.ShaderMaterial({
	side: THREE.DoubleSide,
	uniforms: { far: { value: 1 } },
	vertexShader: `varying float z; void main(){ vec4 p=vec4(position,1.);
		#ifdef USE_INSTANCING
		p=instanceMatrix*p;
		#endif
		p=modelViewMatrix*p; z=-p.z; gl_Position=projectionMatrix*p; }`,
	fragmentShader: 'varying float z; uniform float far; void main(){ float d=clamp(z/far,0.,.9999); vec3 e=fract(d*vec3(1.,255.,65025.)); e-=e.yzz*vec3(1./255.,1./255.,0.); gl_FragColor=vec4(e,1.); }',
});
const done = new Map();
/**
 * Works out how much open sky each vertex sees and stores the rest as `aOcc`.
 * Geometry without the attribute simply reads zero: fully open.
 * key: reuse the answer for an identical group. floating: lit evenly all round.
 */
export function occlude(R, group, key, o = {}) {
	for (const _ of measure(R, group, key, o));
	settle(group, o);
}
/** The same, but hands the page back every few milliseconds. */
export async function occludeGently(R, group, key, o = {}) {
	let t = performance.now();
	for (const _ of measure(R, group, key, o))
		if (performance.now() - t > 7) await new Promise((f) => setTimeout(f)), (t = performance.now());
	settle(group, o);
}
function settle(group, o) {
	// With the creases already dark, small and floating pieces need not cast live shadows as well.
	group.traverse((m) => m.isMesh && (o.floating || m.isInstancedMesh || m.material.name === 'noodle') && (m.castShadow = false));
}
function* measure(R, group, key, { dirs = 30, size = 192, floating = false, strength = 1 }) {
	const list = [];
	group.updateMatrixWorld(true);
	group.traverse((m) => m.isMesh && m.material.name && m.material.name !== 'broth' && list.push(m));
	const give = (m, a) => {
		const g = new THREE.BufferGeometry();
		g.index = m.geometry.index;
		for (const k in m.geometry.attributes) g.attributes[k] = m.geometry.attributes[k];
		g.boundingSphere = m.geometry.boundingSphere;
		g.boundingBox = m.geometry.boundingBox;
		g.setAttribute('aOcc', a);
		m.geometry = g;
	};
	if (done.has(key)) return done.get(key).forEach((a, i) => list[i] && give(list[i], a));

	const box = new THREE.Box3().setFromObject(group), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
	const cam = new THREE.OrthographicCamera(-r, r, r, -r, 0, r * 2.4), cols = 6, W = cols * size, rows = Math.ceil(dirs / cols);
	// Every view goes on one sheet, so the GPU is only waited for once.
	const rt = new THREE.WebGLRenderTarget(W, rows * size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
	const px = new Uint8Array(W * rows * size * 4), v = new THREE.Vector3(), im = new THREE.Matrix4(), nm = new THREE.Matrix3();
	const pts = list.map((m) => {
		if (m.isInstancedMesh) {
			const P = new Float32Array(m.count * 3);
			for (let i = 0; i < m.count; i++) {
				m.getMatrixAt(i, im);
				v.setFromMatrixPosition(im).applyMatrix4(m.matrixWorld).toArray(P, i * 3);
			}
			return { m, P, n: m.count };
		}
		const p = m.geometry.attributes.position, q = m.geometry.attributes.normal, P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3);
		nm.getNormalMatrix(m.matrixWorld);
		for (let i = 0; i < p.count; i++) {
			v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(P, i * 3);
			v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(N, i * 3);
		}
		return { m, P, N, n: p.count };
	});
	pts.forEach((o) => ((o.hit = new Float32Array(o.n)), (o.all = new Float32Array(o.n))));

	const scene = new THREE.Scene(), parent = group.parent, was = R.getRenderTarget(), col = R.getClearColor(new THREE.Color()), al = R.getClearAlpha(), au = R.shadowMap.needsUpdate;
	const hidden = [];
	group.traverse((m) => m.isMesh && (!m.castShadow || m.material.name === 'lace') && m.visible && (hidden.push(m), (m.visible = false)));
	scene.add(group);
	scene.overrideMaterial = Z;
	Z.uniforms.far.value = r * 2.4;
	R.setClearColor(0xffffff, 1);
	rt.scissorTest = true;
	R.setRenderTarget(rt);
	const bias = r * 0.012, off = r * 0.008, h = size / 2 / r, seen = [];
	for (let k = 0; k < dirs; k++) {
		const y = 1 - ((k + 0.5) / dirs) * (floating ? 2 : 1.25), a = k * 2.399963, s = Math.sqrt(1 - y * y), d = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s), X = (k % cols) * size, Y = Math.floor(k / cols) * size;
		cam.position.copy(c).addScaledVector(d, r * 1.2);
		cam.up.set(0, Math.abs(y) > 0.9 ? 0 : 1, Math.abs(y) > 0.9 ? 1 : 0);
		cam.lookAt(c);
		cam.updateMatrixWorld();
		rt.viewport.set(X, Y, size, size);
		rt.scissor.set(X, Y, size, size);
		R.setRenderTarget(rt);
		R.clear();
		R.render(scene, cam);
		seen.push({ d, X, Y, rgt: new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up: new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), sky: floating ? 1 : 0.35 + 0.65 * Math.max(0, y) });
	}
	R.readRenderTargetPixels(rt, 0, 0, W, rows * size, px);
	hidden.forEach((m) => (m.visible = true));
	scene.overrideMaterial = null;
	if (parent) parent.add(group);
	else scene.remove(group);
	R.setRenderTarget(was);
	R.setClearColor(col, al);
	R.shadowMap.needsUpdate = au;
	rt.dispose();
	for (const { d, X, Y, rgt, up, sky } of seen) {
		for (const { P, N, n, hit, all } of pts)
			for (let i = 0; i < n; i++) {
				if (i % 4096 === 0) yield;
				const o = i * 3;
				let w = N ? N[o] * d.x + N[o + 1] * d.y + N[o + 2] * d.z : 0.6;
				if (w <= 0.03) continue;
				w *= sky;
				const e = N ? off : r * 0.03, x = P[o] + (N ? N[o] : d.x) * e - c.x, yy = P[o + 1] + (N ? N[o + 1] : d.y) * e - c.y, z = P[o + 2] + (N ? N[o + 2] : d.z) * e - c.z;
				const u = ((x * rgt.x + yy * rgt.y + z * rgt.z) * h + size / 2) | 0, q = ((x * up.x + yy * up.y + z * up.z) * h + size / 2) | 0;
				all[i] += w;
				if (u < 0 || q < 0 || u >= size || q >= size) continue;
				const j = ((q + Y) * W + u + X) * 4, depth = (px[j] / 255 + px[j + 1] / 65025 + px[j + 2] / 16581375) * r * 2.4;
				if (depth < r * 1.2 - (x * d.x + yy * d.y + z * d.z) - bias) hit[i] += w;
			}
	}
	const out = pts.map(({ m, n, hit, all }) => {
		const a = new Uint8Array(n);
		for (let i = 0; i < n; i++) a[i] = Math.min(255, (all[i] ? hit[i] / all[i] : 0) * 255 * strength);
		const t = m.isInstancedMesh ? new THREE.InstancedBufferAttribute(a, 1, true) : new THREE.BufferAttribute(a, 1, true);
		give(m, t);
		return t;
	});
	done.set(key, out);
}
