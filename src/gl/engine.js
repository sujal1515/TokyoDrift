/**
 * One off-screen WebGL context shared by every scene on the page.
 * Each scene is drawn with a transparent background and copied into the 2D
 * canvas that lives inside its own section, so food floats directly on the
 * section's flat colour, scrolls with it, and can sit behind or in front of type.
 */
import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { occlude } from './surface.js';

// Film-like response: clean whites, deep creases, and oranges that turn gold rather than pink as they brighten.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
	'vec3 CustomToneMapping( vec3 color ) { return color; }',
	`vec3 CustomToneMapping( vec3 color ) {
		color *= toneMappingExposure * 1.32;
		color = max(mix(vec3(dot(color, vec3(.2126,.7152,.0722))), color, 1.16), 0.);
		const mat3 I = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), O = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
		return saturate(O * RRTAndODTFit(I * color));
	}`
);

/** A food photographer's table: big soft window above and behind, tall strips left and right, dark room beyond. */
export function studio(renderer) {
	const s = new THREE.Scene();
	const box = (w, h, x, y, z, c, k) => {
		const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
		m.position.set(x, y, z);
		m.lookAt(0, 0, 0);
		s.add(m);
	};
	s.background = new THREE.Color('#574d47');
	box(6, 4.4, 3.4, 8, 1.4, '#fffaf2', 11);
	box(2.6, 7, -8, 3, 2.2, '#fff1e0', 9);
	box(1.1, 6, 8, 2.6, -1, '#ffffff', 8);
	box(10, 1.8, -1.5, 3.8, -8, '#ffe9d2', 9);
	box(3, 2.2, -2.5, 1.5, 9, '#fff6ec', 2.6);
	// The page itself: warm light coming back up off the flat colour.
	box(20, 20, 0, -6, 0, '#c8672c', 0.85);
	const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture;
	p.dispose();
	return t;
}

export function makeRenderer(opts = {}) {
	const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance', stencil: false, ...opts });
	r.setClearColor(0, 0);
	r.toneMapping = THREE.CustomToneMapping;
	r.toneMappingExposure = 1;
	r.shadowMap.enabled = true;
	r.shadowMap.type = THREE.PCFShadowMap;
	return r;
}

