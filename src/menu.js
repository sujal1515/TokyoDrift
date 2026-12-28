/**
 * The menu, as one printed book standing on its spine. Every dish on the page can be picked, and the picks make a list to
 * read out on the phone. Nothing is ever sent from here.
 *
 * Names, words and prices come from the restaurant's own printed menu. To change the menu, change DISHES.
 * `price` is a number, a [from, to] pair, or null for "ask us".
 */
import { book, rest } from './book.js';

const KOHI = ['Tiramisu', 'Irish Cream', 'Caramel', 'Hazelnut'], MATCHA = ['Strawberry', 'Mango', 'Blueberry', 'Coconut cream', 'Vanilla'];
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-');
export const DISHES = {
	tori: { name: 'Tori Gyoza', say: 'Seasoned chicken, pan-fried', price: 240 },
	yasai: { name: 'Yasai Gyoza', say: 'Fresh veggies, pan-fried', price: 210 },
	karaage: { name: 'Karaage', say: 'Crispy, bite-sized Japanese fried chicken', price: 370 },
	'maki-yasai': { name: 'Yasai Maki · Uramaki', say: 'Seasoned rice, veggie tempura', price: 330 },
	'maki-tori': { name: 'Tori Maki · Uramaki', say: 'Seasoned rice, chicken tempura', price: 370 },
	'maki-ebi': { name: 'Ebi Maki · Uramaki', say: 'Seasoned rice, shrimp tempura', price: 370 },
	clear: { name: 'Clear Ramen', say: 'Light, golden broth', price: [470, 560] },
	red: { name: 'Red Ramen', say: 'The spicy one', price: [470, 560] },
	dark: { name: 'Dark Ramen', say: 'Deep and savoury', price: [470, 560] },
	soba: { name: 'Soba', say: 'Ask us how we’re making it today', price: null },
	katsu: { name: 'Katsu Curry', say: 'Crisp cutlet, Japanese curry', price: null },
};
for (const f of KOHI) DISHES[`kohi-${slug(f)}`] = { name: `${f} Kōri Kōhī`, flavour: f, price: 220 };
for (const f of MATCHA) DISHES[`matcha-${slug(f)}`] = { name: `${f} Matcha`, flavour: f, price: 260 };

const money = (p) => (p === null ? 'Ask us' : Array.isArray(p) ? p.join('–') : `${p}`);
const qty = (id) => `<span class="qty" data-id="${id}"><button type="button" data-less aria-label="One less ${DISHES[id].name}">−</button><b aria-hidden="true">0</b><button type="button" data-more aria-label="Add ${DISHES[id].name}">+</button></span>`;
const dish = (id) => `<div class="dish"><h3>${DISHES[id].name.replace(' · ', ' <span>· ')}${DISHES[id].name.includes(' · ') ? '</span>' : ''}</h3><p>${DISHES[id].say.replace(/\S+-\S+/, '<span class="nb">$&</span>')}</p><div class="buy"><strong${DISHES[id].price === null ? ' class="ask"' : ''}>${money(DISHES[id].price)}</strong>${qty(id)}</div></div>`;
const cut = (f, alt, c = '') => `<img class="cut ${c}" src="/stills/c-${f}.webp" alt="${alt}" loading="lazy" draggable="false">`;
const flavours = (kind) => `<ul class="tastes">${Object.keys(DISHES).filter((k) => k.startsWith(kind)).map((k) => `<li><span>${DISHES[k].flavour}</span>${qty(k)}</li>`).join('')}</ul>`;
const poster = (f) => `<div class="pg poster"><img src="/stills/${f}.webp" alt="" loading="lazy" draggable="false"></div>`;

