import './styles.css';
import './sections.css';
import Lenis from 'lenis';
import { glide } from './glide.js';
import { Engine } from './gl/engine.js';
import { skyline, SEALS, seal } from './tokyo.js';
import { hero, build, drinks, rain, KOHI, MATCHA } from './gl/views.js';
import { drift } from './gl/drift.js';
import { passages } from './passage.js';
import * as sound from './audio.js';
import map from './map.json';
import { rest } from './book.js';
import { menu } from './menu.js';
import { wheel as turntable } from './wheel.js';
import { noren } from './noren.js';

const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const range = (x, a, b) => clamp((x - a) / (b - a));
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finger = matchMedia('(pointer: coarse)').matches; // a phone or tablet
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/** Everything the 3D scenes read. */
const S = {
	mx: 0, my: 0, px: 0, py: -9, hover: false, enter: 0,
	p: { hero: 0, build: 0 }, broth: 'clear', poke: 0,
	kohi: 'Tiramisu', matcha: 'Strawberry', clink: 0,
	drift: { x: 0, y: 0, live: false, key: { x: 0, y: 0 }, got: [], metres: 0, again: 0, sx: 0.7, sy: 0.5, calm, tall: false, slide: 0 },
	toss: 0, raining: false, rx: -9999, ry: -9999, rhover: false, rainPoke: 0,
	spin: { hero: { v: 0, w: 0 }, build: { v: 0, w: 0 }, drinks: { v: 0, w: 0 } },
};

/* ------------------------------------------------------------- lettering */
/** Big hand-set letters: every glyph gets its own lean, drop and height. */
const LEAN = [[-8, 6, 1.02], [-3, -3, 1.05], [2.5, -6, 0.98], [-2, 1, 1.03], [4.5, 5, 1.0], [-5, 3, 1.02], [3, -4, 1.04], [-1.5, 2, 0.98], [3.5, -5, 1.03], [7, 6, 1.0]];
function drawWord(host) {
	const g = document.createElement('canvas').getContext('2d');
	g.font = "900 100px 'Londrina Solid'";
	const cap = g.measureText('H').actualBoundingBoxAscent, adv = (c) => g.measureText(c).width;
	const line = (txt, x, y, sy, off) => {
		let out = '';
		[...txt].forEach((c, i) => {
			const w = adv(c), [r, dy, k] = LEAN[i + off], h = cap * sy;
			out += `<g class="l" style="--i:${i + off}"><g transform="translate(${(x + w / 2).toFixed(1)} ${(y + dy * 0.5).toFixed(1)}) rotate(${r} 0 ${(-h / 2).toFixed(1)}) scale(1 ${(sy * k).toFixed(3)})"><text text-anchor="middle" font-size="100" stroke-width="2.2">${c}</text></g></g>`;
			x += w + 3.4;
		});
		return [out, x - 3.4];
	};
	const sy = 1.95, h = cap * sy, gap = host.dataset.word === 'hero' ? 47 : 20;
	const [a, xa] = line('TOKYO', 0, h, sy, 0), [b, xb] = line('DRIFT', xa + gap, h, sy, 5);
	const s2 = 1.42, h2 = cap * s2, [c, xc] = line('TOKYO', 0, h2, s2, 0), [d, xd] = line('DRIFT', 0, h2 * 2 + 9, s2, 5), W = Math.max(xc, xd);
	host.innerHTML = `<svg class="flat" viewBox="0 -4 ${xb.toFixed(1)} ${(h + 8).toFixed(1)}">${a + b}</svg><svg class="tallw" viewBox="0 -4 ${W.toFixed(1)} ${(h2 * 2 + 17).toFixed(1)}">${c}<g transform="translate(${((W - xd) / 2).toFixed(1)} 0)">${d}</g></svg>`;
}
/** Bends a name along an arch, tallest at the ends. */
function warp(el) {
	const txt = el.textContent, n = txt.length;
	el.setAttribute('aria-label', txt);
	el.innerHTML = [...txt].map((c, i) => {
		const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, dir = n % 2 ? 1 : -1;
		return `<span aria-hidden="true" style="transform:translateY(${(t * t * 0.09 * dir - t * 0.03).toFixed(3)}em) rotate(${(t * 6.5 * dir).toFixed(1)}deg) scaleY(${(1.02 + 0.16 * Math.abs(t)).toFixed(3)})">${c}</span>`;
	}).join('');
}
function rise(el) {
	let i = 0;
	const txt = el.textContent;
	el.setAttribute('aria-label', txt);
	el.innerHTML = txt.split(' ').map((w) => `<span class="w" aria-hidden="true">${[...w].map((c) => `<span class="c" style="--i:${i++}">${c}</span>`).join('')}</span>`).join(' ');
}
function words(el) {
	const walk = (n) => {
		for (const c of [...n.childNodes])
			if (c.nodeType === 3) {
				const f = document.createDocumentFragment();
				c.textContent.split(/(\s+)/).forEach((w) => {
					if (!w.trim()) return f.append(w);
					const s = document.createElement('span');
					s.className = 't';
					s.textContent = w;
					f.append(s);
				});
				c.replaceWith(f);
			} else walk(c);
	};
	walk(el);
	return { el, t: $$('.t', el) };
}

/* ------------------------------------------------------------------- map */
function drawMap() {
	const top = 19, box = `0 ${top} 1000 740`; // keeps the pin in the exact centre
	const L = (k, ...c) => `<svg class="sheet" data-lag="${k}" viewBox="${box}" preserveAspectRatio="xMidYMid slice">${c.map((n) => `<path class="${n}" d="${map[n] || ''}"/>`).join('')}</svg>`;
	const tag = (n, x, y, far) => `<span class="tag${far ? ' far' : ''}" style="left:${x / 10}%;top:${((y - top) / 740) * 100}%">${n}</span>`;
	$('.paper').innerHTML = L(0.32, 'park') + L(0.4, 'bld') + L(0.24, 'minor') + L(0.1, 'mid') + L(0.16, 'rail') + L(0, 'major')
		+ tag('Wenlock Hospital', 273, 136) + tag('Kushe School', 420, 452) + tag('St Mary’s School', 770, 204, 1) + tag('Chakrapani Temple', 640, 568) + tag('Manipal Dental College', 569, 705, 1)
		+ `<span class="tag here" style="left:50%;top:49.8%">Koko! Here!<small>Tokyo Drift</small></span><svg class="pin" viewBox="0 0 40 52"><path fill="currentColor" d="M20 0c11 0 20 8.600 20 19.500C40 33 24 43 20 52 16 43 0 33 0 19.500 0 8.600 9 0 20 0z"/><g transform="translate(8.500 7) scale(.43)" color="#fff3dc"><use href="#mini" width="54" height="54"/></g></svg>`;
}

