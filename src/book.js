/**
 * A menu book standing on its spine. Its leaves fan out all the way round it, and the two nearest the reader lie open.
 * `at` counts openings: 0 shows the first pair of pages, 1 the second, and halfway between them a page is standing up.
 * `flat` presses the open pair out to be read (1), or lets every leaf spring apart (0).
 */
const smooth = (x) => x * x * (3 - 2 * x);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const READ = 82; // degrees from the reader's eye line to an open page; 90 would be dead flat

/** Pages rest for part of the way and turn during the rest of it. */
export const rest = (q) => Math.floor(q) + smooth(clamp((q - Math.floor(q) - 0.24) / 0.52));

/** light: for phones, where repainting every page's gloss on every frame would cost more than the turn itself. */
export function book(root, light) {
	const leaves = [...root.querySelectorAll('.leaf')], n = leaves.length, gloss = leaves.map((l) => [...l.querySelectorAll('.face > i')]);
	let was = '';
	return {
		n,
		turn(at, flat = 1) {
			const now = `${at.toFixed(4)}/${flat.toFixed(3)}`;
			if (now === was) return;
			was = now;
			leaves.forEach((el, i) => {
				// How many leaves away from the one pointing straight at the reader, going round either way.
				const u = ((((i - at - 0.5) % n) + n * 1.5) % n) - n / 2, d = Math.abs(u), k = d / (n / 2);
				const open = 180 * k ** 0.78, read = d < 0.5 ? READ * d * 2 : READ + (180 - READ) * ((d - 0.5) / (n / 2 - 0.5)) ** 1.5;
				const phi = open + (read - open) * flat, a = Math.sign(u || 1) * phi - 90;
				// Set on the very things that move: a variable on the leaf would be handed down to every dish printed on it.
				el.style.transform = `rotateY(${a.toFixed(2)}deg)`;
				// Pages behind the open pair cannot be seen at all once it lies flat.
				const hid = flat > 0.97 && d > 1.6;
				if (hid !== el.hid) el.style.visibility = (el.hid = hid) ? 'hidden' : '';
				if (hid) return;
				const s = phi < 66 ? ((66 - phi) / 66) * 0.5 : clamp((phi - 90) / 50) * 0.9;
				const dark = light ? (Math.round(s * 8) / 8).toFixed(3) : s.toFixed(3);
				if (dark !== el.dark) for (const g of gloss[i]) g.style.setProperty('--s', (el.dark = dark));
				// Where the lamp catches the gloss: it slides across the page as the page swings.
				if (!light) for (const g of gloss[i]) g.style.setProperty('--g', (phi * 1.6 - 60).toFixed(1));
			});
		},
	};
}