/** What lies open together, left page and right page. The last three are only seen passing by, behind the rest. */
const SPREADS = [
	[`<div class="pg cover"><svg viewBox="0 0 200 300" aria-hidden="true"><use href="#mark"/></svg><h3>Tokyo Drift</h3><b lang="ja" aria-hidden="true">献立</b><p>…the secret ingredient in every good recipe is love. This one’s for you, Mom. <i>♥</i></p></div>`,
		`<div class="pg index"><h3>What’s cooking</h3><ul><li><button type="button" data-spread="1"><span>Gyoza &amp; karaage</span><i></i>210–370</button></li><li><button type="button" data-spread="1" data-side="1"><span>Maki · uramaki</span><i></i>330–370</button></li><li><button type="button" data-spread="2"><span>Ramen</span><i></i>470–560</button></li><li><button type="button" data-spread="3"><span>Kōri kōhī</span><i></i>220</button></li><li><button type="button" data-spread="3" data-side="1"><span>Fruit matcha</span><i></i>260</button></li><li><button type="button" data-spread="4"><span>Soba, katsu curry</span><i></i>Ask us</button></li></ul>${cut('karaage', 'A black bowl of karaage', 'big')}</div>`],
	[`<div class="pg small"><div class="two">${cut('gyoza', 'Four gyoza on a black plate')}<div>${dish('tori')}${dish('yasai')}</div></div><div class="slab low">${cut('karaage', 'Karaage in a black bowl with lemon')}${dish('karaage')}</div></div>`,
		`<div class="pg maki"><div class="slab high">${cut('yugen', 'Four maki on a long black plate')}<h4>Yūgen on a plate</h4><p>True flavor does not announce itself. It waits in the shadows of smoke, spice, and steel until the precise moment it reaches your table.</p></div><p class="kind"><b>Maki · Uramaki</b>Seaweed outside · Rice outside</p><div class="row">${dish('maki-yasai')}${cut('yasai', 'Veggie tempura maki')}</div><div class="row">${cut('tori', 'Chicken tempura maki')}${dish('maki-tori')}</div><div class="row">${dish('maki-ebi')}${cut('ebi', 'Shrimp tempura maki')}</div></div>`],
	[`<div class="pg hero-pg"><b lang="ja" aria-hidden="true">ラーメン</b>${cut('clear', 'A bowl of clear ramen', 'big')}<h3>Ramen</h3><p>Noodles, chashu, egg, nori and spring onion. All you choose is the broth.</p></div>`,
		`<div class="pg bowls"><div class="row">${dish('clear')}${cut('clear', 'Clear ramen')}</div><div class="row">${cut('red', 'Red ramen')}${dish('red')}</div><div class="row">${dish('dark')}${cut('dark', 'Dark ramen')}</div><p class="note">The price depends on the bowl. Ask when you call.</p></div>`],
	[`<div class="pg cold"><div class="pour-in">${cut('kohi', 'Iced coffee under whipped cream')}<div><h3>Kōri Kōhī</h3><p>Iced coffee, cream on top</p><strong>220</strong></div></div>${flavours('kohi')}</div>`,
		`<div class="pg cold"><div class="pour-in">${cut('matcha', 'Iced matcha over strawberry')}<div><h3>Fruit Matcha</h3><p>Iced matcha, fruit purée</p><strong>260</strong></div></div>${flavours('matcha')}</div>`],
	[`<div class="pg also"><h3>Also from the kitchen</h3>${dish('soba')}${dish('katsu')}${cut('dark', '', 'big')}</div>`,
		`<div class="pg ring"><b lang="ja" aria-hidden="true">もしもし</b><h3>Hungry yet?</h3><ol><li>Tap + on whatever looks good.</li><li>Check your list.</li><li>Call us and read it out.</li></ol><a class="pill" href="tel:+918088889555">080888 89555</a></div>`],
	[poster('macro'), poster('karaage')],
	[poster('red'), poster('gyoza')],
	[poster('matcha'), poster('ramen')],
];
const OPEN = 5, N = SPREADS.length;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (x) => x * x * (3 - 2 * x), mix = (a, b, t) => a + (b - a) * t;
export const INTRO = 0.1; // the first tenth of the scroll: the book spins in, fanned out, and falls open

