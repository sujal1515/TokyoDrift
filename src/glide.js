/**
 * Scrolling on phones and tablets belongs to the browser: it answers the finger on its own thread, whatever this page
 * is busy with. This only adds what the buttons need, a glide to a place, and lets go the moment a finger lands.
 * Same small set of methods as Lenis, which looks after mouse wheels.
 */
export function glide() {
	const root = document.documentElement, ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
	let job = null, last = scrollY, then = 0;
	root.classList.add('lenis');
	addEventListener('touchstart', () => job?.free && (job = null), { passive: true });
	addEventListener('wheel', () => (job = null), { passive: true });
	return {
		velocity: 0,
		raf(now) {
			const y = scrollY, dt = Math.min(50, now - then);
			this.velocity = y - last;
			last = y;
			then = now;
			if (!job) return;
			if (job.lerp) {
				job.at += (job.to - job.at) * (1 - (1 - job.lerp) ** (dt / 16.7));
				if (Math.abs(job.to - job.at) < 0.5) job.at = job.to;
			} else {
				job.start ??= now;
				job.at = job.from + (job.to - job.from) * ease(Math.min(1, (now - job.start) / job.ms));
			}
			scrollTo(0, job.at);
			if (job.at === job.to) job = null;
		},
		scrollTo(to, { duration = 1.2, lerp = 0, immediate = false } = {}) {
			to = Math.max(0, Math.min(to, root.scrollHeight - innerHeight));
			if (immediate || (!lerp && !duration)) return void ((job = null), scrollTo(0, to));
			// A drag keeps steering the same glide; `free` ones give way to a new touch.
			job = { to, lerp, from: scrollY, at: job?.lerp ? job.at : scrollY, ms: duration * 1000, free: !lerp };
		},
		stop: () => root.classList.add('lenis-stopped'),
		start: () => root.classList.remove('lenis-stopped'),
	};
}
