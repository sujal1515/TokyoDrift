/**
 * Paints the "Finding you" section: the neighbourhood as a gold folding screen, the two banks of cloud that part
 * over it, and the shop banner beside it. Streets, houses and rails are the real ones (src/map.json, from OpenStreetMap);
 * only the pines are made up. With `npm run dev` running, open /tools/visit.html and call bakeVisit().
 */
import map from './map.json';

export const VIEW = [0, 37.5, 1000, 700]; // the part of the map on the screen; the restaurant is at its centre
const K = 1.9, W = VIEW[2] * K, H = VIEW[3] * K, INK = '#23100a';
let s0 = 7;
const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;
const sheet = (w = W, h = H) => {
	const c = document.createElement('canvas');
	c.width = Math.round(w);
	c.height = Math.round(h);
	return [c, c.getContext('2d')];
};
async function keep(name, c, q = 0.84) {
	document.getElementById('o').append(c);
	const b = await new Promise((f) => c.toBlob(f, 'image/webp', q));
	await fetch('/__still?name=' + name, { method: 'POST', body: b });
	return `${name} ${c.width}x${c.height} ${Math.round(b.size / 1024)}KB`;
}
const onMap = (g) => (g.setTransform(K, 0, 0, K, -VIEW[0] * K, -VIEW[1] * K), (g.lineJoin = g.lineCap = 'round'));
const flat = (g) => g.setTransform(1, 0, 0, 1, 0, 0);

