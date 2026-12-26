/**
 * Where the loose ingredients float. Each side of the bowl has its own slow loop,
 * pieces are spaced along it by their real size, and a small solver keeps every
 * piece clear of its neighbours, the bowl, the noodles and the chopsticks.
 * Works in the picture plane, so nothing overlaps on screen either.
 */
export const GAP = 0.09;

/** Points on an ellipse, evenly spaced along its edge. */
function rim(cx, cy, rx, ry, n = 160) {
	const p = [], len = [0];
	for (let i = 0; i <= n; i++) {
		const a = (i / n) * Math.PI * 2;
		p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
		if (i) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
	}
	const L = len[n];
	return {
		L,
		at(s) {
			s = ((s % L) + L) % L;
			let i = 1;
			while (len[i] < s) i++;
			const k = (s - len[i - 1]) / (len[i] - len[i - 1] || 1);
			return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k];
		},
	};
}

export class Floaters {
	/** items: [{ r, side }] with side -1 or 1; r is the radius that contains the piece at any angle. */
	constructor(items) {
		this.items = items.map((it) => ({ ...it, x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0, cx: 0, cy: 0, on: false }));
		this.drift = 0;
		this.key = '';
	}
	/** view: { w, h: half sizes; mid; top, bottom: usable band; port } */
	layout(v) {
		const key = [v.w, v.top, v.bottom, v.port].map((n) => (+n).toFixed(2)).join();
		if (key === this.key) return;
		this.key = key;
		this.view = v;
		const cy = (v.top + v.bottom) / 2, big = 0.5, inner = 1.75;
		const ry = Math.max(0.3, (v.top - v.bottom) / 2 - big);
		this.scale = v.port ? 0.74 : 1;
		const loops = v.port
			? [{ side: 0, path: rim(0, cy, Math.max(0.4, v.w - 0.48), ry + 0.1), dir: 1 }]
			: [-1, 1].map((side) => {
				const rx = Math.max(0.12, (v.w - 0.15 - inner) / 2 - big);
				return { side, path: rim(side * (inner + big + rx), cy, rx, ry), dir: side };
			});
		this.items.forEach((f) => (f.on = false));
		for (const l of loops) {
			let used = 0;
			const mine = [];
			for (const f of this.items) {
				if (l.side && f.side !== l.side) continue;
				const need = 2 * f.r * this.scale + GAP * 2.4;
				if (used + need > l.path.L || mine.length >= (v.port ? 6 : 7)) continue;
				used += need;
				mine.push(f);
			}
			const spare = (l.path.L - used) / Math.max(1, mine.length);
			let s = 0;
			for (const f of mine) {
				const need = 2 * f.r * this.scale + GAP * 2.4 + spare;
				Object.assign(f, { on: true, s: s + need / 2, loop: l });
				s += need;
			}
		}
		this.live = this.items.filter((f) => f.on);
	}
	/** keep: capsules nothing may enter, { ax, ay, bx, by, r } */
	step(dt, t, keep, push) {
		const v = this.view, L = this.live, g = GAP;
		this.drift += dt * 0.085;
		for (const f of L) {
			const [bx, by] = f.loop.path.at(f.s + this.drift * f.loop.dir);
			f.R = f.r * this.scale;
			if (push) {
				const dx = f.x - push.x, dy = f.y - push.y, d = Math.hypot(dx, dy) || 1;
				if (d < 1.15) {
					const k = ((1.15 - d) * 22 * dt) / d;
					f.vx += dx * k;
					f.vy += dy * k;
				}
			}
			f.vx = (f.vx - f.ox * 5 * dt) * Math.exp(-1.9 * dt);
			f.vy = (f.vy - f.oy * 5 * dt) * Math.exp(-1.9 * dt);
			f.ox += f.vx * dt;
			f.oy += f.vy * dt;
			f.tx = bx + f.ox;
			f.ty = by + f.oy + Math.sin(t * 0.7 + f.s * 3) * 0.04;
			f.x = f.tx + f.cx;
			f.y = f.ty + f.cy;
		}
		for (let n = 0; n < 24; n++) {
			let worst = 0;
			for (let i = 0; i < L.length; i++)
				for (let j = i + 1; j < L.length; j++) {
					const a = L[i], b = L[j];
					let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
					const over = a.R + b.R + g - d;
					if (over <= 0) continue;
					if (d < 1e-4) (dx = 1), (dy = 0), (d = 1);
					worst = Math.max(worst, over);
					const k = (over * 0.5) / d;
					a.x -= dx * k; a.y -= dy * k;
					b.x += dx * k; b.y += dy * k;
				}
			for (const f of L) {
				f.y = Math.min(v.top - f.R, Math.max(v.bottom + f.R, f.y));
				f.x = Math.min(v.w - f.R * 0.8, Math.max(-v.w + f.R * 0.8, f.x));
				for (const c of keep) {
					const ex = c.bx - c.ax, ey = c.by - c.ay, q = Math.min(1, Math.max(0, ((f.x - c.ax) * ex + (f.y - c.ay) * ey) / (ex * ex + ey * ey || 1)));
					let dx = f.x - c.ax - ex * q, dy = f.y - c.ay - ey * q, d = Math.hypot(dx, dy);
					const over = f.R + c.r + g * 0.6 - d;
					if (over <= 0) continue;
					if (d < 1e-4) (dx = f.side || 1), (dy = 0), (d = 1);
					worst = Math.max(worst, over);
					f.x += (dx / d) * over;
					f.y += (dy / d) * over;
				}
			}
			if (worst < 0.004) break;
		}
		const ease = Math.exp(-1.6 * dt);
		for (const f of L) {
			f.cx = (f.x - f.tx) * ease;
			f.cy = (f.y - f.ty) * ease;
		}
	}
}

/** The solid parts of the picture. hand is where the noodles meet the chopsticks. */
export function solids(hand) {
	return [
		{ ax: -0.72, ay: 0.55, bx: 0.72, by: 0.55, r: 0.86 }, // bowl, with what stands in it
		{ ax: 0, ay: 1, bx: hand.x, by: hand.y, r: 0.5 }, // lifted noodles
		{ ax: hand.x - 0.74, ay: hand.y - 0.15, bx: hand.x + 2.9, by: hand.y + 0.62, r: 0.13 }, // chopsticks
	];
}
