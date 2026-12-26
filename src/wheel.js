/**
 * Eight plates on a big round table, half of it out of sight. The plate nearest the words is the one being talked about.
 * `at` counts plates; whole numbers bring one to rest in front.
 */
const smooth = (x) => x * x * (3 - 2 * x);

export function wheel(root) {
	const plates = [...root.querySelectorAll('.plate')], n = plates.length;
	let R = 0, from = 180, cx = 0, cy = 0, was = NaN;
	return {
		n,
		/** Wide screens hang the table off the right edge, tall ones off the bottom. */
		resize(tall) {
			const w = root.clientWidth, h = root.clientHeight;
			R = tall ? Math.min(w * 0.72, h * 0.66) : Math.min(w * 0.66, h * 0.62);
			from = tall ? -90 : 180;
			cx = tall ? w / 2 : w;
			cy = tall ? R * 1.46 : h / 2;
			root.style.setProperty('--r', `${R}px`);
			root.style.setProperty('--cx', `${cx}px`);
			root.style.setProperty('--cy', `${cy}px`);
			was = NaN;
		},
		turn(at) {
			if (Math.abs(at - was) < 0.0004) return;
			was = at;
			plates.forEach((el, i) => {
				const u = ((((i - at) % n) + n * 1.5) % n) - n / 2, near = smooth(Math.max(0, 1 - Math.abs(u)));
				const a = ((from + (from === 180 ? -u : u) * 45) * Math.PI) / 180;
				el.style.transform = `translate(-50%,-50%) translate(${(cx + Math.cos(a) * R).toFixed(1)}px,${(cy + Math.sin(a) * R).toFixed(1)}px) rotate(${(u * (from === 180 ? -45 : 45)).toFixed(2)}deg) scale(${(0.6 + 0.4 * near).toFixed(4)})`;
				el.style.visibility = Math.abs(u) > 2.6 ? 'hidden' : '';
			});
		},
	};
}