export function menu(root, { sound, go, light }) {
	const host = root.querySelector('.leaves'), slip = root.querySelector('.tally'), order = new Map();
	const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => [...r.querySelectorAll(s)];
	host.innerHTML = SPREADS.map((_, k) => `<li class="leaf"><div class="face">${SPREADS[(k + N - 1) % N][1]}<i></i></div><div class="face">${SPREADS[k][0]}<i></i></div></li>`).join('');
	const bk = book(host, light), faces = $$('.leaf').map((l) => [...l.children]), stand = $('.leaves');
	let posed = '', single = false, at = -1, shown = '';
	try {
		for (const [k, v] of JSON.parse(localStorage.getItem('td-list')) || []) if (DISHES[k] && v > 0) order.set(k, Math.min(20, v | 0));
	} catch { /* private window */ }

	/* ---------------------------------------------------------- the list */
	const total = () => {
		let lo = 0, hi = 0, ask = false, n = 0;
		for (const [k, v] of order) {
			const p = DISHES[k].price;
			n += v;
			if (p === null) ask = true;
			else (lo += v * (p[0] ?? p)), (hi += v * (p[1] ?? p));
		}
		const f = (x) => x.toLocaleString('en-IN');
		return { n, text: !lo ? (ask ? 'Ask us' : '₹0') : `₹${f(lo)}${hi > lo ? `–${f(hi)}` : ''}${ask ? ' + ask' : ''}` };
	};
	const list = $('.picked'), says = $('.tally [data-said]');
	function draw(id) {
		const t = total();
		$$('.qty', host).forEach((q) => {
			const v = order.get(q.dataset.id) || 0;
			q.classList.toggle('on', v > 0);
			$('b', q).textContent = v;
			$('[data-less]', q).tabIndex = v ? 0 : -1;
		});
		list.innerHTML = [...order].map(([k, v]) => `<li${k === id ? ' class="fresh"' : ''}><b>${v}</b><span>${DISHES[k].name.replace(' · Uramaki', '')}</span><em>${DISHES[k].price === null ? 'ask' : Array.isArray(DISHES[k].price) ? DISHES[k].price.map((p) => (p * v).toLocaleString('en-IN')).join('–') : (DISHES[k].price * v).toLocaleString('en-IN')}</em>${qty(k)}</li>`).join('');
		$$('.qty', list).forEach((q) => (q.classList.add('on'), ($('b', q).textContent = order.get(q.dataset.id))));
		slip.classList.toggle('has', t.n > 0);
		$$('[data-n]').forEach((e) => (e.textContent = t.n ? `${t.n} ${t.n === 1 ? 'thing' : 'things'}` : 'Your list'));
		$$('[data-total]').forEach((e) => (e.textContent = t.n ? t.text : ''));
		if (!t.n) slip.classList.remove('up'), $('[data-slip]').setAttribute('aria-expanded', false);
		try { localStorage.setItem('td-list', JSON.stringify([...order])); } catch { /* private window: keep it for this visit */ }
	}
	root.addEventListener('click', async (e) => {
		// A press that slips off the + onto its rim still counts as a +.
		const b = e.target.closest('button') || $('[data-more]', e.target.closest('.qty:not(.on)') || document.createElement('i'));
		if (!b) return;
		const id = b.closest('.qty')?.dataset.id;
		if (id) {
			const v = clamp((order.get(id) || 0) + ('more' in b.dataset ? 1 : -1), 0, 20), inList = b.closest('.picked');
			v ? order.set(id, v) : order.delete(id);
			draw(id);
			says.textContent = `${DISHES[id].name}: ${v}`;
			sound.clack('more' in b.dataset ? 1 : 0.5);
			// The row was redrawn under the keyboard's feet: put the focus back on the same button.
			if (inList) $(`.qty[data-id="${id}"] [data-${'more' in b.dataset ? 'more' : 'less'}]`, list)?.focus({ preventScroll: true });
		} else if ('spread' in b.dataset) go(place(+b.dataset.spread, +b.dataset.side || 0));
		else if ('page' in b.dataset) step(+b.dataset.page);
		else if ('slip' in b.dataset) b.setAttribute('aria-expanded', order.size > 0 && slip.classList.toggle('up'));
		else if ('clear' in b.dataset) order.clear(), draw(), (says.textContent = 'List cleared');
		else if ('list' in b.dataset) {
			const text = `${[...order].map(([k, v]) => `${v} × ${DISHES[k].name}`).join('\n')}\nAbout ${total().text}`, was = b.textContent;
			try { await navigator.clipboard.writeText(text); b.textContent = 'Copied!'; } catch { b.textContent = 'Couldn’t copy'; }
			setTimeout(() => (b.textContent = was), 1800);
		}
	});

	/* --------------------------------------------------------- the pages */
	const stops = () => (single ? OPEN * 2 : OPEN) - 1;
	/** Where on the scroll (0..1) a page lies open. */
	const place = (k, side = 0) => INTRO + ((1 - INTRO) * (single ? k * 2 + side : k)) / stops();
	const here = (m) => clamp(Math.round(((m - INTRO) / (1 - INTRO)) * stops()), 0, stops());
	let last = 0;
	const step = (d) => go(INTRO + ((1 - INTRO) * clamp(here(last) + d, 0, stops())) / stops());
	draw();
	return {
		step,
		stops,
		resize() {
			single = matchMedia('(max-width: 640px)').matches;
			shown = '';
		},
		/** Set the book for scroll position m. */
		update(m) {
			last = m;
			const q = clamp((m - INTRO) / (1 - INTRO)) * stops(), i = Math.floor(q), f = rest(q) - i, a = smooth(clamp(m / INTRO));
			let turn, pan = 0, k;
			if (!single) (turn = i + f), (k = Math.round(turn));
			else if (i % 2 === 0) (turn = i / 2), (pan = mix(0.5, -0.5, f)), (k = turn);
			else (turn = (i - 1) / 2 + f), (pan = mix(-0.5, 0.5, f)), (k = Math.round(turn));
			// Lying flat to be read, fanned out while anything turns.
			const lift = Math.sin(Math.PI * (turn % 1)), flat = a * (1 - lift * (single ? 0.35 : 0.8));
			bk.turn(turn - (1 - a) * 2.4, flat);
			const pose = `translateX(calc(${(pan * a).toFixed(4)} * var(--w))) scale(${(single ? mix(0.46, 1, a) : mix(0.84, 1, a)).toFixed(4)}) rotateX(${((1 - flat) * -7).toFixed(2)}deg)`;
			if (pose !== posed) stand.style.transform = posed = pose;
			const side = single ? (pan > 0 ? 0 : 1) : -1, now = `${a > 0.6 ? k : -1}/${side}`;
			if (now === shown) return;
			shown = now;
			faces.forEach(([r, l], j) => ((l.inert = !(a > 0.6 && j === k && side !== 1)), (r.inert = !(a > 0.6 && j === (k + 1) % N && side !== 0))));
			$$('.tabs [data-spread]').forEach((t) => t.setAttribute('aria-current', +t.dataset.spread === k));
			const tabs = $('.tabs'), on = tabs.children[k];
			if (on && tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: on.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' });
			const j = here(m);
			$('[data-page="-1"]').disabled = j === 0;
			$('[data-page="1"]').disabled = j === stops();
			$('[data-page-no]').textContent = j + 1;
			$('[data-pages]').textContent = stops() + 1;
			if (at !== k && at >= 0) sound.page?.();
			at = k;
		},
	};
}