export class Engine {
	constructor() {
		this.mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
		this.views = [];
		this.t = 0;
		this.dpr = this.maxDpr();
		try {
			this.renderer = makeRenderer();
		} catch {
			return; // no WebGL here: build() reports it and the page falls back to stills
		}
		this.renderer.shadowMap.autoUpdate = false;
		this.gl = this.renderer.domElement;
	}
	maxDpr() {
		const px = innerWidth * innerHeight;
		return Math.max(0.75, Math.min(devicePixelRatio || 1, 1.75, Math.sqrt((this.mobile ? 1.1e6 : 2.6e6) / px)));
	}
	/** makers: [{ canvas, make(kit) }]; progress reports real work to the loader. */
	async build(makers, progress) {
		if (!this.renderer) throw new Error('WebGL is not available');
		const breathe = () => new Promise((f) => setTimeout(f, 0));
		const t0 = performance.now(), M = (this.M = createMaterials(this.renderer, { mobile: this.mobile }));
		const shade = (group, key, o) => occlude(this.renderer, group, key, { dirs: this.mobile ? 18 : 30, size: this.mobile ? 144 : 192, ...o });
		const kit = { M, mobile: this.mobile, env: studio(this.renderer), shade };
		progress(0.1);
		await breathe();
		for (let i = 0; i < makers.length; i++) {
			const v = makers[i].make(kit);
			v.canvas = makers[i].canvas;
			v.ctx = v.canvas.getContext('2d');
			v.scene.environment = kit.env;
			this.views.push(v);
			progress(0.1 + (0.5 * (i + 1)) / makers.length);
			await breathe();
		}
		this.resize();
		const { late } = this.views[0];
		this.views[0].late = null;
		await this.warm(this.views[0]);
		this.calibrate();
		this.views[0].late = late;
		progress(1);
		this.took = Math.round(performance.now() - t0);
		// The opening scene is ready, so let people in. The others finish behind it, one at a time.
		(async () => {
			const rest = [...this.views];
			while (rest.length) {
				const v = (await this.next?.(rest)) || rest[0]; // not while somebody is scrolling, if it can be helped
				rest.splice(rest.indexOf(v), 1);
				await this.warm(v);
			}
			this.all = Math.round(performance.now() - t0);
		})();
	}
	/** Compiles a scene's shaders off the main thread; it joins in once they are ready. */
	async warm(v) {
		v.update(0.016, 0.1, v.w / v.h);
		await this.renderer.compileAsync(v.scene, v.camera).catch(() => {});
		this.draw(v);
		v.live = true;
		// Pieces that may arrive late, each once its own surface is ready.
		for (const o of v.late || []) {
			await this.renderer.compileAsync(o.g, v.camera, v.scene).catch(() => {});
			v.scene.add(o.g);
			o.ready = true;
		}
	}
	/** Time the opening scene on this GPU, then choose a resolution it can hold. */
	calibrate() {
		// Frames are queued back to back, as the browser runs them; waiting on each one reads far too slow.
		const v = this.views[0], px = new Uint8Array(4), c = this.renderer.getContext(), sync = () => c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px);
		this.draw(v);
		sync();
		const t = performance.now();
		for (let i = 0; i < 8; i++) this.draw(v);
		sync();
		this.cost = (performance.now() - t) / 8;
		// A phone has to leave most of each frame free for scrolling.
		const most = this.mobile ? 7 : 11;
		if (this.cost > most) {
			this.dpr = Math.max(0.8, this.dpr * Math.sqrt(most / this.cost));
			this.resize();
		}
	}
	resize() {
		if (!this.renderer) return;
		let W = 1, H = 1;
		for (const v of this.views) {
			v.w = v.canvas.clientWidth || innerWidth;
			v.h = v.canvas.clientHeight || innerHeight;
			W = Math.max(W, v.w);
			H = Math.max(H, v.h);
			v.canvas.width = Math.round(v.w * this.dpr);
			v.canvas.height = Math.round(v.h * this.dpr);
			v.resize?.(v.w, v.h);
		}
		this.renderer.setPixelRatio(1);
		this.renderer.setSize(Math.round(W * this.dpr), Math.round(H * this.dpr), false);
		// Resizing wipes a canvas, and a scene at rest would not draw itself again.
		for (const v of this.views) if (v.live) this.draw(v);
	}
	draw(v) {
		const w = v.canvas.width, h = v.canvas.height, r = this.renderer;
		r.setViewport(0, 0, w, h);
		r.toneMappingExposure = v.exposure ?? 1;
		// Shadows at half rate look the same and cost half as much, except under something fast.
		r.shadowMap.needsUpdate = v.lit = v.brisk || !v.lit;
		r.render(v.scene, v.camera);
		v.ctx.clearRect(0, 0, w, h);
		v.ctx.drawImage(this.gl, 0, this.gl.height - h, w, h, 0, 0, w, h);
	}
	/** Draws whichever views are marked on. busy: the page is being scrolled, which always comes first. */
	frame(dt, busy) {
		if (this.mobile) {
			// Never faster than 60 a second, and every other frame under a moving finger unless the phone has room to spare.
			this.owed = (this.owed || 0) + dt;
			if (this.owed < (busy && !(this.cost < 3) ? 0.03 : 0.0145)) return;
			dt = Math.min(0.05, this.owed);
			this.owed = 0;
		}
		this.busy = busy;
		this.t += dt;
		this.M.time.value = this.t;
		let any = false;
		for (const v of this.views)
			if (v.on && v.live) {
				if (v.update(dt, this.t, v.w / v.h) === false) continue;
				this.draw(v);
				any = true;
			}
		if (any) this.govern(dt);
	}
	/** Steps resolution down if a machine is genuinely struggling. */
	govern(dt) {
		if (dt >= 0.05 || (this.mobile && this.busy)) return; // a hidden or throttled tab, not a slow GPU
		this.acc = (this.acc || 0) + dt;
		this.n = (this.n || 0) + 1;
		if (this.acc < 1.6) return;
		const avg = this.acc / this.n;
		this.acc = this.n = 0;
		this.slow = avg > (this.mobile ? 0.023 : 0.03) ? (this.slow || 0) + 1 : 0;
		if (this.slow >= (this.mobile ? 1 : 2) && this.dpr > 0.8) {
			this.slow = 0;
			this.dpr = Math.max(0.8, this.dpr * 0.87);
			this.resize();
		}
	}
}
