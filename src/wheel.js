/**
 * Photographs of the turning table (gl/serve.js), one for each word. They stand in until the real one is ready, and
 * wherever there is no 3D. `at` counts words; whole numbers bring one to rest in front.
 */
/** How much of the scene fits in the height of the picture: the live table and its photographs must agree on this. */
export const reach = (asp) => {
	const k = Math.min(1, Math.max(0, (asp - 0.85) / 0.25));
	return Math.max((asp > 1.25 ? 10.6 : 8.1 + 2.2 * k) / asp, 7.9);
};
export const SHOT = 1.3; // width over height of each photograph

export function wheel(root) {
	const shots = [...root.querySelectorAll('.turns li')];
	let on = -1;
	return {
		n: shots.length,
		resize() {
			const w = root.clientWidth, h = root.clientHeight;
			root.style.setProperty('--th', `${((h * reach(SHOT)) / reach(w / h)).toFixed(1)}px`);
		},
		turn(at) {
			const k = Math.round(at);
			if (k === on) return;
			shots.forEach((el, i) => {
				el.classList.toggle('on', i === k);
				// Only the one on show and its neighbours are fetched, and none at all once the real table is there.
				const img = el.firstElementChild;
				if (!img.src && Math.abs(i - k) < 2 && !root.classList.contains('live')) img.src = img.dataset.src;
			});
			on = k;
		},
	};
}
