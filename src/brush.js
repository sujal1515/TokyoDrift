/**
 * The thin red borders, drawn as if by hand: a writing brush comes down where the section's sign (or the gate) breaks
 * the line, goes once round the page, slowing into every corner, and lifts off where it began.
 * Each side is a plain bar that is stretched, and the brush is only moved, so the graphics chip does all of it and a
 * page can be turned or scrolled at the same time.
 */
const EASE = 'cubic-bezier(0.45, 0.05, 0.32, 1)', THICK = 3;
const BRUSH = `<svg viewBox="0 0 112 160" aria-hidden="true"><defs>
<linearGradient id="fude-a" x1="0" x2="1"><stop offset="0" stop-color="#8a5a24"/><stop offset=".28" stop-color="#e9c07a"/><stop offset=".5" stop-color="#d8a659"/><stop offset="1" stop-color="#7a4a1a"/></linearGradient>
<linearGradient id="fude-b" x1="0" x2="0" y1="1" y2="0"><stop offset="0" stop-color="#a81f35"/><stop offset=".52" stop-color="#c92f45"/><stop offset=".74" stop-color="#e8cfae"/><stop offset="1" stop-color="#fff4df"/></linearGradient></defs>
<path fill="#23100a" opacity=".13" d="M8 153 62 116l52-28v9l-48 27z"/>
<g transform="translate(8 152) rotate(34)"><path fill="url(#fude-b)" d="M0 0C-1-9-7.500-15-6.500-27-6-33-5-36-4.600-38h9.200C5-36 6-33 6.500-27 7.500-15 2-9 0 0z"/>
<path fill="none" stroke="#7d1626" stroke-opacity=".35" stroke-width=".7" d="M-2.500-12c-2-6-2-12-1-20M1-10c0-8 1-14 .5-22M3.500-14c1-6 1-10 .6-17"/>
<path fill="#23100a" d="M-5-37H5v8.500c-3 1.600-7 1.600-10 0z" transform="translate(0 -8)"/><path fill="#d79a2b" d="M-5-41.500H5v2H-5z"/>
<path fill="url(#fude-a)" d="M-4.300-45h8.600l-.5-96h-7.600z"/><path stroke="#6d4116" stroke-width="1" stroke-opacity=".6" d="M-4.200-74h8.400M-4-108H4"/>
<path fill="#23100a" d="M-4-141h8v5h-8z"/><path fill="none" stroke="#c92f45" stroke-width="1.500" d="M0-141c-5-6-3-12 0-12s5 6 0 12"/></g></svg>`;

/** line: the .redline element; gap(): where the line is broken at the top, [from, to] in px along it. */
export function brush(line, gap, calm) {
	line.innerHTML = '<i class="e-t"></i><i class="e-r"></i><i class="e-b"></i><i class="e-l"></i><i class="e-u"></i>';
	const [t, r, b, l, u] = line.children, pen = document.createElement('div');
	pen.className = 'fude';
	pen.innerHTML = BRUSH;
	line.parentElement.append(pen);
	let running = [], cut = [0, 0];
	const stop = () => (running.forEach((a) => a.cancel()), (running = []));
	return {
		drawn: false,
		/** After a change of size: the sides stretch by themselves, only the break has to be placed again. */
		fit() {
			cut = gap();
			t.style.left = `${cut[1]}px`;
			u.style.width = `${Math.max(0, cut[0])}px`;
			if (this.drawn) stop();
		},
		draw(delay = 0) {
			this.drawn = true;
			line.classList.add('on');
			if (calm) return;
			stop();
			const W = line.offsetWidth, H = line.offsetHeight, X = line.offsetLeft, Y = line.offsetTop, h = THICK / 2, [a, z] = cut;
			// On a phone the hand turns over along the right-hand side, or the brush would be off the screen.
			const tip = W < 760 ? -58 : 5;
			// Where the brush goes, which side that draws, and how the hand leans on it
			const path = [[z, h, null, 0], [W - h, h, [t, 'scaleX', '0 50%'], tip], [W - h, H - h, [r, 'scaleY', '50% 0'], tip - 6], [h, H - h, [b, 'scaleX', '100% 50%'], -4], [h, h, [l, 'scaleY', '50% 100%'], 7], [Math.max(h, a), h, [u, 'scaleX', '0 50%'], 0]];
			const long = path.map((p, i) => (i ? Math.sqrt(Math.abs(p[0] - path[i - 1][0]) + Math.abs(p[1] - path[i - 1][1])) : 0)), sum = long.reduce((x, y) => x + y);
			const T = W > 760 ? 2300 : 1900, DOWN = 260, UP = 320, REST = 40, keys = [], end = DOWN + T + REST * 4 + UP;
			const key = (ms, x, y, lean, more) => keys.push({ offset: Math.min(1, ms / end), transform: `translate(${(X + x).toFixed(1)}px,${(Y + y).toFixed(1)}px) rotate(${lean}deg)`, ...more });
			let now = DOWN;
			key(0, path[0][0] + 26, path[0][1] - 34, 12, { opacity: 0, easing: 'ease-out' });
			key(now, ...path[0].slice(0, 2), 0, { opacity: 1, easing: EASE });
			path.slice(1).forEach(([x, y, [el, how, at], lean], i) => {
				const ms = (long[i + 1] / sum) * T;
				el.style.transformOrigin = at;
				running.push(el.animate([{ transform: `${how}(0)` }, { transform: `${how}(1)` }], { duration: ms, delay: delay + now, easing: EASE, fill: 'backwards' }));
				now += ms;
				key(now, x, y, lean, { opacity: 1 });
				if (i < 4) key((now += REST), x, y, lean, { opacity: 1, easing: EASE });
			});
			key(end, path[5][0] + 30, path[5][1] - 44, 16, { opacity: 0 });
			running.push(pen.animate(keys, { duration: end, delay }));
		},
		clear() {
			this.drawn = false;
			stop();
			line.classList.remove('on');
		},
	};
}