/** Gold leaf: small squares laid edge to edge, each catching the light a little differently, with a bright lap at the joins. */
function leaf(size = 92) {
	const n = 8, [c, g] = sheet(size * n, size * n);
	for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
		const l = rnd(), gr = g.createLinearGradient(x * size, y * size, (x + 1) * size, (y + 1) * size), a = 60 + l * 7;
		gr.addColorStop(0, `hsl(${43 + rnd() * 2} 88% ${a - 1}%)`);
		gr.addColorStop(1, `hsl(${40 + rnd() * 2} 86% ${a - 5}%)`);
		g.fillStyle = gr;
		g.fillRect(x * size, y * size, size, size);
	}
	g.lineWidth = 1.6;
	for (let i = 0; i < n; i++) {
		for (const [v, col] of [[0, 'rgb(255 240 180 / .55)'], [2, 'rgb(170 105 10 / .20)']]) {
			g.strokeStyle = col;
			g.beginPath();
			g.moveTo(i * size + v, 0); g.lineTo(i * size + v + rnd() * 1.5, size * n);
			g.moveTo(0, i * size + v); g.lineTo(size * n, i * size + v + rnd() * 1.5);
			g.stroke();
		}
	}
	for (let i = 0; i < 2600; i++) { // creases and rubbed spots
		g.fillStyle = rnd() > 0.5 ? 'rgb(255 244 200 / .16)' : 'rgb(140 80 10 / .10)';
		g.fillRect(rnd() * c.width, rnd() * c.height, 1 + rnd() * 7, 1 + rnd() * 1.6);
	}
	return c;
}
function fibres(g, w, h, n) {
	for (let i = 0; i < n; i++) {
		const x = rnd() * w, y = rnd() * h, a = rnd() * 6.28, l = 6 + rnd() * 34;
		g.strokeStyle = rnd() > 0.45 ? `rgb(255 255 255 / ${0.05 + rnd() * 0.16})` : `rgb(150 84 20 / ${0.03 + rnd() * 0.07})`;
		g.lineWidth = 0.6 + rnd();
		g.beginPath();
		g.moveTo(x, y);
		g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, x + Math.cos(a + 0.6) * l, y + Math.sin(a + 0.6) * l);
		g.stroke();
	}
}
/** A house as the old painters drew it: seen from above at a slant, the roof lifted off its own footprint. */
function house(g, pts, i) {
	const up = 8 + (i % 4) * 1.6, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
	const big = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
	const path = (dy) => (g.beginPath(), pts.forEach(([x, y], j) => (j ? g.lineTo(x, y - dy) : g.moveTo(x, y - dy))), g.closePath());
	g.fillStyle = 'rgb(120 62 10 / .20)';
	g.save(); g.translate(3, 2.6); path(0); g.fill(); g.restore();
	g.strokeStyle = INK;
	pts.forEach(([x, y], j) => {
		const [u, v] = pts[(j + 1) % pts.length];
		g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.lineTo(u, v - up); g.lineTo(x, y - up); g.closePath();
		g.fillStyle = Math.abs(u - x) > Math.abs(v - y) ? '#fff6e4' : '#efcf97';
		g.fill();
		g.lineWidth = 0.55; g.stroke();
	});
	const roof = [['#5a2714', '#84432a'], ['#c8380e', '#f06a35'], ['#43200f', '#6f3a22'], ['#d86f0b', '#f79f3a']][(i * 7) % 4];
	path(up); g.fillStyle = roof[0]; g.fill();
	g.save(); path(up); g.clip();
	// Rows of tiles, along the longest wall
	let best = 0, ang = 0;
	pts.forEach(([x, y], j) => { const [u, v] = pts[(j + 1) % pts.length], d = Math.hypot(u - x, v - y); if (d > best) (best = d), (ang = Math.atan2(v - y, u - x)); });
	const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2 - up;
	g.translate(cx, cy); g.rotate(ang);
	g.strokeStyle = roof[1]; g.lineWidth = 0.7;
	g.beginPath(); for (let q = -big; q < big; q += 2.5) g.moveTo(q, -big), g.lineTo(q, big); g.stroke();
	g.fillStyle = 'rgb(20 6 2 / .20)'; g.fillRect(-big, 0, big * 2, big);
	g.fillStyle = roof[1]; g.fillRect(-big, -0.9, big * 2, 1.8);
	g.restore();
	path(up); g.strokeStyle = INK; g.lineWidth = 0.9; g.stroke();
}
function pine(g, x, y, k) {
	g.strokeStyle = '#4a2410'; g.lineWidth = 1.3 * k;
	g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 2 * k, y - 5 * k, x - 0.6 * k, y - 10 * k); g.stroke();
	for (const [dx, dy, w] of [[-3.4, -7, 5], [3.4, -9.5, 4.6], [-0.6, -13, 4]]) {
		g.fillStyle = '#6d6417'; g.strokeStyle = '#33260b'; g.lineWidth = 0.5;
		g.beginPath(); g.ellipse(x + dx * k, y + dy * k, w * k, 2.3 * k, 0, Math.PI, 0); g.quadraticCurveTo(x + dx * k, y + (dy + 1.6) * k, x + (dx - w) * k, y + dy * k); g.fill(); g.stroke();
		g.fillStyle = '#a3932b';
		g.beginPath(); g.ellipse(x + dx * k, y + (dy - 0.7) * k, w * 0.66 * k, 1 * k, 0, Math.PI, 0); g.fill();
	}
}
function streets() {
	const [c, g] = sheet(), P = (k) => new Path2D(map[k]);
	const gr = g.createLinearGradient(0, 0, 0, H);
	gr.addColorStop(0, '#ffe9b9'); gr.addColorStop(0.5, '#fff0cd'); gr.addColorStop(1, '#fde2a6');
	g.fillStyle = gr; g.fillRect(0, 0, W, H);
	for (let i = 0; i < 70; i++) { // washes of ochre
		const x = rnd() * W, y = rnd() * H, q = 90 + rnd() * 240, f = g.createRadialGradient(x, y, 0, x, y, q);
		f.addColorStop(0, `rgb(238 160 40 / ${0.05 + rnd() * 0.07})`); f.addColorStop(1, 'rgb(238 160 40 / 0)');
		g.fillStyle = f; g.fillRect(x - q, y - q, q * 2, q * 2);
	}
	fibres(g, W, H, 2600);
	onMap(g);
	g.fillStyle = 'rgb(214 168 30 / .38)'; g.fill(P('park'));
	const road = (k, w, rim, col) => { const p = P(k); g.strokeStyle = rim; g.lineWidth = w + 1.7; g.stroke(p); g.strokeStyle = col; g.lineWidth = w; g.stroke(p); };
	road('minor', 2.7, 'rgb(196 124 36 / .55)', '#fffaf0');
	road('mid', 5.2, '#8a4312', '#fff6e2');
	const rail = P('rail');
	g.strokeStyle = 'rgb(35 16 10 / .16)'; g.lineWidth = 6; g.stroke(rail);
	g.strokeStyle = INK; g.lineWidth = 0.9; g.stroke(rail);
	g.lineCap = 'butt'; g.setLineDash([1.1, 3.4]); g.lineWidth = 3.8; g.stroke(rail); g.setLineDash([]); g.lineCap = 'round';
	road('major', 6.4, '#5b1505', '#f63e02');
	g.strokeStyle = 'rgb(255 190 130 / .55)'; g.lineWidth = 1; g.stroke(P('major'));
	// Pines stand only where there is neither road, rail nor house.
	const [mc, m] = sheet(1000, 800); m.lineWidth = 17; m.lineJoin = 'round';
	for (const k of ['minor', 'mid', 'major', 'rail']) m.stroke(P(k));
	m.fill(P('bld')); m.lineWidth = 20; m.stroke(P('bld')); m.beginPath(); m.arc(500, 387, 74, 0, 7); m.fill();
	const px = m.getImageData(0, 0, 1000, 800).data, things = [];
	for (let i = 0; i < 900 && things.length < 120; i++) {
		const x = 14 + rnd() * 972, y = VIEW[1] + 18 + rnd() * (VIEW[3] - 24);
		if (px[((y | 0) * 1000 + (x | 0)) * 4 + 3] || things.some((t) => Math.hypot(t.x - x, t.y - y) < 13) || (things.length > 22 && !things.some((t) => Math.hypot(t.x - x, t.y - y) < 34) && rnd() > 0.12)) continue;
		things.push({ x, y, go: () => pine(g, x, y, 0.85 + rnd() * 0.35) });
	}
	map.bld.split('z').filter(Boolean).forEach((d, i) => {
		const pts = d.replace('M', '').split('L').map((p) => p.split(' ').map(Number));
		things.push({ x: 0, y: Math.max(...pts.map((p) => p[1])), go: () => house(g, pts, i) });
	});
	things.sort((a, b) => a.y - b.y).forEach((t) => t.go());
	flat(g);
	for (let i = 0; i < 1500; i++) { // gold dust, thicker towards the edges
		const x = rnd() * W, y = rnd() * H, e = Math.abs(y / H - 0.5) * 2;
		if (rnd() > 0.15 + e * e) continue;
		g.fillStyle = `rgb(${rnd() > 0.5 ? '243 183 0' : '214 146 8'} / ${0.35 + rnd() * 0.5})`;
		const q = 1 + rnd() * 3.4;
		g.save(); g.translate(x, y); g.rotate(rnd() * 3); g.fillRect(0, 0, q, q * (0.5 + rnd() * 0.5)); g.restore();
	}
	return c;
}
/** Banks of mist as painted round old city views: long rounded bars, stacked, edged in ink and covered in gold leaf. */
function clouds(bars, gold, from, to) {
	const cw = (to - from) * W, [c, g] = sheet(cw), T = 46;
	bars = bars.map(([a, b, row]) => [((a - from) * W) / cw, ((b - from) * W) / cw, row]);
	return cloud(c, g, bars, gold, cw, T);
}
function cloud(c, g, bars, gold, W, T) {
	const all = (grow) => { g.beginPath(); for (const [x0, x1, row] of bars) g.roundRect(x0 * W - grow, row * T - T * 0.56 - grow, (x1 - x0) * W + grow * 2, T * 1.12 + grow * 2, T * 0.56 + grow); };
	const [mc, m] = sheet(W);
	g.shadowColor = 'rgb(90 40 5 / .45)'; g.shadowBlur = 20; g.shadowOffsetY = 9;
	all(3.4); g.fillStyle = '#7a3c08'; g.fill('nonzero');
	g.shadowColor = 'transparent';
	all(0); g.fillStyle = '#ffe48e'; g.fill('nonzero');
	all(-3.6); g.fillStyle = '#b87710'; g.fill('nonzero');
	// The leaf itself, lit softly from above within every bar
	m.fillStyle = m.createPattern(gold, 'repeat'); m.fillRect(0, 0, W, H);
	for (const [x0, x1, row] of bars) {
		const y = row * T, gr = m.createLinearGradient(0, y - T * 0.5, 0, y + T * 0.5);
		gr.addColorStop(0, 'rgb(255 246 205 / .42)'); gr.addColorStop(0.45, 'rgb(255 240 190 / 0)'); gr.addColorStop(1, 'rgb(176 98 6 / .26)');
		m.fillStyle = gr; m.beginPath(); m.roundRect(x0 * W, y - T * 0.5, (x1 - x0) * W, T, T * 0.5); m.fill();
	}
	const [kc, k] = sheet(W);
	k.beginPath(); for (const [x0, x1, row] of bars) k.roundRect(x0 * W + 5.4, row * T - T * 0.56 + 5.4, (x1 - x0) * W - 10.8, T * 1.12 - 10.8, T * 0.5);
	k.fill('nonzero'); k.globalCompositeOperation = 'source-in'; k.drawImage(mc, 0, 0);
	g.drawImage(kc, 0, 0);
	return c;
}
/** The tall banner outside a shop: dyed cotton on a bamboo pole. */
async function banner() {
	const w = 440, h = 1640, [c, g] = sheet(w, h), x0 = 46, y0 = 46, cw = w - x0 - 6, ch = h - y0 - 8;
	await document.fonts.load('400 200px "Potta One"', 'アッタヴァル');
	// Loops that hold it to the pole and the crossbar
	const loop = (x, y, a, b) => { const f = g.createLinearGradient(x, y, x + a, y + b); f.addColorStop(0, '#c92f05'); f.addColorStop(0.5, '#ff6a35'); f.addColorStop(1, '#c02c04'); g.fillStyle = f; g.beginPath(); g.roundRect(x, y, a, b, 5); g.fill(); g.strokeStyle = 'rgb(90 16 0 / .4)'; g.lineWidth = 1.5; g.stroke(); };
	for (let i = 0; i < 5; i++) loop(x0 + 20 + i * ((cw - 72) / 4), 4, 32, 60);
	for (let i = 0; i < 12; i++) loop(4, y0 + 34 + i * ((ch - 100) / 11), 60, 32);
	g.save();
	g.beginPath(); g.roundRect(x0, y0, cw, ch, 3); g.clip();
	g.fillStyle = '#f63e02'; g.fillRect(0, 0, w, h);
	// Waves along the foot, left undyed
	const R = 50, base = y0 + ch;
	for (let r = 6; r >= 0; r--) for (let q = -1; q < 7; q++) {
		const x = x0 + q * R * 1.6 + (r % 2 ? R * 0.8 : 0), y = base - r * R * 0.52 + 14;
		for (const [k, col] of [[1, '#fff3dc'], [0.86, '#d93300'], [0.62, '#fff3dc'], [0.5, '#d93300'], [0.26, '#fff3dc']]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, R * 0.82 * k, 0, 7); g.fill(); }
	}
	g.fillStyle = '#fff3dc'; g.textAlign = 'center'; g.textBaseline = 'middle';
	const T = [...'アッタヴァル'], small = 'ッァ', top = y0 + 74, room = base - 250 - top, unit = room / T.reduce((a, t) => a + (small.includes(t) ? 0.72 : 1), 0);
	let y = top;
	for (const t of T) {
		const sm = small.includes(t), u = unit * (sm ? 0.72 : 1);
		g.save(); g.translate(x0 + cw / 2 + (sm ? 26 : 0), y + u / 2); g.scale(1.14, 1); g.font = `400 ${unit * (sm ? 0.78 : 1.12)}px "Potta One"`; g.fillText(t, 0, 0); g.restore();
		y += u;
	}
	// Threads, and the slack folds a hanging cloth falls into
	for (let i = 0; i < w; i += 2) { g.fillStyle = `rgb(${rnd() > 0.5 ? '255 230 200' : '90 14 0'} / ${rnd() * 0.075})`; g.fillRect(i, 0, 1, h); }
	for (let i = 0; i < h; i += 2) { g.fillStyle = `rgb(${rnd() > 0.5 ? '255 230 200' : '90 14 0'} / ${rnd() * 0.075})`; g.fillRect(0, i, w, 1); }
	const im = g.getImageData(0, 0, w, h), d = im.data;
	for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
		const u = (i - x0) / cw, v = j / h, f = Math.sin(u * 7.2 + v * 2.6 + Math.sin(v * 5) * 0.9) * 0.5 + Math.sin(u * 13 - v * 6) * 0.22, hem = Math.min(1, Math.min(i - x0, w - 6 - i, base - j) / 9);
		const l = 1 + f * 0.115 * (0.35 + v) - (hem < 1 ? 0.10 : 0) - 0.05 * Math.exp(-u * 9), o = (j * w + i) * 4;
		d[o] = Math.min(255, d[o] * l); d[o + 1] = Math.min(255, d[o + 1] * (1 + (l - 1) * 1.35)); d[o + 2] = Math.min(255, d[o + 2] * (1 + (l - 1) * 1.35));
	}
	g.restore();
	// Put back only inside the cloth, so the loops keep their own shading
	const [t, tg] = sheet(w, h); tg.putImageData(im, 0, 0);
	g.save(); g.beginPath(); g.roundRect(x0, y0, cw, ch, 3); g.clip(); g.drawImage(t, 0, 0); g.restore();
	return c;
}
// Every bar: from, to (parts of the width) and which row it lies in. Rows are 46 px tall, about 29 to a screen.
const LEFT = [[-1, 0.36, 0], [-1, 0.45, 1], [-1, 0.27, 2], [-1, 0.17, 3], [-1, 0.08, 4], [-1, 0.09, 20], [-1, 0.155, 21], [-1, 0.05, 22], [-1, 0.12, 25], [-1, 0.26, 26], [-1, 0.40, 27], [-1, 0.33, 28], [-1, 0.33, 29]];
const RIGHT = [[0.62, 2, 0], [0.72, 2, 1], [0.66, 2, 2], [0.86, 2, 3], [0.93, 2, 4], [0.92, 2, 12], [0.86, 2, 13], [0.95, 2, 14], [0.9, 2, 24], [0.83, 2, 25], [0.76, 2, 26], [0.8, 2, 27], [0.68, 2, 28], [0.68, 2, 29]];
// Out of sight until the screen opens: these are the banks that lie over the middle at first.
const MID = [...Array(17)].map((_, i) => [0.05 + Math.abs(Math.sin(i * 2.3)) * 0.13, i + 4]);
LEFT.push(...MID.map(([d, row]) => [-1, -d, row]));
RIGHT.push(...MID.map(([d, row]) => [1 + d, 2, row + 1]));
const half = (c) => { const [d, g] = sheet(c.width * 0.72, c.height * 0.72); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, d.width, d.height); return d; };
window.bakeVisit = async () => {
	const gold = leaf();
	return [await keep('byobu', streets(), 0.8), await keep('byobu-l', half(clouds(LEFT, gold, -0.72, 0.5))), await keep('byobu-r', half(clouds(RIGHT, gold, 0.55, 1.72))), await keep('nobori', await banner())];
};