/* ----------------------------------------------------------------- hours */
function clock() {
	const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
	const m = +p.find((x) => x.type === 'hour').value * 60 + +p.find((x) => x.type === 'minute').value, a = 690, z = 1410;
	const open = m >= a && m < z, left = open ? z - m : (a - m + 1440) % 1440;
	const h = Math.floor(left / 60), mm = left % 60, span = [h && `${h} h`, (mm || !h) && `${mm} min`].filter(Boolean).join(' ');
	$('[data-status]').textContent = open ? 'Open now' : 'Opens 11:30 AM';
	$('.status').classList.toggle('open', open);
	$$('[data-when]').forEach((e) => (e.textContent = open ? 'Open now!' : 'See you soon!'));
	$$('[data-when2]').forEach((e) => (e.textContent = open ? 'until 11:30 PM' : `Opens ${m < a ? 'today' : 'tomorrow'}, 11:30 AM`));
	$('.dial .hand').setAttribute('transform', `rotate(${open ? -150 + ((m - a) / (z - a)) * 300 : -150})`);
	$('[data-left]').textContent = $('[data-foot-open]').textContent = open ? `Open, ${span} left` : `Opens in ${span}`;
	$('[data-clock]').innerHTML = `${((m / 60 + 11) | 0) % 12 + 1}<i>:</i>${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;
}

/** Twelve open hours round the sun, with a hand at the time in Mangaluru. */
function dial() {
	const g = [...Array(25)].map((_, i) => `<line x1="0" y1="${i % 2 ? -112 : -114}" x2="0" y2="-107" transform="rotate(${-150 + i * 12.5})"/>`).join('');
	$('.dial').innerHTML = `<g>${g}</g><g class="hand"><circle cx="0" cy="-110.5" r="4.5"/></g>`;
}

/* ---------------------------------------------------------------- set up */
$$('[data-rise]').forEach(rise);
const inked = $$('[data-words]').map(words);
drawMap();
dial();
skyline($('.city'));
clock();
setInterval(clock, 20000);
/** A page is finished before it is uncovered: nothing on it should still be moving into place. */
const arrive = (s) => {
	const edge = box[s.id].top + vh;
	$$('[data-rise], [data-ink], [data-soft]', s).forEach((e) => offTop(e) < edge && (e.classList.add('in'), seen.unobserve(e)));
};
const sections = $$('main > section'), bends = calm ? null : passages(sections, arrive, finger);
$('.shout').innerHTML = [...'Itadakimasu!'].map((c) => `<span aria-hidden="true">${c}</span>`).join('');

let ready = false;
const words8 = turntable($('.wheel')), saids = $$('.said li'), HUES = ['sun', 'amber', 'tiger', 'sun', 'amber', 'blaze', 'sun', 'tiger'], curtain = noren($('.noren'), finger);
// Where the six strings start and end in each photo of the room; printed by tools/bake.js.
const STRINGS = {
	wide: [[47.9, 17.72, 48.7, 57.75], [48.16, 17.71, 48.95, 57.73], [48.41, 17.69, 49.2, 57.72], [48.67, 17.68, 49.46, 57.7], [48.92, 17.66, 49.71, 57.69], [49.18, 17.65, 49.97, 57.67]],
	tall: [[47.21, 30.61, 48.93, 55.11], [47.76, 30.6, 49.49, 55.1], [48.32, 30.59, 50.04, 55.09], [48.88, 30.58, 50.59, 55.08], [49.43, 30.57, 51.14, 55.07], [49.99, 30.56, 51.69, 55.06]],
};
const lenis = finger ? glide() : new Lenis({ lerp: calm ? 1 : 0.085, smoothWheel: !calm, anchors: false });
// Laptops with a touch screen: Lenis would make every touch wait for this script, so only the wheel is left to it.
if (!finger) for (const [n, f] of [['touchstart', 'onTouchStart'], ['touchmove', 'onTouchMove'], ['touchend', 'onTouchEnd']]) removeEventListener(n, lenis.virtualScroll[f]);
const engine = new Engine();
/** Resolves once the page has been still for a moment, so heavy preparation never lands in the middle of a turn. */
let entering = false; // true while the screens slide: nothing else may use the graphics card then
const quiet = async () => {
	while (!$('.intro').classList.contains('gone')) await wait(200);
	while (performance.now() - stirred < 400) await wait(120);
};
/** Which 3D scene to get ready next: the nearest one ahead. It waits for a pause too, unless you are nearly there. */
engine.next = async (views) => {
	while (!$('.intro').classList.contains('gone')) await wait(200);
	for (;;) {
		const on = bends ? bends.on : 0, far = (v) => (v.at.k < on ? 20 : 0) + Math.abs(v.at.k - on), v = views.reduce((a, b) => (far(b) < far(a) ? b : a));
		if (performance.now() - stirred > 400 || !bends || far(v) < 2) return v;
		await wait(120);
	}
};
const views = Object.fromEntries($$('canvas[data-view]').map((c) => [c.dataset.view, c]));
/** The tallest the screen gets. A phone's address bar comes and goes while scrolling; nothing here may move with it. */
const ruler = Object.assign(document.createElement('div'), { className: 'ruler' });
document.body.append(ruler);
let vh = ruler.offsetHeight, vw = innerWidth, box = {}, ring = { x: 0, y: 0, w: 1, h: 1 };
/** Where something sits on the page, ignoring any lean or slide it has at the moment. */
const offTop = (el) => {
	let y = 0;
	for (; el; el = el.offsetParent) {
		// Sections are held in place while pages turn, so where they belong comes from measure(), not from where they are.
		if (box[el.id] && el.tagName === 'SECTION') return y + box[el.id].top;
		y += el.offsetTop;
	}
	return y;
};
function measure() {
	inn.wide = matchMedia('(max-aspect-ratio: 4/5)').matches ? STRINGS.tall : STRINGS.wide;
	vh = ruler.offsetHeight;
	vw = innerWidth;
	let end = $('main').offsetTop;
	for (const s of sections) {
		const h = parseFloat(getComputedStyle(s).height);
		box[s.id] = { top: end, h };
		end += h;
	}
	const dc = views.drift;
	S.drift.tall = matchMedia('(max-aspect-ratio: 4/5), (max-width: 760px)').matches;
	ring = { x: dc.offsetLeft, y: dc.offsetTop, w: dc.clientWidth, h: dc.clientHeight };
	bends?.resize(root.clientWidth, vh);
	sections.forEach((s, i) => bends?.hold(i, box[s.id].h));
	for (const v of engine.views) {
		const c = v.canvas, s = c.closest('section'), h = c.offsetHeight;
		// Half its height of slack either way, for canvases that are centred by a shift.
		v.at = { k: sections.indexOf(s), box: box[s.id], pinned: !!c.closest('.stage'), top: offTop(c) - box[s.id].top - h / 2, h: h * 2 };
	}
	S.portrait = S.drift.tall;
	words8.resize(S.portrait);
	pages.resize();
	curtain.resize();
	mapBox = { top: offTop(mapEl), h: mapEl.offsetHeight };
	inked.forEach((w) => ((w.top = offTop(w.el)), (w.h = w.el.offsetHeight)));
}
const mapEl = $('.map');
let mapBox = {};
const sheets = $$('.sheet').map((el) => ({ el, lag: +el.dataset.lag })), tags = $$('.tag, .pin');
const track = (id) => clamp((scrollY - box[id].top) / Math.max(1, box[id].h - vh));

const seen = new IntersectionObserver((es) => es.forEach((e) => {
	if (!e.isIntersecting) return;
	e.target.classList.add('in');
	seen.unobserve(e.target);
}), { rootMargin: '0px 0px -12% 0px' });

/* ----------------------------------------------------------- interaction */
const cursor = $('.cursor'), label = $('span', cursor), cur = { x: 0, y: 0, tx: 0, ty: 0 };
let tilt = null, moved = 0;
function point(el) {
	const c = el?.closest?.('[data-cursor]');
	cursor.classList.toggle('big', !!c);
	if (c && label.textContent !== c.dataset.cursor) {
		label.textContent = c.dataset.cursor;
		label.classList.toggle('price', c.dataset.cursor.startsWith('₹'));
	}
}
addEventListener('pointermove', (e) => {
	S.mx = (e.clientX / vw) * 2 - 1;
	S.my = (e.clientY / vh) * 2 - 1;
	cur.tx = e.clientX;
	cur.ty = e.clientY;
	const y = scrollY;
	S.hover = y < vh;
	if (S.hover) {
		const h = views.hero.getBoundingClientRect();
		S.px = ((e.clientX - h.left) / h.width) * 2 - 1;
		S.py = -((e.clientY - h.top) / h.height) * 2 + 1;
	}
	S.rhover = false;
	if (y > (box.end?.top ?? 1e9) - vh) {
		const r = views.rain.getBoundingClientRect();
		S.rx = e.clientX - r.left;
		S.ry = e.clientY - r.top;
		S.rhover = e.pointerType === 'mouse' && S.ry > 0;
	}
	if (e.pointerType !== 'mouse') return;
	cursor.style.opacity = 1;
	point(e.target);
	// The map leans towards the pointer.
	const t = e.target.closest?.('.map');
	if (tilt && tilt !== t) tilt.style.cssText += ';--mx:0;--my:0';
	if ((tilt = t)) {
		const b = t.getBoundingClientRect();
		t.style.setProperty('--mx', (((e.clientX - b.left) / b.width) * 2 - 1).toFixed(3));
		t.style.setProperty('--my', (((e.clientY - b.top) / b.height) * 2 - 1).toFixed(3));
	}
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => (cursor.style.opacity = 0));
// Never on a finger landing: that is how every scroll begins, and it must not wait for anything.
addEventListener('pointerdown', (e) => e.pointerType === 'mouse' && sound.unlock(), { passive: true });
addEventListener('click', sound.unlock, true);
addEventListener('keydown', sound.unlock);

for (const el of $$('[data-spin]')) {
	const s = S.spin[el.dataset.spin];
	let x = 0, id = null;
	el.addEventListener('pointerdown', (e) => {
		if (e.target.closest('a, button:not(.clink)')) return;
		id = e.pointerId;
		x = e.clientX;
	});
	addEventListener('pointermove', (e) => {
		if (e.pointerId !== id) return;
		const d = ((e.clientX - x) / vw) * 6;
		x = e.clientX;
		s.v += d;
		s.w = s.w * 0.6 + d * 24;
	}, { passive: true });
	for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => e.pointerId === id && (id = null));
}
/** Dragging something that follows the scroll moves the page, so scroll, drag and buttons never disagree. */
function dragScroll(el, id, travel, along = (d) => -d.x) {
	let held = null, x = 0, y = 0, goal = 0, on = false;
	const take = () => {
		on = true;
		goal = scrollY;
		el.setPointerCapture(held);
		el.classList.add('held');
	};
	el.addEventListener('pointerdown', (e) => {
		if (e.button || e.target.closest('button, a')) return;
		held = e.pointerId;
		(x = e.clientX), (y = e.clientY);
		on = false;
		if (e.pointerType === 'mouse') take();
	});
	el.addEventListener('pointermove', (e) => {
		if (e.pointerId !== held) return;
		if (!on) {
			// A finger going up or down is scrolling the page, and that is the browser's job. Only a clear sideways drag is ours.
			const a = Math.abs(e.clientX - x), b = Math.abs(e.clientY - y);
			if (a < 9 || a < b * 1.4) return;
			(x = e.clientX), (y = e.clientY);
			take();
		}
		const d = { x: e.clientX - x, y: e.clientY - y };
		(x = e.clientX), (y = e.clientY);
		goal = clamp(goal + along(d) * travel(), box[id].top, box[id].top + box[id].h - vh);
		lenis.scrollTo(goal, { lerp: 0.14, force: true });
	});
	for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => ((held = null), el.classList.remove('held')));
}
const pages = menu($('#menu'), { sound, light: finger, go: (p) => lenis.scrollTo(box.menu.top + p * (box.menu.h - vh), { duration: calm ? 0 : 1.3, force: true }) });
dragScroll($('.menu-book'), 'menu', () => (box.menu.h - vh) / pages.stops() / ($('.menu-book').clientWidth * 0.5));
/* One stamp for each thing worth trying, like the stamp books at Tokyo stations. */
const got = new Set((() => { try { return JSON.parse(localStorage.getItem('td-stamps')) || []; } catch { return []; } })().filter((x) => SEALS.some((d) => d[0] === x)));
const seals = $('.seals'), toast = $('.toast');
let flash = 0;
function rally(fresh) {
	$('[data-count]').textContent = `${got.size}/${SEALS.length}`;
	$('[data-stamps]').textContent = `Stamps ${got.size}/${SEALS.length}`;
	seals.innerHTML = SEALS.map((d) => seal(d, got.has(d[0]))).join('');
	$('[data-rally]').textContent = got.size === SEALS.length ? 'All six! Show it off at the counter.' : got.size ? `${SEALS.length - got.size} to go. Tap one to go there.` : 'Six stamps hide on this page.';
	if (!fresh) return;
	const d = SEALS.find((x) => x[0] === fresh);
	toast.innerHTML = `<b lang="ja" aria-hidden="true">${d[1]}</b>Stamp ${got.size} of ${SEALS.length}`;
	toast.classList.add('on');
	seals.querySelector(`[data-seal="${fresh}"]`).parentElement.classList.add('fresh');
	clearTimeout(flash);
	flash = setTimeout(() => toast.classList.remove('on'), 2400);
}
function stamp(id) {
	if (got.has(id)) return;
	got.add(id);
	try { localStorage.setItem('td-stamps', JSON.stringify([...got])); } catch { /* private window: keep them for this visit */ }
	rally(id);
	setTimeout(() => sound.clack(1), 120);
	if (got.size === SEALS.length) [0, 2, 3, 4, 5].forEach((k, i) => setTimeout(() => sound.pluck(k, 0.6), 400 + i * 130));
}
rally();
/* Drift your dinner: mouse, finger or arrow keys, whichever is to hand. */
const D = S.drift, wheel = { el: $('#drift'), steer: $('.steer'), rules: $('.rules'), chips: $$('.catch li'), again: $('[data-again]'), metres: $('[data-metres]'), at: -9e9, held: null, shown: 0, m: 0, slid: 0, secs: 0, last: 0, a: 0, mood: '', best: 0, needle: $('.needle'), says: $('[data-mood]'), clock: $('[data-secs]'), record: $('[data-best]') };
try { wheel.best = +localStorage.getItem('td-drift') || 0; } catch { /* private window */ }
if (wheel.best) wheel.record.removeAttribute('data-none'), wheel.record.textContent = wheel.best.toFixed(1);
{
	const say = wheel.rules.innerHTML, keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, down = new Set();
	const aim = (e) => {
		const b = views.drift.getBoundingClientRect();
		D.x = ((e.clientX - b.left) / b.width) * 2 - 1;
		D.y = 1 - ((e.clientY - b.top) / b.height) * 2;
		wheel.at = performance.now();
	};
	wheel.el.addEventListener('pointermove', (e) => (e.pointerType === 'mouse' || e.pointerId === wheel.held) && !e.target.closest('.pitch') && aim(e), { passive: true });
	wheel.steer.addEventListener('pointerdown', (e) => {
		wheel.held = e.pointerId;
		wheel.steer.setPointerCapture(e.pointerId);
		aim(e);
	});
	for (const n of ['pointerup', 'pointercancel']) wheel.steer.addEventListener(n, () => (wheel.held = null));
	const turn = () => {
		D.key.x = D.key.y = 0;
		for (const k of down) (D.key.x += keys[k][0]), (D.key.y += keys[k][1]);
	};
	wheel.steer.addEventListener('keydown', (e) => keys[e.key] && (e.preventDefault(), down.add(e.key), turn()));
	wheel.steer.addEventListener('keyup', (e) => (down.delete(e.key), turn()));
	wheel.steer.addEventListener('blur', () => (down.clear(), turn()));
	wheel.again.addEventListener('click', () => {
		D.again++;
		D.got.length = 0;
		wheel.shown = wheel.secs = 0;
		wheel.clock.textContent = '0.0';
		wheel.chips.forEach((c) => c.classList.remove('got'));
		wheel.rules.innerHTML = say;
		wheel.again.hidden = true;
		sound.clack(0.8);
	});
}
function driving(now) {
	const live = wheel.held !== null || !!(D.key.x || D.key.y) || now - wheel.at < 1500;
	D.live = live;
	// The clock only runs while somebody is driving, and stops at the fifth topping.
	const dt = Math.min(0.05, (now - wheel.last) / 1000);
	wheel.last = now;
	if (live && wheel.shown < wheel.chips.length && ready) {
		wheel.secs += dt;
		const s = wheel.secs.toFixed(1);
		if (s !== wheel.clock.textContent) wheel.clock.textContent = s;
	}
	const a = wheel.a + (D.slide - wheel.a) * (1 - Math.exp(-9 * dt));
	if (Math.abs(a - wheel.a) > 0.02) {
		wheel.needle.style.setProperty('--a', ((wheel.a = a) * 1.87).toFixed(1));
		const mood = a > 58 ? 'Sideways!' : a > 32 ? 'Drifting!' : a > 12 ? 'Sliding' : 'Grip';
		if (mood !== wheel.mood) wheel.says.textContent = wheel.mood = mood;
	}
	wheel.steer.style.transform = `translate(${(ring.x + D.sx * ring.w).toFixed(1)}px,${(ring.y + D.sy * ring.h).toFixed(1)}px)`;
	if (D.got.length > wheel.shown) {
		const kind = D.got[wheel.shown++];
		wheel.chips.find((c) => c.dataset.top === kind).classList.add('got');
		sound.pluck(wheel.shown, 0.7);
		sound.splash();
		if (wheel.shown === wheel.chips.length) {
			const s = Math.round(wheel.secs * 10) / 10, first = !wheel.best || s < wheel.best;
			wheel.rules.textContent = `Fully loaded in ${s.toFixed(1)} seconds. ${first ? 'That is your best yet.' : 'That is one proper bowl of ramen.'}`;
			if (first) {
				wheel.record.removeAttribute('data-none');
				wheel.record.textContent = (wheel.best = s).toFixed(1);
				try { localStorage.setItem('td-drift', s); } catch { /* private window */ }
			}
			wheel.again.hidden = false;
			stamp('drift');
		}
	}
	const n = Math.round(D.metres);
	if (n === wheel.m) return;
	if (n > wheel.m && now - wheel.slid > 1500 && n % 6 === 0) (wheel.slid = now), sound.slide();
	wheel.metres.textContent = wheel.m = n;
}
const press = (list, on) => list.forEach((b) => b.setAttribute('aria-pressed', b === on));
const broths = $$('[data-broth]'), tkt = $('.tkt');
/** The machine swallows the old ticket and prints a new one. */
function issue(kind) {
	$('[data-tkt]').textContent = `${kind[0].toUpperCase()}${kind.slice(1)} ramen`;
	tkt.classList.remove('printed');
	void tkt.offsetWidth;
	tkt.classList.add('printed');
}
broths.forEach((b) => b.addEventListener('click', () => ((S.broth = b.dataset.broth), press(broths, b), issue(b.dataset.broth), sound.splash(), stamp('broth'))));
$('[data-flip]').addEventListener('click', () => (S.poke++, sound.sizzle(), stamp('flip')));
for (const [k, list] of [['kohi', KOHI], ['matcha', MATCHA]]) {
	const host = $(`[data-${k}]`);
	host.innerHTML = Object.keys(list).map((n) => `<button aria-pressed="${n === S[k]}">${n}</button>`).join('');
	const bs = $$('button', host);
	bs.forEach((b) => b.addEventListener('click', () => ((S[k] = b.textContent), press(bs, b), S.clink++, sound.clack(0.8))));
}
$('[data-clink]').addEventListener('click', () => (S.clink++, sound.pluck(5, 0.5), sound.clack(1), stamp('clink')));
const top = $('.top'), snd = $$('[data-sound]');
let away = false, lastY = 0;
snd.forEach((b) => b.addEventListener('click', () => {
	const on = b.getAttribute('aria-pressed') !== 'true';
	snd.forEach((x) => (x.setAttribute('aria-pressed', on), x.setAttribute('aria-label', on ? 'Sound on' : 'Sound off')));
	sound.setMuted(!on);
	if (on) sound.pluck(4);
}));
/* The table of words turns under the hand: upwards where it hangs at the side, sideways where it sits below. */
{
	const step = () => (box.story.h - vh) / (words8.n - 1);
	dragScroll($('.wheel'), 'story', () => step() / ($('.wheel').clientWidth * 0.5), (d) => (S.portrait ? -d.x : -d.y));
	$$('[data-leaf]').forEach((b) => b.addEventListener('click', () => {
		const k = clamp(Math.round(track('story') * (words8.n - 1)) + +b.dataset.leaf, 0, words8.n - 1);
		lenis.scrollTo(box.story.top + k * step(), { duration: calm ? 0 : 1.1, force: true });
		sound.clack(0.6);
	}));
}
/* Six strings on the guitar in the picture, tuned to a koto scale. Ends are where the photo has them, in percent. */
const inn = { el: $('.inn'), strum: $('.strum'), lamps: $$('.lamp'), svg: $('.strings'), hand: new Set(), wide: STRINGS.wide, amp: [0, 0, 0, 0, 0, 0], live: false, open: -1 };
inn.svg.innerHTML = '<path/>'.repeat(6);
inn.paths = $$('path', inn.svg);
const pluck = (i, v, y = 45) => {
	stamp('strum');
	sound.pluck(i, v);
	inn.amp[i] = Math.min(1, 0.45 + v);
	inn.live = true;
	if (calm) return;
	const n = document.createElement('i'), s = inn.wide[i];
	n.className = 'beat';
	n.textContent = i % 2 ? '♪' : '♫';
	n.style.cssText = `left:${s[0]}%;top:${y}%;--nx:${(Math.random() - 0.5) * 7}rem`;
	inn.el.append(n);
	setTimeout(() => n.remove(), 900);
};
{
	let last = null;
	inn.strum.addEventListener('pointermove', (e) => {
		const b = inn.el.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 100, y = ((e.clientY - b.top) / b.height) * 100;
		if (last !== null)
			inn.wide.forEach(([x0, y0, x1, y1], i) => {
				const s = x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
				if ((last - s) * (x - s) < 0) pluck(i, 0.4 + Math.min(0.5, Math.abs(x - last) * 0.09), y);
			});
		last = x;
	});
	for (const n of ['pointerleave', 'pointerup']) inn.strum.addEventListener(n, () => (last = null));
	$('[data-strum-all]').addEventListener('click', () => [0, 1, 2, 3, 4, 5].forEach((i) => setTimeout(() => pluck(i, 0.55, 40 + i * 3), i * 55)));
}
const lamp = (i, on) => {
	inn.lamps[i].setAttribute('aria-pressed', on);
	inn.el.style.setProperty(`--l${i}`, on ? 1 : 0);
};
inn.lamps.forEach((b, i) => b.addEventListener('click', () => {
	inn.hand.add(i); // once touched, a lantern obeys the visitor and not the scroll
	lamp(i, b.getAttribute('aria-pressed') !== 'true');
	sound.clack(0.8);
}));
/* The last word rises to meet the pointer; each letter is a string to pluck. */
const shout = $$('.shout span');
let lifted = false;
const hop = (s, i, k = 1) => setTimeout(() => {
	s.classList.add('hop');
	setTimeout(() => s.classList.remove('hop'), 180);
}, i * 38 * k);
shout.forEach((s, i) => s.addEventListener('pointerdown', () => (hop(s, 0), sound.pluck(i % 6, 0.7))));
$('#end').addEventListener('pointermove', (e) => {
	if (e.pointerType !== 'mouse' || calm) return;
	const b = shout[0].parentElement.getBoundingClientRect(), near = clamp(1 - Math.abs(e.clientY - (b.top + b.height / 2)) / (b.height * 1.5));
	if (!near && !lifted) return;
	lifted = near > 0;
	const w = b.width / shout.length;
	shout.forEach((s, i) => {
		const d = (e.clientX - b.left) / w - i - 0.5, k = near * Math.exp(-d * d * 0.32);
		s.style.setProperty('--up', k.toFixed(3));
		s.style.setProperty('--lean', (-d * k * 7).toFixed(2));
	});
}, { passive: true });
/* Footer: colour spreads from wherever you touch a tile. */
$$('.tile').forEach((t) => {
	const from = (e) => {
		const b = t.getBoundingClientRect();
		t.style.setProperty('--x', `${clamp(e.clientX - b.left, 0, b.width)}px`);
		t.style.setProperty('--y', `${clamp(e.clientY - b.top, 0, b.height)}px`);
	};
	t.addEventListener('pointerenter', (e) => (from(e), sound.clack(0.25)));
	t.addEventListener('pointerleave', from);
});
$('[data-toss]').addEventListener('click', () => {
	S.raining = true;
	S.toss++;
	sound.clack(1);
	sound.slide();
	shout.forEach((s, i) => hop(s, i + 4));
	stamp('toss');
});
{
	const b = $('[data-copy]'), says = $('[data-copied]'), was = says.textContent;
	let back = 0;
	b.addEventListener('click', async () => {
		let ok = true;
		try { await navigator.clipboard.writeText(b.dataset.copy); } catch {
			// Some in-app browsers block the clipboard, so copy from a hidden field instead.
			const t = Object.assign(document.createElement('textarea'), { value: b.dataset.copy, className: 'vh' });
			document.body.append(t);
			t.select();
			ok = document.execCommand('copy');
			t.remove();
			b.focus({ preventScroll: true });
		}
		says.textContent = ok ? 'Copied. See you soon!' : 'Could not copy, sorry';
		b.classList.toggle('done', ok);
		if (ok) sound.pluck(5, 0.6);
		clearTimeout(back);
		back = setTimeout(() => ((says.textContent = was), b.classList.remove('done')), 2600);
	});
	const slurp = $('[data-slurp]');
	slurp.addEventListener('click', () => {
		slurp.classList.remove('go');
		void slurp.offsetWidth;
		slurp.classList.add('go');
		sound.slide();
		setTimeout(() => sound.splash(), 620);
	});
}
$('#end').addEventListener('pointerdown', (e) => {
	if (e.target.closest('a')) return;
	const r = views.rain.getBoundingClientRect();
	S.rx = e.clientX - r.left;
	S.ry = e.clientY - r.top;
	S.rainPoke++;
	stamp('toss');
	sound.clack(0.8);
});
document.addEventListener('click', (e) => {
	const a = e.target.closest?.('a[href^="#"]');
	if (!a) return;
	e.preventDefault();
	const t = $(a.getAttribute('href')), inside = a.closest('.wall'), d = SEALS.find((x) => x[0] === a.dataset.seal), b = box[t.id];
	// From the side menu the page is changed while it is out of the way, then slides back in.
	if (inside) return aside.leave(b.top, t);
	lenis.scrollTo(b.top + (d ? d[4] * Math.max(0, b.h - vh) : 0), { duration: calm ? 0 : 1.6 });
	t.tabIndex = -1;
	t.focus({ preventScroll: true });
});

/* The side menu: the page slides off and shows the wall behind it. */
const aside = (() => {
	const wall = $('#wall'), btn = $('[data-open]'), main = $('main'), slats = $$('.slats a'), peek = $('.peek'), img = $('img', peek);
	let open = false, tidy = 0;
	/** Cuts the page to what is on screen, so it moves as one sheet and not as the whole roll. */
	const cut = (y) => {
		root.style.setProperty('--oy', `${y + vh / 2}px`);
		root.style.setProperty('--ct', `${y}px`);
		root.style.setProperty('--cb', `${Math.max(0, main.offsetHeight - y - vh)}px`);
	};
	const show = (a) => {
		if (peek.a === a) return;
		peek.a = a;
		img.src = `/stills/${a.dataset.pic}.webp`;
		$('b', peek).textContent = a.dataset.name;
		$('span', peek).textContent = a.dataset.say;
		peek.classList.remove('new');
		void peek.offsetWidth;
		peek.classList.add('new');
	};
	const here = () => sections.reduce((k, s) => (box[s.id].top <= scrollY + vh * 0.5 ? s.id : k), 'hero');
	const set = (on, to) => {
		if (on === open || !ready && !root.classList.contains('no-gl')) return;
		open = on;
		clearTimeout(tidy);
		btn.setAttribute('aria-expanded', on);
		wall.inert = !on;
		main.inert = top.inert = on;
		sound.clack(on ? 0.7 : 0.4);
		if (on) {
			lenis.stop();
			cut(scrollY);
			const id = here();
			slats.forEach((a) => (a.hash === `#${id}` ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
			show(slats.find((a) => a.hash === `#${id}`) || slats[0]);
			root.classList.add('aside');
			void main.offsetWidth; // the page must be cut to size before it starts to move
			root.classList.add('open');
			sound.slide();
			$('.shut').focus({ preventScroll: true });
		} else {
			root.classList.remove('open');
			tidy = setTimeout(() => {
				root.classList.remove('aside');
				lenis.start();
			}, calm ? 0 : 640);
			if (to) (to.tabIndex = -1), to.focus({ preventScroll: true });
			else btn.focus({ preventScroll: true });
		}
	};
	btn.addEventListener('click', () => set(true));
	$$('[data-shut]').forEach((b) => b.addEventListener('click', () => set(false)));
	addEventListener('keydown', (e) => e.key === 'Escape' && set(false));
	slats.forEach((a, i) => {
		a.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && (show(a), sound.pluck(i % 6, 0.18)));
		a.addEventListener('focus', () => show(a));
	});
	return {
		get open() { return open || root.classList.contains('aside'); },
		leave(y, to) {
			lenis.scrollTo(y, { immediate: true, force: true });
			cut(y);
			// Out of the way at once, so it never covers the title of the page you picked.
			top.classList.toggle('away', (away = y > vh * 0.3));
			lastY = y;
			requestAnimationFrame(() => requestAnimationFrame(() => set(false, to)));
		},
	};
})();

