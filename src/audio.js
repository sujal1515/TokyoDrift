/** All sound is synthesised: plucked strings (Karplus-Strong), a slide, a clack, a splash. */
let ctx, out, muted = false;
const cache = new Map();

/** Lets sound out once the visitor has touched something. */
export function unlock() {
	prepare();
	if (ctx?.state === 'suspended') ctx.resume();
}
/** Building the reverb takes a phone a good part of a second, so this runs ahead of time, while nothing moves. */
export function prepare() {
	if (ctx) return;
	const AC = window.AudioContext || window.webkitAudioContext;
	if (!AC) return;
	ctx = new AC();
	out = ctx.createGain();
	out.gain.value = muted ? 0 : 0.5;
	const comp = ctx.createDynamicsCompressor();
	// Small-room reverb from decaying noise.
	const len = ctx.sampleRate * 1.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
	for (let c = 0; c < 2; c++) {
		const d = ir.getChannelData(c);
		for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
	}
	const rev = ctx.createConvolver(), wet = ctx.createGain();
	rev.buffer = ir;
	wet.gain.value = 0.16;
	out.connect(comp);
	out.connect(rev).connect(wet).connect(comp);
	comp.connect(ctx.destination);
}
export const setMuted = (m) => {
	muted = m;
	if (out) out.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.03);
};

// Hirajoshi on A: the scale you hear in koto music.
const NOTES = [110, 123.47, 130.81, 164.81, 174.61, 220].map((f) => f);
export function pluck(i, vel = 0.8) {
	if (!ctx || ctx.state !== 'running') return;
	let b = cache.get(i);
	if (!b) {
		const sr = ctx.sampleRate, N = Math.round(sr / NOTES[i]), L = Math.round(sr * 2.6);
		b = ctx.createBuffer(1, L, sr);
		const d = b.getChannelData(0), ring = new Float32Array(N);
		let lp = 0;
		for (let k = 0; k < N; k++) ring[k] = lp = lp * 0.45 + (Math.random() * 2 - 1) * 0.55;
		for (let k = 0, p = 0; k < L; k++) {
			const n = (p + 1) % N;
			d[k] = ring[p];
			ring[p] = (ring[p] * 0.5 + ring[n] * 0.5) * 0.9965;
			p = n;
		}
		cache.set(i, b);
	}
	const s = ctx.createBufferSource(), g = ctx.createGain(), body = ctx.createBiquadFilter();
	s.buffer = b;
	body.type = 'peaking';
	body.frequency.value = 210;
	body.gain.value = 5;
	g.gain.value = vel;
	s.connect(body).connect(g).connect(out);
	s.start();
}

function noise(dur, type, f0, f1, vol, q = 1) {
	if (!ctx || ctx.state !== 'running') return;
	const L = ctx.sampleRate * dur, b = ctx.createBuffer(1, L, ctx.sampleRate), d = b.getChannelData(0);
	for (let i = 0; i < L; i++) d[i] = Math.random() * 2 - 1;
	const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime;
	s.buffer = b;
	f.type = type;
	f.Q.value = q;
	f.frequency.setValueAtTime(f0, t);
	f.frequency.exponentialRampToValueAtTime(f1, t + dur);
	g.gain.setValueAtTime(vol, t);
	g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
	s.connect(f).connect(g).connect(out);
	s.start();
}
export const slide = () => noise(0.7, 'bandpass', 1900, 500, 0.16, 2.2);
export const clack = (v = 0.5) => noise(0.07, 'bandpass', 1500, 700, 0.5 * v, 3);
/** A stiff page going over. */
export const page = () => noise(0.24, 'bandpass', 900, 2600, 0.12, 0.8);
export const sizzle = () => noise(0.9, 'highpass', 4200, 7000, 0.09);
export const splash = () => {
	noise(0.35, 'lowpass', 1800, 260, 0.45);
	[3, 4, 5].forEach((n, i) => setTimeout(() => pluck(n, 0.45), 120 + i * 90));
};
