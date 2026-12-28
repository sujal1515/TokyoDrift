/** The Tokyo in Tokyo Drift: a skyline and a stamp rally, drawn here as flat SVG. */
import { rng } from './gl/models.js';

const n = (x) => +x.toFixed(1);

/* ----------------------------------------------------------------- skyline */
const TOWER = 'M-40 0C-22-50-12-95-7-140L-4-190H-1.500V-228H1.500V-190H4L7-140C12-95 22-50 40 0H25C19-19 11-29 0-29S-19-19-25 0ZM-16-94H16V-81H-16ZM-9-153H9V-144H-9Z';
const TREE = 'M-17 0-7-172-13-179V-193L-6-198-5-219-9-222V-231L-3-234-1.500-280H1.500L3-234 9-231V-222L5-219 6-198 13-193V-179L7-172 17 0Z';
const FUJI = 'M-420 0C-240-62-130-150-62-186L-40-176-20-188 0-178 22-188 42-177 62-186C130-150 240-62 420 0Z';
const SNOW = 'M-62-186-40-176-20-188 0-178 22-188 42-177 62-186C76-178 92-166 108-153L82-146 66-158 44-138 22-154 0-134-24-152-46-138-66-156-84-145-108-153C-92-166-76-178-62-186Z';
function pagoda() {
	let d = '';
	for (let i = 0; i < 5; i++) {
		const y = -i * 27, w = 44 - i * 5;
		d += `M${-w * 0.62} ${y}V${y - 17}H${w * 0.62}V${y}ZM${-w} ${y - 14}C${-w * 0.8} ${y - 18} ${-w * 0.6} ${y - 24} ${-w * 0.5} ${y - 28}H${w * 0.5}C${w * 0.6} ${y - 24} ${w * 0.8} ${y - 18} ${w} ${y - 14}Z`;
	}
	return d + 'M-1.500-135H1.500V-182H-1.500ZM-5-150H5V-146H-5ZM-4-160H4V-156H-4Z';
}
export function skyline(host) {
	const r = rng(12), W = 1800;
	// Taller, unlit blocks at both ends: the tagline and the hours sit on them.
	const quiet = (x) => x < 490 || x > 1350;
	const blocks = (lo, hi, wl, wh, front) => {
		let d = '', x = -10;
		const b = [];
		while (x < W) {
			const w = wl + r() * wh, h = front && quiet(x) ? 146 + r() * 12 : lo + r() * (hi - lo);
			d += `M${n(x)} 0V${n(-h)}H${n(x + w)}V0Z`;
			if (r() < 0.3) d += `M${n(x + w * 0.4)} ${n(-h)}V${n(-h - 12 - r() * 14)}H${n(x + w * 0.4 + 3)}V${n(-h)}Z`;
			b.push([x, w, h]);
			const gap = r() < 0.25 ? 6 : 0;
			x += w + (front && quiet(x) ? 0 : gap); // no slits of light behind the words
		}
		return [d, b];
	};
	const [far] = blocks(46, 118, 34, 52), [near, nb] = blocks(26, 82, 46, 74, true);
	let win = '';
	for (const [x, w, h] of nb.filter((q) => !quiet(q[0])))
		for (let a = x + 9; a < x + w - 11; a += 13)
			for (let b = 12; b < h - 8; b += 15) if (r() < 0.34) win += `<rect x="${n(a)}" y="${n(-b - 6)}" width="6" height="7" style="--w:${n(r() * 9)}s"/>`;
	host.innerHTML = `<svg viewBox="0 -300 ${W} 300" preserveAspectRatio="xMidYMax slice">
<g class="fuji" transform="translate(1222 0) scale(.8)"><path d="${FUJI}"/><path class="snow" d="${SNOW}"/></g>
<g class="far"><path d="${far}"/><path d="${TOWER}" transform="translate(395 -20) scale(1.02)"/><path d="${TREE}" transform="translate(1500 -10)"/></g>
<g class="near"><path d="${near}"/><path d="${pagoda()}" transform="translate(655 -40) scale(.92)"/><path d="M615 0V-42H695V0Z"/></g><g class="win">${win}</g></svg>`;
}

/* ------------------------------------------------------------- stamp rally */
export const SEALS = [
	['broth', '麺', 'Pick a broth', '#build', 0.64], ['flip', '餃', 'Flip the gyoza', '#build', 0.96], ['spin', '丼', 'Spin the bowl', '#room', 0.56],
	['strum', '弦', 'Strum the guitar', '#room', 0.56], ['clink', '乾', 'Clink the glasses', '#hours', 0.4], ['toss', '食', 'Toss the food', '#end', 1],
];
export const seal = ([id, k, what, to], got) => `<li class="${got ? 'got' : ''}"><a href="${to}" data-seal="${id}" aria-label="${what}${got ? ', stamped' : ''}"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="40" cy="40" r="29.500" fill="none" stroke="currentColor" stroke-width="1.600"/><text x="40" y="54" text-anchor="middle" lang="ja">${k}</text></svg><span>${what}</span></a></li>`;