inn.talk = $$('.talk');
inn.rules = $$('.talk li');
inn.drawn = 0;

/* ------------------------------------------------------------- the frame */
const steps = $$('.steps li').map((el) => ({ el, at: +el.dataset.at })), sec = $('#build'), glyphs = $$('.glyphs b');
const named = [$('.n1'), $('.n2')], fish = $('.fish .slice');
const sun = { el: $('.sun') };
let solid = false, wasY = -1, tick = 0, stirred = 0, rested = 0, glyph = -1, looked = 0;
let then = performance.now();
function frame(now) {
	requestAnimationFrame(frame);
	const dt = Math.min(0.05, (now - then) / 1000);
	then = now;
	lenis.raf(now);
	const y = scrollY, vel = lenis.velocity || 0, busy = now - stirred < 180;
	tick++;
	for (const s of Object.values(S.spin)) {
		s.w *= Math.exp(-2.2 * dt);
		s.v += s.w * dt * 0.12;
	}
	S.p.hero = clamp(y / vh);
	S.p.build = track('build');

	if (!finger) {
	cur.x += (cur.tx - cur.x) * (1 - Math.exp(-16 * dt));
	cur.y += (cur.ty - cur.y) * (1 - Math.exp(-16 * dt));
	// The page can scroll under a still pointer, so look again now and then.
	if (Math.abs(vel) > 0.05 && ++moved % 8 === 0 && cursor.style.opacity === '1') point(document.elementFromPoint(cur.tx, cur.ty));
	// Scrolling moves the page under a still mouse, so look again at what it points to.
	if (Math.abs(vel) > 0.3 && now - looked > 200) {
		looked = now;
		point(document.elementFromPoint(cur.tx, cur.ty));
	}
	cursor.style.transform = `translate(${cur.x.toFixed(1)}px,${cur.y.toFixed(1)}px)`;
	}
	if (!away && y !== wasY) fish.style.rotate = `${(y * 0.12).toFixed(1)}deg`;
	const gx = `${(-S.mx * 10).toFixed(1)}px`;
	if (y < vh && gx !== sun.gx) sun.el.style.setProperty('--gx', (sun.gx = gx));
	// The header leaves as you read on and comes back the moment you scroll up.
	if (Math.abs(y - lastY) > 6) {
		const hide = y > vh * 0.3 && y > lastY;
		lastY = y;
		if (hide !== away) top.classList.toggle('away', (away = hide));
		rested = now;
	}
	// Stop to look at something and it steps aside, unless the pointer is up there using it.
	if (!away && y > vh * 0.3 && now - rested > 2200 && cur.ty > 90 && !top.contains(document.activeElement)) top.classList.toggle('away', (away = true));
	if (y > vh * 0.5 !== solid) top.classList.toggle('solid', (solid = !solid));
	const turning = bends?.update(y, (el) => box[el.id]);
	if (Math.abs(vel) > 0.15 || y !== wasY) stirred = now;
	wasY = y;
	// A page being uncovered lies finished and still: what follows the scroll on it waits until it has landed.
	const lie = (id) => (bends ? Math.max(y, box[id].top) : y), yS = lie('story');
	if (yS < box.story.top + box.story.h + vh && yS > box.story.top - vh * 1.2) {
		const q = clamp((yS - box.story.top) / (box.story.h - vh)) * (words8.n - 1), no = Math.round(q);
		words8.turn(rest(q));
		if (no !== words8.no) {
			$('[data-word-no]').textContent = (words8.no = no) + 1;
			saids.forEach((l, i) => l.classList.toggle('on', i === no));
			$('.wheel').style.setProperty('--hue', `var(--${HUES[no]})`);
			$$('[data-leaf]').forEach((b) => (b.disabled = no + +b.dataset.leaf < 0 || no + +b.dataset.leaf > words8.n - 1));
		}
	}
	for (const w of inked) {
		const k = range(yS + vh * 0.72, w.top, w.top + w.h + vh * 0.12);
		if (k === w.k) continue;
		w.k = k;
		const e = k * (w.t.length + 6);
		w.t.forEach((t, i) => t.style.setProperty('--o', clamp((e - i) / 6).toFixed(2)));
	}

	const P = S.p.build;
	let cur2 = -1;
	steps.forEach((s, i) => P >= s.at && (cur2 = i));
	steps.forEach((s, i) => {
		s.el.classList.toggle('done', i < cur2 || P > 0.6);
		s.el.classList.toggle('now', i === cur2 && P <= 0.6);
	});
	const n1 = P > 0.59 && P < 0.69, n2 = P > 0.79;
	named.forEach((n, i) => {
		const on = i ? n2 : n1;
		if (n.inert === on) n.inert = !on;
		n.classList.toggle('on', on);
	});
	sec.classList.toggle('two', P > 0.66);
	const gl = P > 0.7 ? 7 : cur2 + 1;
	if (gl !== glyph) glyphs.forEach((g, i) => g.classList.toggle('on', i === (glyph = gl)));

	if (y > box.menu.top - vh * 1.2 && y < box.menu.top + box.menu.h) pages.update(track('menu'));
	if (y > box.room.top - vh * 1.05 && y < box.room.top + box.room.h) {
		const q = track('room'), o = range(q, 0.05, 0.42), open = o * o * (3 - 2 * o);
		if (open !== inn.open) {
			inn.open = open;
			inn.el.style.scale = (1.16 - 0.16 * open).toFixed(4);
			inn.el.parentElement.style.setProperty('--in', range(open, 0.55, 1).toFixed(3));
		}
		[0.3, 0.38, 0.24].forEach((a, i) => !inn.hand.has(i) && (q > a) !== (inn.lamps[i].getAttribute('aria-pressed') === 'true') && lamp(i, q > a));
		const part = q < 0.42 ? 0 : q < 0.7 ? 1 : 2;
		if (part !== inn.part) inn.talk.forEach((t, i) => ((t.inert = part !== i + 1), t.classList.toggle('on', part === i + 1))), (inn.part = part);
		inn.rules.forEach((l, i) => l.classList.toggle('on', q > 0.72 + i * 0.07));
		// The curtain holds still while its page is being turned.
		if ((!turning || now - inn.drawn > 90) && !(finger && tick % 2)) curtain.draw(open, now / 1000, S.mx), (inn.drawn = now);
		if (inn.live) {
			inn.live = false;
			inn.paths.forEach((el, i) => {
				const a = (inn.amp[i] *= Math.exp(-2.6 * dt)), [x0, y0, x1, y1] = inn.wide[i];
				el.setAttribute('d', `M${x0} ${y0}Q${(x0 + x1) / 2 + Math.sin(now * (0.09 + i * 0.012)) * a * 1.1} ${(y0 + y1) / 2} ${x1} ${y1}`);
				el.style.setProperty('--o', a < 0.02 ? 0 : Math.min(1, a * 2).toFixed(2));
				if (a >= 0.02) inn.live = true;
			});
		}
	}
	const k = range(lie('visit') + vh, box.visit.top + vh * 0.06, mapBox.top + mapBox.h * 0.62 + vh * 0.3);
	if (k !== mapBox.k) {
		mapBox.k = k;
		// The streets spread out from the pin; on a phone they fade in, which needs no redrawing of the whole map.
		for (const s of sheets) {
			const v = range(k, s.lag, s.lag + 0.6);
			if (v === s.v) continue;
			s.v = v;
			if (finger) (s.el.style.clipPath = 'none'), (s.el.style.opacity = v.toFixed(3));
			else s.el.style.clipPath = `circle(${(v * 92).toFixed(1)}% at 50% 50%)`;
		}
		tags.forEach((t, i) => t.classList.toggle('on', k > (t.matches('.here, .pin') ? 0.35 : 0.6 + i * 0.05)));
	}
	driving(now);
	if (!ready) return;
	// Pages lie on top of each other, so being on screen is not enough: it has to be the page you are looking at.
	for (const v of engine.views) {
		const b = v.at;
		if (!b) continue;
		// Worked out rather than measured: asking the browser would make it lay the page out again on every frame.
		const from = bends && b.k === bends.next ? 0 : bends && b.k < sections.length - 1 ? Math.max(vh - b.box.h, b.box.top - y) : b.box.top - y;
		v.on = (!bends || b.k === bends.on || b.k === bends.next) && (b.pinned ? from < vh && from + b.box.h > 0 : from + b.top < vh && from + b.top + b.h > 0);
	}
	S.raining ||= y > box.end.top - vh * 0.62;
	// The page in your hand is print: its 3D holds still while it turns, which keeps the turn smooth.
	if (!(turning && busy) && !aside.open && !entering) engine.frame(dt, busy);
}

