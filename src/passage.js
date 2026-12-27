/**
 * The way from one section to the next: the page you are on peels off from a
 * bottom corner and the next one is already lying underneath.
 *
 * Both sections hold still while the scroll turns the page. The browser does that holding by itself, with sticky
 * positions (see lay() below), so a finger never has to wait for this script and nothing can shake: all that is
 * drawn here is the curl on top. The sheet is bent
 * round a cylinder that rolls up the screen, so every outline, highlight and
 * shadow below is worked out from that one shape rather than drawn by eye:
 *   d  how far a point of the page lies past the line where it leaves the table
 *   th how far round the cylinder that point has travelled
 * Up to a quarter turn we still see the printed front; after it, the paper back.
 */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const smooth = (x) => x * x * (3 - 2 * x);
const rgb = (c, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v, 0, 255))).join()},${a})`;
const read = (el) => getComputedStyle(el).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number);
const PAPER = [255, 250, 240], SHADE = [35, 16, 10];
const TURN = Math.PI - 0.24; // the sheet springs open a little instead of lying flat on itself
const LIGHT = [-0.36, 0.93]; // from above the screen, and in front of it

/** Paper in shade turns warm, not grey: blue falls away first. */
const dim = (c, k) => c.map((v, i) => v * k ** [0.82, 1.04, 1.24][i]);

/** Faint fibres, so the back reads as paper and not as a plain fill. */
function fibres() {
	const c = document.createElement('canvas'), g = c.getContext('2d');
	c.width = c.height = 256;
	let s = 7;
	const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
	for (let i = 0; i < 1500; i++) {
		const x = r() * 256, y = r() * 256, a = r() * 6.28, l = 2 + r() * 9;
		g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(96,58,30,.32)';
		g.lineWidth = 0.4 + r() * 0.5;
		g.beginPath();
		g.moveTo(x, y);
		g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
		g.stroke();
	}
	return c;
}

/**
 * Lays the sections in a pile. Each one gets a screen's worth of spare room before it, where it waits underneath the
 * page above, and one after it, where it is held while it is peeled off:
 *   .leaf-in   as tall as both plus the section; overlaps its neighbours by the same amount
 *     .leaf-on   sticks to the top through the first spare screen
 *       section    sticks by its foot through the second
 * The page keeps exactly the length it would have had as plain sections one after another.
 *
 * On phones the section comes in two more boxes. Cutting a shape out of a page on every frame makes the browser sort
 * all its layers again, which a phone cannot do in time. So the outer box is a huge straight-edged window that is
 * turned until its edge lies along the fold, and the inner one turns the section back upright. Both are plain
 * moves, which the graphics chip does on its own.
 */
function lay(sections, light) {
	const wins = [], room = () => Object.assign(document.createElement('div'), { className: 'leaf-room' }), last = sections.length - 1;
	sections.forEach((s, i) => {
		const outer = document.createElement('div'), inner = document.createElement('div');
		outer.className = 'leaf-in';
		inner.className = 'leaf-on';
		outer.style.zIndex = sections.length - i;
		s.before(outer);
		if (light && i < last) {
			const win = document.createElement('div'), up = document.createElement('div');
			win.className = 'leaf-win';
			up.className = 'leaf-up';
			up.append(s);
			win.append(up);
			inner.append(win);
			wins[i] = { win, up };
		} else inner.append(s);
		if (i < last) inner.append(room());
		outer.append(inner);
		if (i) outer.append(room());
	});
	document.documentElement.classList.add('pile');
	return wins;
}

/** arrive(section) runs as a page starts to be uncovered. light: draw for a phone. */
export function passages(sections, arrive, light) {
	const wins = lay(sections, light), tall = [];
	const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
	canvas.className = 'peel';
	canvas.setAttribute('aria-hidden', 'true');
	document.body.append(canvas);
	// Shadows are all blur, so they are drawn at a quarter of the size and scaled up.
	const small = document.createElement('canvas'), q4 = small.getContext('2d'), Q = 0.25;
	const tone = sections.map(read), grain = g.createPattern(fibres(), 'repeat');
	let W = 1, H = 1, dpr = 1, now = -1, drawn = '', top = -1, part = 0;
	const GONE = 'inset(0 0 100%)';

	/** Cuts a polygon at a line; side 1 keeps what lies past it, -1 what lies before. */
	const cut = (poly, at, side) => {
		const out = [];
		poly.forEach((a, i) => {
			const b = poly[(i + 1) % poly.length], u = (a.d - at) * side, v = (b.d - at) * side;
			if (u >= 0) out.push(a);
			if (u >= 0 !== v >= 0) {
				const k = u / (u - v);
				out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, d: at });
			}
		});
		return out;
	};

	/** Lays the edge of a page's window through (x, y) on the screen, hiding everything on the side (nx, ny) points to. */
	const edge = (i, x, y, nx, ny) => {
		const { win, up } = wins[i], M = W + H, dx = (x - W / 2).toFixed(2), dy = (y - H - M).toFixed(2), a = Math.atan2(-nx, ny).toFixed(5);
		win.style.transform = `translate(${dx}px,${dy}px) rotate(${a}rad)`;
		up.style.transform = `rotate(${-a}rad) translate(${-dx}px,${-dy}px)`;
	};

	function turn(i, p, h) {
		const flip = i % 2 === 1, from = sections[i];
		// The corner goes first and the rest of the edge catches up.
		const lean = 0.44 - 0.3 * smooth(clamp(p * 1.25)), nx = Math.sin(lean), ny = Math.cos(lean);
		const r = Math.min(H, W * 1.25) * (0.03 + 0.1 * smooth(clamp(p * 2.4)));
		const T = (W * nx + H * ny) * (1 - p) - 1.3 * r * p, end = TURN * r;
		const eye = 2.7 * Math.max(H, W * 0.6), cx = W / 2, cy = H * 0.42;
		const lift = (d) => {
			if (d <= 0) return [d, 0];
			const th = Math.min(d / r, TURN), over = Math.max(0, d - end);
			return [r * Math.sin(th) + over * Math.cos(TURN), r * (1 - Math.cos(th)) + over * Math.sin(TURN)];
		};
		const place = (q) => {
			const [s, z] = lift(q.d), k = 1 + z / eye, x = q.x + nx * (s - q.d), y = q.y + ny * (s - q.d);
			const X = cx + (x - cx) * k;
			return [flip ? W - X : X, cy + (y - cy) * k];
		};
		const at = (x, y) => ({ x, y, d: x * nx + y * ny - T });
		const page = [at(0, 0), at(W, 0), at(W, H), at(0, H)];
		/** Outline of a stretch of the page, with extra points wherever it bends. */
		const outline = (poly, fine) => {
			const pts = [];
			poly.forEach((a, j) => {
				const b = poly[(j + 1) % poly.length], bends = Math.max(a.d, b.d) > 0 && Math.min(a.d, b.d) < end && Math.abs(a.d - b.d) > 1, n = bends ? fine : 1;
				for (let k = 0; k < n; k++) {
					const t = k / n;
					pts.push(place({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, d: a.d + (b.d - a.d) * t }));
				}
			});
			return pts;
		};
		const half = (Math.PI / 2) * r, front = outline(cut(page, half, -1), 9), back = outline(cut(page, half, 1), light ? 16 : 26);

		if (light) {
			const mx = W / 2, my = (T - mx * nx) / ny;
			edge(i, ...place({ x: mx + nx * half, y: my + ny * half, d: half }), flip ? -nx : nx, ny);
		} else from.style.clipPath = front.length > 2 ? `polygon(${front.map(([x, y]) => `${x.toFixed(1)}px ${(y + h - H).toFixed(1)}px`).join()})` : 'inset(100%)';

		const path = (pts) => {
			g.beginPath();
			pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
			g.closePath();
		};
		/** A gradient that runs across the fold; stops are given as distances along the page. */
		const across = (d0, d1, n, paint) => {
			// Follow the page through the middle of the fold, so the shading sits where the bend is.
			const mx = clamp(W / 2, 0, W), my = (T - mx * nx) / ny, s = (d) => {
				const [x, y] = place({ x: mx + nx * d, y: my + ny * d, d });
				return (flip ? W - x : x) * nx + y * ny;
			};
			const a = s(d0), b = s(d1), px = (v) => { const X = mx + nx * (v - (mx * nx + my * ny)); return [flip ? W - X : X, my + ny * (v - (mx * nx + my * ny))]; };
			const gr = g.createLinearGradient(...px(a), ...px(b));
			for (let j = 0; j <= n; j++) {
				const d = d0 + ((d1 - d0) * j) / n;
				gr.addColorStop(clamp(Math.abs(b - a) < 0.01 ? j / n : (s(d) - a) / (b - a)), paint(d));
			}
			return gr;
		};

		g.setTransform(dpr, 0, 0, dpr, 0, 0);
		g.clearRect(0, 0, W, H);
		const soft = smooth(clamp(p * 9)) * smooth(clamp((1 - p) * 7)), side = flip ? -1 : 1;
		/** Lays down only the shadows of some outlines: the shapes themselves are drawn out of sight, far to the left. */
		const cast = (shapes, layers) => {
			const away = 4 * W;
			q4.clearRect(0, 0, W + 8, H + 8);
			q4.fillStyle = '#000';
			for (const [alpha, blur, off] of layers) {
				q4.shadowColor = rgb(SHADE, alpha * soft);
				q4.shadowBlur = blur * Q;
				q4.shadowOffsetX = (nx * off * side + away) * Q;
				q4.shadowOffsetY = ny * off * Q;
				q4.beginPath();
				for (const pts of shapes) if (pts.length > 2) pts.forEach(([x, y], j) => (j ? q4.lineTo(x - away, y) : q4.moveTo(x - away, y)));
				q4.fill();
			}
			g.drawImage(small, 0, 0, W, H);
		};
		// 1. What the lifted sheet throws on the page below: a wide soft shadow and a tight dark one at the bend.
		cast([front, back], [[0.34, r * 1.7 + 14, r * 0.85], [0.42, r * 0.38 + 4, r * 0.12]]);
		if (front.length > 2) {
			// The real section shows through here, so clear it before shading the part that starts to rise.
			g.globalCompositeOperation = 'destination-out';
			path(front);
			g.fillStyle = '#000';
			g.fill();
			g.globalCompositeOperation = 'source-over';
			g.fillStyle = across(0, half, 8, (d) => {
				const th = d / r, l = -Math.sin(th) * LIGHT[0] + Math.cos(th) * LIGHT[1];
				return rgb(SHADE, 0.5 * clamp(0.93 - l) * soft);
			});
			g.fill();
		}
		if (back.length > 2) {
			const base = mix(PAPER, tone[i], 0.16), glow = tone[i + 1], far = Math.max(end + 1, ...page.map((q) => q.d));
			if (front.length > 2) {
				// 2. The curl's own shadow, on the page it is still attached to.
				g.save();
				path(front);
				g.clip();
				cast([back], [[0.3, r * 1.7 + 14, r * 0.08], [0.3, r * 0.35 + 3, r * 0.08]]);
				g.restore();
			}
			// 3. The paper back, lit as a cylinder, warmed by the page it hangs over.
			const paint = (d) => {
				const th = Math.min(d / r, TURN), l = Math.max(0, Math.sin(th) * LIGHT[0] - Math.cos(th) * LIGHT[1]);
				// A soft window of light along the shoulder of the roll, falling away on both sides of it.
				const sheen = Math.exp(-(((th - 2.36) / 0.3) ** 2)) * 0.2, open = clamp((d - end) / (H * 0.7));
				const edge = clamp(1 - (th - Math.PI / 2) / 0.95), dip = Math.exp(-(((d - end) / (r * 0.9)) ** 2)) * 0.06;
				return rgb(dim(mix(base, glow, 0.4 * edge * edge), 0.6 + 0.4 * l + sheen - dip + 0.08 * open));
			};
			path(back);
			// Two runs: fine steps round the bend, then the open flap in one go.
			g.save();
			g.clip();
			g.fillStyle = paint(end);
			g.fillRect(0, 0, W, H);
			g.fillStyle = across(end, far, 10, paint);
			g.fillRect(0, 0, W, H);
			const bend = across(half, end, 18, paint);
			g.beginPath();
			const [ex, ey] = [T + lift(end)[0], T + r * 3];
			const band = (v, w) => { const X = nx * v - ny * w, Y = ny * v + nx * w; return [flip ? W - X : X, Y]; };
			const k = 1 + lift(end)[1] / eye, kv = (v) => (cx * nx + cy * ny) + (v - (cx * nx + cy * ny)) * k;
			[[kv(ex), -4 * W], [kv(ex), 4 * W], [ey, 4 * W], [ey, -4 * W]].forEach((q, j) => (j ? g.lineTo(...band(...q)) : g.moveTo(...band(...q))));
			g.closePath();
			g.fillStyle = bend;
			g.fill();
			g.globalAlpha = 0.1;
			g.fillStyle = grain;
			g.translate(flip ? T * nx : -T * nx, -T * ny);
			g.fillRect(-3 * W, -3 * H, 7 * W, 7 * H);
			g.restore();
			g.globalAlpha = 1;
			path(back);
			g.strokeStyle = 'rgba(255,255,255,.55)';
			g.lineWidth = 1;
			g.stroke();
		}
	}
	/** Pages already turned are cut away to nothing; everything from `k` on lies whole. */
	const rest = (k) => sections.forEach((s, j) => {
		const v = j < k ? GONE : '';
		if (!light) s.style.clipPath !== v && (s.style.clipPath = v);
		else if (wins[j]) j < k ? edge(j, W / 2, H - tall[j] - 9, 0, 1) : (wins[j].win.style.transform = wins[j].up.style.transform = 'none');
		s.classList.toggle('past', j < k);
	});

	return {
		/** Draws one turn unseen, so the first real one has nothing left to prepare. */
		prime() {
			turn(0, 0.35, H);
			rest(0);
		},
		resize(w, h) {
			W = w;
			H = h;
			dpr = Math.min(devicePixelRatio || 1, light ? 1.2 : 1.5);
			drawn = '';
			top = -1;
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
			small.width = Math.ceil(w * Q);
			small.height = Math.ceil(h * Q);
			q4.setTransform(Q, 0, 0, Q, 0, 0);
			canvas.style.width = `${w}px`;
			canvas.style.height = `${h}px`;
		},
		/** Where each page is held while it turns: by its foot. */
		hold(i, h) {
			const w = wins[i], M = W + H;
			tall[i] = h;
			if (!w) return void (sections[i].style.top = `${H - h}px`);
			w.win.style.top = `${H - h - M}px`;
			w.win.style.margin = `${-M}px`;
			w.win.style.padding = `${M}px`;
			w.up.style.transformOrigin = `50% calc(100% + ${M}px)`;
		},
		/** The section being read, and the one being uncovered beneath it (-1 when none is). */
		get on() { return top; },
		get next() { return now < 0 ? -1 : now + 1; },
		/** How far that turn has got, 0 to 1. */
		get part() { return part; },
		/** y: scroll position; box(el): where a section sits, { top, h }. True while a page is turning. */
		update(y, box) {
			let i = -1, p = 0, t = 0;
			for (let k = 1; k < sections.length; k++) {
				const q = (y + H - box(sections[k]).top) / H;
				if (q >= 0.9995) t = k;
				else if (q > 0.0005) (i = k - 1), (p = q);
			}
			part = p;
			if (i !== now || t !== top) {
				if (i !== now) canvas.style.visibility = i < 0 ? 'hidden' : 'visible';
				now = i;
				top = t;
				rest(t);
				if (i >= 0) arrive(sections[i + 1]);
			}
			// Nothing is redrawn while the finger rests.
			if (i >= 0 && drawn !== (drawn = `${i}/${p.toFixed(4)}`)) turn(i, p, box(sections[i]).h);
			return i >= 0;
		},
	};
}
