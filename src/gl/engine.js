/**
 * One off-screen WebGL context shared by every scene on the page.
 * Each scene is drawn with a transparent background and copied into the 2D
 * canvas that lives inside its own section, so food floats directly on the
 * section's flat colour, scrolls with it, and can sit behind or in front of type.
 */
import * as THREE from 'three';
import { createMaterials } from './materials.js';
import { tileSteps, occludeGently } from './surface.js';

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
	}
	maxDpr() {
		const px = innerWidth * innerHeight;
		return Math.max(0.75, Math.min(devicePixelRatio || 1, 1.75, Math.sqrt((this.mobile ? 1.1e6 : 2.6e6) / px)));
	}
	/**
	 * makers: [{ canvas, make(kit) }]. Resolves when the first scene is showing; the others follow behind it.
	 * The page is already in use by now, so the work is cut into small steps, and before each one this.pause()
	 * waits for the visitor's hand to be still. this.next(makers) says which scene is wanted soonest.
	 */
	async build(makers, added) {
		const t0 = performance.now(), rest = async () => {
			await new Promise((f) => setTimeout(f));
			await this.pause?.();
		};
		this.renderer = makeRenderer(); // throws where there is no WebGL
		this.renderer.shadowMap.autoUpdate = false;
		this.renderer.debug.checkShaderErrors = import.meta.env.DEV; // asking makes the page wait for the graphics chip
		this.gl = this.renderer.domElement;
		await rest();
		for (const _ of tileSteps(this.renderer, this.mobile ? 256 : 512)) await rest();
		const M = (this.M = createMaterials(this.renderer, { mobile: this.mobile }));
		await rest();
		const env = studio(this.renderer);
		// Pieces are made one at a time, however many ask at once.
		let queue = Promise.resolve();
		const turn = () => (queue = queue.then(rest));
		const shade = (group, key, o) => (queue = queue.then(rest).then(() => occludeGently(this.renderer, group, key, { dirs: this.mobile ? 18 : 30, size: this.mobile ? 144 : 192, ...o })));
		const kit = { M, mobile: this.mobile, env, shade, turn }, todo = [...makers];
		const add = async () => {
			const m = (await this.next?.(todo)) || todo[0];
			todo.splice(todo.indexOf(m), 1);
			await rest();
			const v = await m.make(kit);
			v.canvas = m.canvas;
			v.ctx = v.canvas.getContext('2d');
			v.scene.environment = env;
			this.views.push(v);
			added?.(v);
			this.resize();
			await rest();
			return v;
		};
		const v = await add(), { late } = v;
		v.late = null;
		await this.warm(v);
		// Timing holds the page up until the graphics chip is done, so it only ever happens at rest.
		Promise.resolve(this.still?.()).then(() => this.calibrate());
		this.took = Math.round(performance.now() - t0);
		(async () => {
			v.late = late;
			await this.join(v);
			while (todo.length) await this.warm(await add());
			this.all = Math.round(performance.now() - t0);
		})().catch((e) => console.error(e));
	}
	/** Compiles a scene's shaders off the main thread; it joins in once they are ready. */
	async warm(v) {
		v.update(0.016, 0.1, v.w / v.h);
		// One surface at a time: a whole scene at once can hold a phone up for over a second.
		const seen = new Set(), meshes = [];
		// Hidden pieces as well: they come in later, while the page is being scrolled.
		v.scene.traverse((o) => {
			const key = o.material && [].concat(o.material).map((m) => m.uuid).join() + (o.isInstancedMesh ? 'i' : '') + (o.receiveShadow ? 's' : '') + Object.keys(o.geometry.attributes).join();
			if (key && !seen.has(key)) seen.add(key), meshes.push(o);
		});
		// The browser works on several in the background, so a few are always under way; only the starts are spread out.
		// Behind a scene that is already moving, one at a time: the graphics chip is needed for that.
		const under = new Set();
		for (const o of meshes) {
			await new Promise((f) => setTimeout(f));
			await this.pause?.();
			const p = this.renderer.compileAsync(o, v.camera, v.scene).catch(() => {}).then(() => under.delete(p));
			under.add(p);
			while (under.size >= (!v.on && this.views.some((u) => u.on && u.live) ? 1 : 4)) await Promise.race(under);
		}
		await Promise.all(under);
		await this.pause?.();
		// Then each is drawn once by itself, unseen, so that its shadow and pictures are ready too.
		const all = [];
		v.scene.traverse((o) => o.isLight || all.push([o, o.visible, o.frustumCulled, o.layers.mask]));
		for (const m of meshes) {
			await new Promise((f) => setTimeout(f));
			await this.pause?.();
			for (const [o] of all) (o.visible = true), (o.frustumCulled = false), (o.layers.mask = o === m ? 1 : 0);
			v.lit = false;
			this.draw(v);
			for (const [o, a, b, c] of all) (o.visible = a), (o.frustumCulled = b), (o.layers.mask = c);
		}
		// The rest share those surfaces but have shapes of their own to hand over: a few at a time, never all at once.
		const left = all.filter(([o]) => o.isMesh && !meshes.includes(o));
		for (let i = 0; i < left.length; i += 8) {
			await new Promise((f) => setTimeout(f));
			await this.pause?.();
			const some = new Set(left.slice(i, i + 8).map(([o]) => o));
			for (const [o] of all) (o.visible = true), (o.frustumCulled = false), (o.layers.mask = some.has(o) ? 1 : 0);
			v.lit = false;
			this.draw(v);
			for (const [o, a, b, c] of all) (o.visible = a), (o.frustumCulled = b), (o.layers.mask = c);
		}
		await new Promise((f) => setTimeout(f));
		await this.pause?.();
		v.lit = false;
		this.draw(v);
		v.live = true;
		await this.join(v);
	}
	/** Pieces that may arrive late, each once its own surface is ready. */
	async join(v) {
		for (const o of v.late || []) {
			await this.pause?.();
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
		if (v.soft?.to > 0) this.blur(v.ctx, w, h, v.soft);
	}
	/**
	 * A long lens: from the top of the picture down to `to`, detail melts away. The strip is copied small and laid back
	 * large, and the sharp picture is rubbed out underneath by exactly as much as the soft one is laid on.
	 */
	blur(c, w, h, { from, to }) {
		const H = Math.ceil(h * to), s = 0.3, W = Math.max(1, Math.round(w * s)), q = Math.max(1, Math.round(H * s));
		const b = (this.pad ??= document.createElement('canvas').getContext('2d'));
		if (b.canvas.width < W || b.canvas.height < q) (b.canvas.width = Math.max(W, b.canvas.width)), (b.canvas.height = Math.max(q, b.canvas.height));
		const fade = (g, k, y) => {
			const f = g.createLinearGradient(0, from * y, 0, to * y);
			f.addColorStop(0, `rgba(0,0,0,${k})`);
			f.addColorStop(0.45, `rgba(0,0,0,${k * 0.8})`);
			f.addColorStop(1, 'rgba(0,0,0,0)');
			g.fillStyle = f;
		};
		b.globalCompositeOperation = 'copy';
		b.imageSmoothingQuality = 'medium';
		b.drawImage(this.gl, 0, this.gl.height - h, w, H, 0, 0, W, q);
		b.globalCompositeOperation = 'destination-in';
		fade(b, 0.9, h * s);
		b.fillRect(0, 0, b.canvas.width, b.canvas.height);
		c.globalCompositeOperation = 'destination-out';
		fade(c, 0.9, h);
		c.fillRect(0, 0, w, H);
		c.globalCompositeOperation = 'lighter';
		c.imageSmoothingQuality = 'medium';
		c.drawImage(b.canvas, 0, 0, W, q, 0, 0, w, H);
		c.globalCompositeOperation = 'source-over';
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
