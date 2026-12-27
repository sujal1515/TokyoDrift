/**
 * The way here, painted on a six-fold screen (byobu) with gold clouds, after the old screens that showed a whole city
 * from above. It stands folded shut, opens as you arrive, and the clouds part over the street the restaurant is on.
 * The pictures are painted by tools/visit.js; VIEW there must match MAP here.
 */
const MAP = [0, 37.5, 1000, 700], N = 6, SHUT = 82, OPEN = 17, RAD = Math.PI / 180;
// Which stretch of the map each bank of cloud was painted over
const BANK = { l: [-720, 500], r: [550, 1720] };
const PLACES = [['Wenlock Hospital', 273, 136], ['Kushe School', 420, 456], ['St Mary’s School', 770, 204, 1], ['Chakrapani Temple', 655, 568], ['Manipal Dental College', 560, 662, 1]];

export function byobu(host, link, calm) {
	host.innerHTML = `<i class="floor"></i><div class="screen">${[...Array(N)].map(() => '<div class="fold"><i class="land"></i><i class="bank l"></i><i class="bank r"></i></div>').join('')}</div>`
		+ PLACES.map(([n, x, y, far], i) => `<span class="slip-tag${far ? ' far' : ''}" data-x="${x}" data-y="${y}" style="--i:${i}">${n}</span>`).join('') + link;
	const folds = [...host.querySelectorAll('.fold')], marks = [...host.querySelectorAll('[data-x]')];
	let w = 0, wide = 1000, state = 0;
	/** Where fold i stands when every hinge is bent by `a` degrees. */
	const pose = (i, a) => `translate3d(${((i - N / 2) * w * Math.cos(a * RAD)).toFixed(2)}px,0,${i % 2 ? (-w * Math.sin(a * RAD)).toFixed(2) : 0}px) rotateY(${i % 2 ? -a : a}deg)`;
	return {
		get state() { return state; },
		fit() {
			const W = host.clientWidth, H = host.clientHeight;
			w = W / (N * Math.cos(OPEN * RAD)) + 0.3;
			// A narrow screen shows less of the town rather than a smaller one.
			wide = (W / H) * MAP[3];
			const x0 = 500 - wide / 2, at = (el, i, a, b) => ((el.style.left = `${(((a - x0) / wide) * N - i) * 100}%`), (el.style.width = `${((b - a) / wide) * N * 100}%`));
			folds.forEach((f, i) => {
				f.style.width = `${w + 1}px`; // laps under its neighbour, so no light shows at the hinge
				f.style.transform = pose(i, OPEN);
				at(f.children[0], i, 0, 1000);
				at(f.children[1], i, ...BANK.l);
				at(f.children[2], i, ...BANK.r);
			});
			marks.forEach((m) => ((m.style.left = `${((m.dataset.x - x0) / wide) * 100}%`), (m.style.top = `${((m.dataset.y - MAP[1]) / MAP[3]) * 100}%`)));
		},
		/** Fetches the pictures, some time before they are needed. */
		async load() {
			await (this.got ??= Promise.all(['byobu', 'byobu-l', 'byobu-r', 'nobori'].map((n) => { const i = new Image(); i.src = `/stills/${n}.webp`; return i.decode().catch(() => {}); })));
			host.classList.add('painted');
		},
		async open() {
			if (state) return;
			state = 1;
			await this.load();
			host.classList.add('up');
			if (calm) return void host.classList.add('part');
			folds.forEach((f, i) => f.animate([...Array(25)].map((_, k) => {
				const x = k / 24, e = 1 - (1 - x) ** 3.2 * Math.cos(x * 3.4); // swings a touch too far and settles
				return { transform: pose(i, SHUT + (OPEN - SHUT) * e) };
			}), { duration: 1500, fill: 'backwards' }));
			setTimeout(() => host.classList.add('part'), 650);
		},
	};
}