function layout() {
	measure();
	engine.resize();
}
let rt, lw = innerWidth;
addEventListener('resize', () => {
	clearTimeout(rt);
	// A phone's address bar changes only the height, and nothing on the page depends on that.
	if (finger && innerWidth === lw) return;
	lw = innerWidth;
	if (aside.open) root.classList.remove('aside', 'open'), $('.shut').click();
	rt = setTimeout(layout, 120);
});

/* --------------------------------------------------------------- opening */
const intro = $('.intro');
lenis.stop();
(async () => {
	// The lamp catches and the shadow settles before the screens move.
	const min = wait(calm ? 0 : 2100);
	const fonts = Promise.all(['900 100px "Londrina Solid"', '400 40px "Potta One"', '400 20px "LINE Seed JP"', '700 20px "LINE Seed JP"', '400 40px "Reggae One"'].map((f) => document.fonts.load(f, f.includes('Reggae') ? 'Aa麺走餃' : 'TOKYO DRIFTa')));
	// The giant name is spaced from this one font, so on a slow line it is spaced again the moment the font lands.
	// Each font file is watched on its own: fonts.load() would also wait for files this word never uses.
	await Promise.race([fonts, wait(4000)]);
	for (const f of document.fonts)
		if (f.family.includes('Londrina') && f.status !== 'loaded') f.loaded.then(() => ($$('[data-word]').forEach(drawWord), layout()), () => {});
	$$('[data-word]').forEach(drawWord);
	$$('[data-warp]').forEach(warp);
	measure();
	let built;
	const noGl = (e) => root.classList.contains('no-gl') || (console.warn('3D is off, showing stills instead:', e.message), root.classList.add('no-gl'));
	try {
		built = engine.build([{ canvas: views.hero, make: (k) => hero(k, S) }, { canvas: views.build, make: (k) => build(k, S) }, { canvas: views.drinks, make: (k) => drinks(k, S) }, { canvas: views.rain, make: (k) => rain(k, S) }, { canvas: views.drift, make: (k) => drift(k, S) }], () => {}).then(() => (measure(), (ready = true)));
		// Never keep anybody standing outside: on a slow phone the screens open anyway and the bowl follows.
		built.catch(() => {});
		await Promise.race([built, wait(7000)]);
	} catch (e) {
		noGl(e);
	}
	built?.catch(noGl);
	sound.prepare(); // while the screens are still shut: later it would hold up a scroll
	await min;
	measure();
	bends?.prime();
	requestAnimationFrame(frame);
	const near = $('#hero');
	entering = !calm;
	if (calm) {
		near.classList.add('near');
		intro.classList.add('fade');
	} else {
		// Walk on until the doorway is wider and taller than the screen.
		const d = $('.sho-door').getBoundingClientRect();
		intro.style.setProperty('--push', (Math.max(innerWidth / (2 * d.width), innerHeight / d.height, 1.2) * 1.16).toFixed(3));
		intro.classList.add('crack');
		await wait(360);
		intro.classList.add('open');
		near.classList.add('near');
		await wait(1000);
	}
	entering = false;
	S.enter = 1;
	await wait(calm ? 0 : 700);
	document.body.classList.remove('loading');
	// The first screen is all in view, so its words need no scrolling to appear.
	$$('.hero [data-rise]').forEach((e) => e.classList.add('in'));
	$$('[data-rise], [data-ink], [data-soft]').forEach((e) => seen.observe(e));
	lenis.start();
	await wait(calm ? 400 : 700);
	intro.classList.add('gone');
	await document.fonts.ready;
	await quiet();
	layout();
	// Have every photo decoded before its page is uncovered.
	for (const i of $$('main img')) await quiet(), (i.loading = 'eager'), await i.decode().catch(() => {});
})();
addEventListener('load', () => setTimeout(measure, 300));

if (import.meta.env.DEV) window.__td = { S, engine, lenis, get box() { return box; }, measure };
