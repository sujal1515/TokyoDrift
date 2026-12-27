/**
 * The curtain across a Japanese shop door: four cloths on a rod, one character on each.
 * Every cloth is drawn in narrow upright strips. Gathering it packs the same cloth into less width,
 * so the folds get tighter and deeper exactly as they would by hand.
 */
const TAU = Math.PI * 2, FOLDS = 2.5;

export function noren(canvas, light) {
	const STRIPS = light ? 28 : 44;
	const g = canvas.getContext('2d'), kana = [...canvas.dataset.kana];
	let W = 0, H = 0, dpr = 1, cloth = [], wind = 0, last = 0, clear = false;

	function weave(ch, w, h) {
		const c = document.createElement('canvas'), q = c.getContext('2d');
		c.width = Math.max(2, Math.round(w));
		c.height = Math.max(2, Math.round(h));
		q.fillStyle = '#f03c04';
		q.fillRect(0, 0, c.width, c.height);
		// Slub cotton: uneven threads both ways.
		for (let i = 0; i < c.width * 1.1; i++) {
			q.fillStyle = Math.random() > 0.5 ? 'rgba(255,190,120,.045)' : 'rgba(70,12,0,.05)';
			q.fillRect(Math.random() * c.width, Math.random() * c.height, 1 + Math.random(), c.height * (0.1 + Math.random() * 0.5));
			q.fillRect(Math.random() * c.width, Math.random() * c.height, c.width * (0.1 + Math.random() * 0.5), 1);
		}
		q.fillStyle = '#fff3dc';
		q.textAlign = 'center';
		q.textBaseline = 'middle';
		q.font = `400 ${Math.min(c.width * 0.72, c.height * 0.36)}px "Potta One"`;
		q.fillText(ch, c.width / 2, c.height * 0.5);
		q.fillStyle = 'rgba(70,14,0,.2)';
		q.fillRect(0, c.height - 14 * dpr, c.width, 1.5 * dpr);
		return c;
	}

	return {
		resize() {
			W = canvas.clientWidth;
			H = canvas.clientHeight;
			dpr = Math.min(devicePixelRatio || 1, light ? 1.2 : 1.5);
			canvas.width = Math.round(W * dpr);
			canvas.height = Math.round(H * dpr);
			cloth = kana.map((ch) => weave(ch, (W / kana.length) * dpr, H * 0.86 * dpr));
			clear = false;
		},
		/** open runs 0 to 1, t is in seconds, mx is the pointer from -1 to 1. */
		draw(open, t, mx) {
			if (open >= 0.999) {
				if (!clear) g.clearRect(0, 0, canvas.width, canvas.height);
				return void (clear = true);
			}
			clear = false;
			wind += (Math.min(1, Math.abs(mx - last) * 14) - wind) * 0.05;
			last = mx;
			g.setTransform(dpr, 0, 0, dpr, 0, 0);
			g.clearRect(0, 0, W, H);
			const n = kana.length, full = W / n, rod = Math.max(12, H * 0.022), up = -open * open * rod * 2.4;
			const near = ((mx + 1) / 2) * n;
			for (let i = 0; i < n; i++) {
				const left = i < n / 2, rank = left ? i : n - 1 - i, tight = 1 - 0.8 * open;
				const width = full * tight * (open ? 1 : 0.992), slide = open ** 1.6 * full * n * 0.24;
				const x0 = left ? rank * full * tight - slide : W - (rank + 1) * full * tight + slide;
				const deep = 0.34 + open * 0.85 + wind * 0.25, push = Math.exp(-((near - i - 0.5) ** 2)) * (0.35 + wind);
				const px = [], z = [];
				for (let s = 0; s <= STRIPS; s++) {
					const u = s / STRIPS, a = u * TAU * FOLDS + i * 1.7 + Math.sin(t * 0.7 + i) * 0.35;
					z.push(Math.sin(a) * deep);
					px.push(x0 + width * u + Math.cos(a) * deep * width * 0.022);
				}
				const sw = cloth[i].width / STRIPS;
				for (let s = 0; s < STRIPS; s++) {
					const u = (s + 0.5) / STRIPS, x = px[s], w = Math.max(0.6, px[s + 1] - px[s]) + 0.7;
					const sway = Math.sin(t * 1.1 + i * 0.9 + u * 2.2) * H * 0.006 + push * H * 0.012 * Math.sin(t * 2.3 + u * 3);
					const h = H * (0.86 + z[s] * 0.008) + sway - rod * 0.5;
					g.drawImage(cloth[i], s * sw, 0, sw, cloth[i].height, x, rod * 0.5 + up, w, h);
					// Slopes that face the lamp are lighter; the far side of each fold falls into shade.
					const f = (z[s + 1] - z[s]) * STRIPS * 0.05;
					g.fillStyle = f > 0 ? `rgba(255,214,150,${Math.min(0.24, f * 0.26)})` : `rgba(48,8,0,${Math.min(0.5, -f * 0.44)})`;
					g.fillRect(x, rod * 0.5 + up, w, h);
				}
			}
			const gr = g.createLinearGradient(0, up, 0, up + rod);
			gr.addColorStop(0, '#4a2413');
			gr.addColorStop(0.35, '#a8683a');
			gr.addColorStop(1, '#2f140a');
			g.fillStyle = gr;
			g.fillRect(0, up, W, rod);
			const sh = g.createLinearGradient(0, up + rod, 0, up + rod * 3);
			sh.addColorStop(0, 'rgba(35,8,0,.4)');
			sh.addColorStop(1, 'rgba(35,8,0,0)');
			g.fillStyle = sh;
			if (open < 0.05) g.fillRect(0, up + rod, W, rod * 2);
		},
	};
}
