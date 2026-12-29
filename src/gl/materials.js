/** Every surface on the site, described in code: no photo textures. See surface.js for how they work. */
import * as THREE from 'three';

import { NOISE, noiseCube, surface, makeTiles } from './surface.js';
export { NOISE, surface };

/* ---------- copper foil ornament, after the bowl on the printed menu ---------- */
function ornament() {
	const c = document.createElement('canvas');
	c.width = 2048;
	c.height = 512;
	const g = c.getContext('2d');
	g.fillStyle = '#000';
	g.fillRect(0, 0, 2048, 512);
	g.strokeStyle = g.fillStyle = '#fff';
	g.lineCap = 'round';
	const petal = (a, len, wid, fill) => {
		g.save();
		g.rotate(a);
		g.beginPath();
		g.moveTo(0, 0);
		g.bezierCurveTo(wid, -len * 0.35, wid * 0.8, -len * 0.8, 0, -len);
		g.bezierCurveTo(-wid * 0.8, -len * 0.8, -wid, -len * 0.35, 0, 0);
		fill ? g.fill() : g.stroke();
		g.restore();
	};
	const curl = (x, y, dir, s) => {
		g.save();
		g.translate(x, y);
		g.scale(dir * s, s);
		g.lineWidth = 9;
		g.beginPath();
		g.moveTo(0, 40);
		g.bezierCurveTo(60, 60, 130, 20, 120, -40);
		g.bezierCurveTo(112, -84, 52, -84, 52, -42);
		g.bezierCurveTo(52, -14, 88, -14, 88, -40);
		g.stroke();
		for (const [px, py, r] of [[70, 56, 0.9], [118, 6, 1.5], [30, 14, -0.6]]) {
			g.save();
			g.translate(px, py);
			petal(r, 52, 15, true);
			g.restore();
		}
		g.restore();
	};
	for (let i = 0; i < 4; i++) {
		const x = 256 + i * 512;
		g.save();
		g.translate(x, 300);
		g.lineWidth = 7;
		for (const a of [-1.45, 1.45, -1.05, 1.05]) petal(a, 128, 34, false);
		for (const a of [-0.68, 0.68]) petal(a, 140, 34, true);
		g.globalCompositeOperation = 'destination-out';
		for (const a of [-0.34, 0.34]) petal(a, 146, 36, true);
		g.globalCompositeOperation = 'source-over';
		for (const a of [-0.34, 0.34]) petal(a, 140, 28, true);
		g.globalCompositeOperation = 'destination-out';
		petal(0, 158, 36, true);
		g.globalCompositeOperation = 'source-over';
		petal(0, 150, 28, true);
		g.restore();
		curl(x + 128, 290, 1, 0.95);
		curl(x - 128, 290, -1, 0.95);
	}
	g.lineWidth = 6;
	for (const y of [92, 108, 404]) {
		g.beginPath();
		g.moveTo(0, y);
		g.lineTo(2048, y);
		g.stroke();
	}
	for (let x = 0; x < 2048; x += 64)
		for (const r of [30, 20, 10]) {
			g.lineWidth = 5;
			g.beginPath();
			g.arc(x + 32, 452, r, Math.PI, 0);
			g.stroke();
		}
	const t = new THREE.CanvasTexture(c);
	t.wrapS = THREE.RepeatWrapping;
	t.anisotropy = 8;
	return t;
}

export function createMaterials(renderer, { mobile = false } = {}) {
	makeTiles(renderer, mobile ? 256 : 512);
	const M = {};
	const time = { value: 0 };
	M.time = time;

	M.bowl = surface(
		'bowl',
		`
		float t = uv.y;
		float foil = texture2D(uFoil, vec2(uv.x*2., clamp((t-.17)/.33, 0., 1.))).r * step(.17,t) * step(t,.5);
		float speck = vn(p*90.);
		if (t < .545) {
			col = S(.055,.045,.045) * (.8+.5*speck); rough = .2;
			float wear = .82 + .18*smoothstep(.25,.5,fbm(p*14.));
			col = mix(col, S(.93,.56,.37), foil*wear); metal = foil*.8; rough = mix(rough, .36+.15*speck, foil); h = foil*.004; emi = S(.93,.50,.30)*foil*.13;
		} else {
			float k = smoothstep(.545,.62,t);
			col = mix(S(.32,.24,.11), S(.93,.89,.80), k) * (.93+.1*fbm(p*8.));
			rough = .16; h = fbm(p*5.)*.004;
		}
		float rim = smoothstep(.022,.012,abs(t-.545));
		col = mix(col, S(.90,.62,.30), rim); metal = max(metal, rim); rough = mix(rough,.24,rim);`,
		{ clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide },
		{ uFoil: { value: ornament() } },
		'uniform sampler2D uFoil;'
	);

	M.broth = surface(
		'broth',
		`
		float r = length(p.xz)/uR; float a = atan(p.z,p.x) + uT*.03;
		vec2 q = vec2(cos(a),sin(a))*r*1.02;
		q += .05*vec2(vn(vec3(q*3.,uT*.12)), vn(vec3(q*3.+9.,uT*.12)));
		float edge = smoothstep(.72,1.,r);
		float cloud = fbm(vec3(q*3.,uT*.05));
		col = mix(uDeep, uShal, edge*.7 + cloud*.45);
		float oil = 0., dome = 0.;
		for(int i=0;i<3;i++){
			float sc = i==0 ? 3.2 : (i==1 ? 6.5 : 13.);
			vec3 v = voro(q*sc + float(i)*17.3);
			float R = .12 + .34*v.z;
			float m = smoothstep(R+gPx*sc, R-.05-gPx*sc, v.x) * step(.52, v.z);
			oil = max(oil, m*(.55+.45*smoothstep(R*.5,R,v.x)));
			dome += m*sqrt(max(0., 1.-pow(v.x/R,2.)))*(.022/sc*5.);
		}
		col = mix(col, uOil, oil*.34);
		float fine = smoothstep(.0105,.0035,gPx), soft = gPx*30.; float flake = smoothstep(.80-soft*.4,.87+soft*.4, vn(vec3(q*34.,3.))) * smoothstep(.46,.6,cloud+.1)*mix(.45,1.,fine);
		col = mix(col, uFlake, flake*uSpice);
		h = (dome + .006*vn(vec3(q*4.,uT*.35)))*uWave; rough = .05 + flake*.2;
		alpha = mix(.97,.86,edge*.7);`,
		{ clearcoat: 0.4, clearcoatRoughness: 0.03, transparent: true, roughness: 0.06, specularIntensity: 0.45 },
		{
			uT: time,
			uR: { value: 1 },
			uDeep: { value: new THREE.Color('#5a2407') },
			uShal: { value: new THREE.Color('#b8641a') },
			uOil: { value: new THREE.Color('#e79a34') },
			uFlake: { value: new THREE.Color('#8f1a08') },
			uSpice: { value: 0.35 },
			uWave: { value: 1 }, // how much the surface ripples: seen from low down, ripples finer than a pixel turn to noise
		},
		'uniform float uT,uR,uSpice,uWave; uniform vec3 uDeep,uShal,uOil,uFlake;'
	);

	M.noodle = surface(
			'noodle',
			`float f = fbm(p*vec3(6.,2.5,6.)), k = vn(p*vec3(48.,20.,48.)); vec4 d = det(p, n, 3.);
			col = mix(S(.87,.68,.35), S(.965,.86,.60), f*1.2);
			float occ = smoothstep(.42,.73,p.y);
			col *= mix(vec3(.55,.36,.20), vec3(1.), occ);
			rough = .34-.13*k; gN = d.xyz*.09; gAO = mix(.45,1.,occ); gSss = S(.98,.74,.36)*.5*occ; gThin = S(1.,.80,.42)*.14*occ;`,
			{ detail: 'fibre' }
		);

	// Marinated outside, just-set white, jammy yolk with a wet centre.
	M.egg = surface(
		'egg',
		`float z = p.z/.52, r = length(vec2(p.x/(.40*(1.-.12*z)), z)), cut = step(.5, n.y)*step(-.03, p.y), w = fbm(p*7.), w2 = fbm(p*19.+3.);
		vec3 outer = mix(S(.86,.67,.45), S(.68,.44,.24), smoothstep(.25,.75,w)*.8); outer *= .94+.12*w2;
		vec3 white = mix(S(.965,.93,.87), S(.90,.80,.66), smoothstep(.78,.97,r + .10*(w-.45))*.7); white = mix(white, S(.74,.48,.26), smoothstep(.925,1.,r + .03*w2));
		white = mix(white, S(.95,.86,.70), smoothstep(.70,.58,r)*.6);
		float yr = .595 + .02*sin(atan(p.x,p.z)*2.+1.) + .035*(w-.45), y = smoothstep(yr+.008, yr-.014, r), jam = smoothstep(.57,.36, r + .10*(w-.45) + .03*(w2-.45));
		vec3 yolk = mix(S(.98,.71,.20), mix(S(.965,.52,.055), S(.90,.36,.03), w2*.9), jam); yolk = mix(S(.93,.60,.20), yolk, smoothstep(yr,yr-.05,r));
		col = mix(outer, mix(white, yolk, y), cut);
		vec4 d = det(p, n, mix(2.2, 3.2, y)); gN = d.xyz*mix(.16, mix(.10,.05+.22*(1.-jam),y), cut);
		rough = mix(.30, mix(.34, mix(.40,.22,jam), y), cut); h = cut*y*(1.-jam)*.004*w2;
		gCoat = mix(.8, mix(.30, .14+.2*jam, y), cut);
		gSss = mix(S(.86,.52,.27)*.5, mix(S(.95,.74,.52)*.45, S(1.,.42,.04)*.55, y), cut); gThin = S(.95,.70,.45)*.10;`,
		{ clearcoat: 0.8, clearcoatRoughness: 0.09, side: THREE.DoubleSide }
	);

	// Rolled pork belly: pink-brown meat, translucent fat, dark glazed edge.
	M.chashu = surface(
		'chashu',
		`seed = fract(seed + uv.x); float r = length(p.xz*vec2(1.,1.16))*2., a = atan(p.z,p.x) + seed*6.2832, face = smoothstep(.55,.85,abs(n.y));
		float wob = fbm(vec3(p.xz*2.2, seed*20.)), fine = fbm(vec3(p.xz*11., 4.+seed*9.)), tiny = fbm(vec3(p.xz*34., 1.+seed*5.));
		float layer = r*2.2 + a*.15915 + wob*1.0, band = abs(fract(layer)-.5), thick = .335 + .13*vn(vec3(p.xz*3.,seed*7.+2.));
		float fat = smoothstep(thick-.035, thick+.055, band + .045*(fine-.45)) * smoothstep(.12,.34,r);
		// Meat cut across the grain: small bundles, each with a thin pale wall, and a few threads of marbling.
		vec3 b = voro(p.xz*17. + 1.3*vec2(fine,wob)), b2 = voro(p.xz*41.); float wall = smoothstep(.11,.0,b.y-b.x), grain = smoothstep(.14,.0,b2.y-b2.x);
		float vein = smoothstep(.055,.0,abs(fbm(vec3(p.xz*5.,seed*13.+7.))-.46))*smoothstep(.40,.6,wob+.1); vec4 d = det(p, n, 2.);
		vec3 meat = mix(S(.45,.275,.175), S(.73,.545,.41), clamp(.34 + (b.z-.5)*.28 + (tiny-.45)*1.1 + (fine-.45)*.7, 0., 1.));
		meat = mix(meat, S(.83,.62,.48), wall*.20 + grain*.07); meat = mix(meat, S(.93,.80,.66), vein*.6); meat = mix(meat, S(.72,.48,.36), smoothstep(.7,.2,r)*.3);
		vec3 fatc = mix(S(.88,.70,.50), S(.97,.89,.76), clamp(fine*1.3,0.,1.));
		col = mix(meat, fatc, fat*.94);
		float sear = smoothstep(.50,.74, fbm(vec3(p.xz*3.2+seed*11., 2.)) + .20*smoothstep(.5,1.,r)); col = mix(col, S(.36,.155,.06), sear*.5*(1.-.45*fat));
		float rim = max(smoothstep(.84,.99,r+.05*(fine-.5)), 1.-face); col = mix(col, mix(S(.25,.095,.035), S(.45,.20,.08), fine), rim*.9);
		gN = d.xyz*mix(.13,.06,fat)*(.5+.5*face); h = face*fat*.003;
		rough = mix(.42,.24,fat)+.12*(tiny-.45); gCoat = .35+.5*fine; gCN = .5; gAO = 1.;
		gSss = mix(S(.74,.40,.24)*.32, S(.98,.70,.46)*.6, fat)*(1.-rim*.8);`, { clearcoat: 0.9, clearcoatRoughness: 0.16 });

	// Pressed seaweed: near black, green only where light gets through.
	M.nori = surface(
		'nori',
		`vec4 a = det(p.yxz, n.yxz, 1.7), b = det(p*1.0+3.7, n, 3.1); float f = fbm(p*vec3(7.,3.,7.)), g = fbm(p*vec3(26.,11.,26.)), hole = smoothstep(.30,.14,b.w*.6+a.w*.4);
		col = mix(S(.075,.10,.055), S(.23,.29,.13), clamp(a.w*b.w*1.5*(.6+.7*f) + (g-.45)*.35, 0., 1.)); col = mix(col, S(.30,.37,.14), hole*.5);
		gN = (a.yxz*.42 + b.xyz*.34); h = g*.0022; rough = .34 + .22*b.w; gAO = .8+.2*b.w; gCoat = .35+.5*a.w; gCN = .8; gThin = S(.26,.40,.10)*(.4+hole*.9); gSss = S(.13,.21,.06)*.45;`,
		{ detail: 'fibre', side: THREE.DoubleSide }
	);

	M.negi = surface(
		'negi',
		`float r = length(p.xz)/.075, g = smoothstep(.72,.98,r), k = vn(vec3(p.xz*40.,seed*9.)), a = atan(p.z,p.x), rib = vn(vec3(a*13., p.y*6., 2.));
		vec3 pale = mix(S(.90,.93,.72), S(.70,.84,.44), clamp(seed*.6+r*.5,0.,1.)), dark = mix(S(.20,.44,.10), S(.46,.67,.21), fract(seed*7.+.4));
		col = mix(pale, dark, g)*(.86+.12*k+.14*rib); vec4 d = det(p*3., n, 1.); gN = d.xyz*.16; h = rib*.0006; rough = .33; gCoat = .5;
		gSss = mix(S(.75,.90,.40), S(.35,.65,.12), g)*.6; gThin = S(.60,.85,.25)*.55;`,
		{ detail: 'fibre', side: THREE.DoubleSide }
	);

	// Braised cap, satin on top, with the star cut showing pale flesh.
	M.shiitake = surface(
		'shiitake',
		`float f = fbm(p*7.), g = fbm(p*23.), rr = length(p.xz), w = (.040 + .022*(f-.4))*smoothstep(.31,.05,rr) + .006;
		float cx = smoothstep(w,w-.012,abs(p.x+.01*sin(p.z*20.))), cz = smoothstep(w,w-.012,abs(p.z)), cut = max(cx,cz)*smoothstep(.27,.23,rr)*step(.04,p.y);
		vec4 d = det(p, n, 2.3); vec3 cap = mix(S(.21,.105,.05), S(.47,.27,.13), f*.7+d.w*.45); cap = mix(cap, S(.60,.40,.22), smoothstep(.60,.75,g)*.35); cap *= mix(1.,.62,smoothstep(.2,.31,rr));
		vec3 flesh = mix(S(.93,.83,.65), S(.78,.60,.38), d.w*.8);
		col = mix(cap, flesh, cut); gN = d.xyz*mix(.34,.5,cut); h = -cut*.010; rough = mix(.36+.16*d.w,.6,cut); gCoat = mix(.22+.4*f,.1,cut); gAO = mix(1.,.86,cut);
		gSss = mix(S(.45,.20,.08)*.35, S(.95,.72,.45)*.4, cut);`,
		{  }
	);

	// Thin wheat skin: steamed until a little see-through, seared gold where it stood in the pan.
	M.dough = surface(
		'dough',
		`float f = fbm(p*3.2+seed*30.), fine = fbm(p*13.+seed*11.); vec4 d = det(p, n, 2.2);
		col = mix(S(.90,.755,.52), S(.955,.865,.68), smoothstep(.25,.75,f));
		float belly = smoothstep(.07,.17,p.y)*smoothstep(.34,.18,p.y)*smoothstep(.58,.2,abs(p.x)); // the filling, just visible through the skin
		col = mix(col, S(.86,.70,.49), belly*(.16+.30*smoothstep(.45,.7,f)));
		float thin = smoothstep(.33,.43,p.y);
		float line = p.y + (f-.5)*.15 + (fine-.5)*.05, gold = smoothstep(.235,.04,line), brown = smoothstep(.105,-.01,line);
		float spots = smoothstep(.56,.70,fbm(p*vec3(9.,3.,9.)+seed*7.));
		col = mix(col, S(.93,.70,.36), gold*.85); col = mix(col, S(.74,.40,.12), smoothstep(.45,1.,gold)*.8); col = mix(col, S(.42,.18,.05), brown*(.30+.55*spots));
		float dust = smoothstep(.70,.80,fbm(p*31.+seed*5.))*(1.-gold); col = mix(col, S(.99,.96,.89), dust*.35);
		gN = d.xyz*mix(.055,.34,gold); rough = mix(.36,.42,gold)+.06*(d.w-.5); gCoat = mix(.62,.5,gold)*(.55+.6*f);
		float skin = 1.-gold; gSss = mix(S(.62,.27,.07)*.35, S(1.,.80,.54)*.5, skin); gThin = S(1.,.80,.50)*(.05+.34*thin)*skin;`,
		{ clearcoat: 0.7, clearcoatRoughness: 0.22 }
	);

	// Starch and pan juice fried to a film: glassy gold, holed by steam, darkest at the rim.
	M.lace = surface(
		'lace',
		`vec2 q = p.xz*15. + .35*vec2(vn(p*8.),vn(p*8.+5.));
		vec3 v = voro(q), v2 = voro(q*2.1+4.);
		float d = v.y-v.x, d2 = v2.y-v2.x, edge = uv.y; // 0 near the gyoza, 1 at the outer lip
		float hole = max(smoothstep(.26,.40,d)*step(.30,v.z), smoothstep(.34,.46,d2)*step(.62,v2.z))*smoothstep(.12,.42,edge);
		if (hole > .5 || edge > .70 + .30*vn(vec3(uv.x*22.,1.,2.))) discard;
		float f = fbm(p*9.), rim = smoothstep(.1,.5,hole); vec4 e = det(p, n, 3.);
		col = mix(S(.97,.77,.42), S(.83,.50,.17), clamp(f*.7+edge*.35,0.,1.)); col = mix(col, S(.58,.28,.08), rim*.6);
		gN = e.xyz*.3; rough=.30; gOcc=.3; emi = col*.10; gThin = S(1.,.70,.30)*.55; gSss = S(1.,.66,.26)*.4;`,
		{ detail: 'crust', side: THREE.DoubleSide }
	);

	M.celadon = surface(
		'celadon',
		`float t = uv.y; float inside = step(uIn, t);
		float rimd = abs(t-uIn);
		float st = vn(vec3(uv.x*170., t*3., 1.))*.6 + vn(vec3(uv.x*420.,t*6.,4.))*.4;
		float f = fbm(p*3.5);
		vec3 base = mix(S(.56,.63,.55), S(.73,.77,.69), f*1.2);
		vec3 pale = S(.90,.90,.82);
		float run = smoothstep(.02,.05,rimd)*smoothstep(.22,.06,rimd + (st-.5)*.16);
		col = mix(base, pale, run*.75);
		vec3 crackle = voro(p.xz*9.); float cr = smoothstep(.035,.0,crackle.y-crackle.x);
		col = mix(col, col*.72, cr*.5*inside);
		float brown = smoothstep(.052,.018,rimd + (st-.5)*.03)*mix(.45,1.,smoothstep(.009,.004,gPx));
		col = mix(col, S(.23,.13,.07), brown); rough = .16 + brown*.25; h = f*.005; vec4 dd = det(p, n, 1.4); gN = dd.xyz*.05;`,
		{ clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide },
		{ uIn: { value: 0.5 } },
		'uniform float uIn;'
	);

	// Ivory crackle glaze, broken once and mended with gold: kintsugi. The foot is left as bare clay.
	M.kin = surface(
		'kin',
		`float t = uv.y, a = atan(p.z, p.x), out1 = step(t, uIn); vec4 d = det(p, n, 1.2); float f = fbm(p*3.4);
		vec2 q = p.xz*1.05 + .16*vec2(vn(p*3.1), vn(p*3.1+9.)) + 3.7; vec3 v = voro(q);
		float gap = v.y - v.x, some = smoothstep(.36,.42, vn(vec3(p.xz*.9, 4.))), w = .020 + .016*vn(p*7.);
		float pw = gPx*1.1, gold = smoothstep(w+pw, w*.55-pw*.3, gap)*some*(1. - out1*smoothstep(.34,.27,t));
		vec3 c2 = voro(vec2(a*5.2, length(p.xz)*7. + p.y*4.)); float crack = smoothstep(.030,.0, c2.y-c2.x);
		col = mix(S(.89,.84,.73), S(.96,.93,.85), f*1.3); col = mix(col, S(.66,.55,.40), crack*.34);
		float lip = smoothstep(.035,.012, abs(t-uIn)); col = mix(col, S(.62,.43,.26), lip*.6);
		float clay = smoothstep(.235,.215, t + .010*vn(p*22.))*out1; col = mix(col, S(.40,.20,.11)*(.75+.5*d.w), clay);
		gold *= 1.-clay; col = mix(col, S(.98,.70,.30), gold); metal = gold; rough = mix(mix(.17,.75,clay), .26, gold);
		emi = S(.95,.60,.20)*gold*.10; h = gold*.0025 + f*.004; gN = d.xyz*mix(.05,.4,clay); gCoat = 1.-clay; gSss = S(.95,.85,.68)*.10*(1.-gold);`,
		{ clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide },
		{ uIn: { value: 0.5 } },
		'uniform float uIn;'
	);
	// Bamboo shoot, braised until it takes the colour of the broth.
	M.menma = surface('menma', `vec4 d = det(p, n, 1.8); float g = vn(vec3(p.x*2., p.y*26., p.z*26.)); col = mix(S(.55,.30,.10), S(.86,.62,.30), g*.6+d.w*.45); gN = d.xyz*.3; rough=.3; gCoat=.6; gSss = S(.9,.6,.25)*.35;`, { detail: 'fibre', clearcoat: 0.8, clearcoatRoughness: 0.15 });

	M.stone = surface(
		'stone',
		`float f = fbm(p*6.), sp = step(.86, vn(p*70.)); vec4 d = det(p, n, 1.6);
		col = mix(S(.10,.088,.082), S(.20,.18,.165), f) + sp*S(.30,.26,.22)*.35; gN = d.xyz*.38; rough=.44+.2*d.w; gCoat = .5+.5*f; gCN=.6;`,
		{ detail: 'grain', side: THREE.DoubleSide }
	);

	// Double-fried thigh: starch crust chipped into plates, pale on the ridges, dark in the cracks.
	M.karaage = surface(
		'karaage',
		`float f = fbm(p*4.2+seed*40.), g = fbm(p*12.+seed*9.), t = fbm(p*30.+seed*3.); vec4 d = det(p, n, 1.25), e = det(p+1.7, n, 3.2);
		float up = clamp(.42 + (d.w-.5)*.55 + (e.w-.5)*.25 + (g-.45)*1.1, 0., 1.);
		// Golden all over, deeper where it touched the pan, pale and powdery where the starch stayed dry.
		col = mix(S(.55,.245,.055), S(.88,.545,.165), smoothstep(.12,.72,up)); col = mix(col, S(.60,.265,.06), smoothstep(.47,.66,f)*.72);
		float dry = smoothstep(.50,.66, fbm(p*6.5+seed*17.+3.) + .22*(t-.45))*smoothstep(.35,.7,up); col = mix(col, S(.95,.80,.55), dry*.62);
		col = mix(col, S(.30,.11,.025), smoothstep(.22,.02,up)*.6);
		gN = d.xyz*.30 + e.xyz*.13; h = g*.010 + t*.0022; gAO = .66+.34*smoothstep(.0,.45,up); rough = mix(.36+.16*t, .72, dry); gCoat = .62*(1.-dry)*smoothstep(.62,.36,f); gCN = .7;
		gSss = S(.92,.42,.09)*.42; gThin = S(1.,.60,.20)*.13;`,
		{ detail: 'crust' }
	);

	M.lemon = surface(
		'lemon',
		`float r = length(p.yz)/.335, a = atan(p.y,p.z), flesh = step(.6,abs(n.x)), nseg = 10., sa = fract(a/6.28318*nseg + .5)-.5, wall = abs(sa)*r*.62;
		float seg = smoothstep(.018,.045,.31*r-wall)*smoothstep(.80,.76,r)*smoothstep(.07,.13,r);
		// Juice sacs: long cells pointing at the middle.
		vec3 v = voro(vec2(a*9.+floor(a/6.28318*nseg+.5)*3.1, r*3.6)); float sac = smoothstep(.0,.35,v.y-v.x);
		vec3 juice = mix(S(.96,.80,.20), S(.99,.88,.40), v.z*.5+sac*.5); vec3 pith = mix(S(.985,.96,.82), S(.96,.86,.44), smoothstep(.93,1.,r));
		vec4 d = det(p*1.0, n, 2.4); vec3 po = voro(vec2(a*r*13., p.x*34.)); float pore = smoothstep(.30,.05,po.x)*(1.-flesh); vec3 peel = mix(S(.90,.62,.04), S(.97,.79,.13), clamp(d.w*.6+fbm(p*5.)*.6,0.,1.))*(1.-.06*pore);
		col = mix(peel, mix(pith, juice, seg), flesh); gN = mix(d.xyz*.55, d.xyz*.12, flesh); h = flesh*seg*sac*.0022 - pore*.0012;
		rough = mix(.36, mix(.55,.12,seg), flesh); gCoat = mix(.8, .15+.85*seg, flesh); gSss = mix(S(.98,.66,.05)*.4, S(1.,.80,.16)*.7, flesh); gThin = S(1.,.80,.15)*.3;`,
		{ clearcoat: 0.8, clearcoatRoughness: 0.12, side: THREE.DoubleSide }
	);

	M.rice = surface('rice', `float k = vn(vec3(p.xy*40.,seed*60.)); col = mix(S(.90,.875,.80), S(.985,.975,.94), seed*.7+k*.3); rough=.26; gOcc=.42; gSss = S(.97,.91,.80)*.75; gThin = S(1.,.96,.88)*.35;`);
	M.sesame = surface('sesame', `col = seed > .42 ? mix(S(.86,.70,.42),S(.95,.84,.60),fract(seed*9.)) : S(.085,.07,.06); rough=.4; gSss = col*.15;`);

	M.riceCore = surface('riceCore', `vec4 d = det(p, n, 1.15); col = mix(S(.86,.82,.73), S(.98,.965,.925), smoothstep(.1,.7,d.w)); gN = d.xyz*.55; gOcc=.42; gAO = .75+.25*d.w; rough=.36; gSss = S(.97,.88,.72)*.4;`, { detail: 'grain' });

	M.salmon = surface(
		'salmon',
		`float w = p.x*19. + 2.2*vn(p*5.) + p.z*7., s = smoothstep(.80,.97, sin(w)*.5+.5); vec4 d = det(p, n, 2.6);
		col = mix(mix(S(.90,.34,.15),S(.97,.50,.26),d.w), S(.99,.82,.67), s*.85); gN = d.xyz*.16; rough=.22; gSss = S(1.,.36,.16)*.6; gThin = S(1.,.5,.28)*.2; h = -s*.0008;`,
		{ detail: 'fibre', clearcoat: 0.9, clearcoatRoughness: 0.1 }
	);

	M.avocado = surface('avocado', `vec4 d = det(p, n, 2.); float r = length(p.xz), e = smoothstep(.115,.185,r+.02*(d.w-.5)); col = mix(S(.95,.91,.58), S(.62,.76,.28), smoothstep(.05,.16,r)); col = mix(col, S(.30,.50,.12), e*.8); gN = d.xyz*.13; rough=.38; gSss = S(.80,.85,.25)*.5;`);

	M.kyuri = surface('kyuri', `vec4 d = det(p, n, 2.4); float r = length(p.xz), e = smoothstep(.155,.178,r); col = mix(mix(S(.86,.93,.68),S(.72,.86,.50),d.w), S(.13,.33,.08), e); gN = d.xyz*.18; rough=.24; gSss = S(.70,.90,.40)*.55;`);
	// Tempura fillings, cut through: shrimp, chicken, carrot.
	M.ebi = surface('ebi', `vec4 d = det(p, n, 2.6); float r = length(p.xz), a = atan(p.z,p.x), e = smoothstep(.068,.112,r+.022*(d.w-.5)), l = smoothstep(.55,.95,sin(a*3.+r*46.+2.*vn(p*18.))*.5+.5);
		col = mix(mix(S(.985,.90,.83),S(.97,.80,.70),d.w), S(.93,.42,.23), e*.9); col = mix(col, S(.96,.62,.46), l*(1.-e)*.45); gN = d.xyz*.15; rough=.24; gSss = S(1.,.62,.45)*.6; gThin = S(1.,.7,.55)*.2;`, { detail: 'fibre', clearcoat: 0.6, clearcoatRoughness: 0.16 });
	M.tori = surface('tori', `vec4 d = det(p, n, 2.9); float f = fbm(p*vec3(26.,9.,60.)); col = mix(S(.86,.72,.56), S(.975,.90,.78), clamp(d.w*.6+f*.6,0.,1.)); gN = d.xyz*.26; rough=.4; gSss = S(1.,.74,.52)*.45;`, { detail: 'fibre' });
	M.ninjin = surface('ninjin', `vec4 d = det(p, n, 2.4); col = mix(S(.90,.36,.05), S(.98,.55,.14), d.w); gN = d.xyz*.14; rough=.26; gSss = S(1.,.46,.08)*.6;`);
	M.tobiko = surface('tobiko', `col = mix(S(.96,.36,.05), S(.99,.56,.13), seed); rough=.14; gSss = S(1.,.42,.08)*.9; gThin = S(1.,.6,.2)*.6;`, { clearcoat: 1, clearcoatRoughness: 0.06 });
	M.mayo = surface('mayo', `col = mix(S(.98,.70,.40), S(.96,.50,.20), fbm(p*8.)); rough=.2; gSss = S(1.,.50,.18)*.5;`, { clearcoat: 0.9, clearcoatRoughness: 0.08 });

	M.soy = surface(
		'soy',
		`vec3 v = voro(p.xz*13.), w = voro(p.zx*21.+4.); float fl = step(.86,w.z)*smoothstep(.30,.14,w.x+.16*(vn(p*60.)-.5)), R = .08+.26*v.z, oil = smoothstep(R,R-.03,v.x)*step(.52,v.z), edge = smoothstep(.27,.37,length(p.xz));
		col = mix(S(.085,.026,.012), S(.34,.11,.025), edge); col = mix(col, S(.72,.24,.035), oil*.22); col = mix(col, S(.50,.12,.04), fl*.6);
		rough=.05+fl*.25;`,
		{ clearcoat: 0.22, clearcoatRoughness: 0.04, specularIntensity: 0.4 }
	);

	M.bamboo = surface(
		'bamboo',
		`vec4 d = det(p, n, 1.3); float g = vn(vec3(p.x*30.,p.y*1.6,p.z*30.)), node = smoothstep(.02,.0,abs(fract(p.y*.42+.2)-.5));
		col = mix(S(.69,.45,.22), S(.91,.72,.45), g*.55+d.w*.5)*(1.-.18*node); gN = d.xyz*.28; rough=.42; gSss = S(.85,.52,.22)*.2;`,
		{ detail: 'fibre' }
	);

	M.table = surface(
		'table',
		`vec3 q = p.xzy; float g = fbm(vec3(q.x*1.1, q.y*13. + 1.6*vn(vec3(q.xy*.9,0.)), 0.)); float pore = vn(vec3(q.x*5.,q.y*130.,1.));
		col = mix(S(.095,.055,.045), S(.24,.135,.095), g*g*1.5) * (.72+.4*pore);
		rough = .26 + .2*pore; h = pore*.003;`,
		{ clearcoat: 0.55, clearcoatRoughness: 0.16 }
	);
	M.board = surface(
		'board',
		`vec3 q=p.xzy; float g=fbm(vec3(q.x*.7,q.y*7.+1.8*vn(vec3(q.xy*.8,0.)),0.)); float pore=vn(vec3(q.x*3.,q.y*60.,1.));
		col=mix(S(.20,.092,.045),S(.36,.18,.088),g*1.15)*(.92+.12*pore); rough=.42+.12*pore; h=pore*.001;`,
		{ clearcoat: 0.2, clearcoatRoughness: 0.35 }
	);
	// Naruto: steamed fish cake with the pink whirl.
	M.naruto = surface(
		'naruto',
		`float r = length(p.xz)/.4, a = atan(p.z,p.x), face = smoothstep(.6,.9,abs(n.y)); vec4 d = det(p, n, 2.3); float w = fbm(p*9.);
		float t = r*2.15 - a/6.28318 + .05*(w-.45), line = smoothstep(.185,.085, abs(fract(t)-.5) + .05*(w-.45))*smoothstep(.80,.74,r)*smoothstep(.05,.12,r);
		col = mix(S(.945,.925,.875), S(.88,.84,.76), clamp(d.w*.5+(w-.35)*.7,0.,1.)); col = mix(col, mix(S(.86,.27,.40),S(.93,.47,.55),w), line*face*.9);
		gN = d.xyz*.20; h = face*(w*.0022 - line*.0012); rough=.36; gCoat=.45; gSss = mix(S(.98,.88,.78)*.5, S(1.,.45,.50)*.5, line*face);`,
		{  }
	);

	M.chili = surface('chili', `float f=fbm(p*4.), a=vn(vec3(p.x*3.,p.y*26.,p.z*26.)); vec4 d = det(p.yxz, n.yxz, 1.1); col=mix(S(.42,.012,.016),S(.80,.065,.03),clamp(f*1.1+a*.25,0.,1.)); col=mix(col,S(.78,.20,.05),smoothstep(-.30,-.47,p.x)*.45);
		gN = d.yxz*.16; rough=.26+.10*f; h=f*.007+a*.0016; gCoat=.62; gCN=.6; gSss = S(.95,.06,.02)*.4; gThin = S(1.,.10,.03)*.2;`, { detail: 'fibre', clearcoat: 1, clearcoatRoughness: 0.07 });

	M.stem = surface('stem', `vec4 d=det(p,n,2.); col=mix(S(.20,.36,.08),S(.48,.62,.20),d.w); gN=d.xyz*.4; rough=.46; gSss=S(.45,.70,.12)*.35;`, { detail: 'fibre' });

	M.lacquer = surface('lacquer', `float g = fbm(p*vec3(2.,2.,2.)); col = S(.075,.035,.035)*(.8+.5*g); rough=.16+.08*g;`, { clearcoat: 1, clearcoatRoughness: 0.06 });
	M.flute = new THREE.MeshStandardMaterial({ color: '#2a2020', roughness: 0.42 });
	M.flute.name = 'flute';
	M.marble = surface(
		'marble',
		`vec3 q=p.xzy*vec3(.55,.55,1.); float f=fbm(q*1.6); float v=abs(sin((q.x+q.y*.6)*2.2+f*7.)); float vein=smoothstep(.10,.0,v)*.6+smoothstep(.03,.0,v);
		col=mix(S(.74,.60,.50),S(.86,.75,.66),f); col=mix(col,S(.55,.40,.32),vein*.5); rough=.18+.1*f;`,
		{ clearcoat: 0.6, clearcoatRoughness: 0.1 }
	);
	M.leaf = surface(
		'leaf',
		`float f=vn(vec3(uv*vec2(3.,9.),seed*9.)); col=mix(S(.17,.34,.07),S(.62,.66,.16),clamp(seed*.9+f*.3-.1,0.,1.));
		col*=.75+.4*smoothstep(.0,.05,abs(uv.x-.5)); rough=.5; emi=col*.13;`,
		{ side: THREE.DoubleSide }
	);
	M.spruce = surface(
		'spruce',
		`float g=vn(vec3(p.x*85.,p.y*1.6,1.))*.55+fbm(vec3(p.x*24.,p.y*.8,3.))*.6; float r=length(p.xy*vec2(1.,.72));
		col=mix(S(.66,.30,.09),S(.88,.54,.22),g); col=mix(col,S(.16,.05,.02),smoothstep(.75,1.12,r)*.8); rough=.3; h=g*.0015;`,
		{ clearcoat: 1, clearcoatRoughness: 0.08 }
	);
	M.rosewood = surface('rosewood', `float g=fbm(vec3(p.x*30.,p.y*1.6,p.z*30.)); col=mix(S(.12,.05,.035),S(.30,.14,.08),g); rough=.36; h=g*.002;`, { clearcoat: 0.4, clearcoatRoughness: 0.2 });
	M.steel = new THREE.MeshStandardMaterial({ color: '#d9cdbd', metalness: 1, roughness: 0.25 });
	M.brass = new THREE.MeshStandardMaterial({ color: '#c98a4a', metalness: 1, roughness: 0.28 });

	M.wicker = surface(
		'wicker',
		`float a=uv.x*56., b=uv.y*30.; float w=max(smoothstep(.62,.9,abs(sin(a*3.1416))), smoothstep(.55,.85,abs(sin((b+step(.5,fract(a*.5))*.5)*3.1416))));
		float hole=(1.-smoothstep(.34,.46,length(vec2(fract(uv.x*7.)-.5,(fract(uv.y*3.2)-.5)*1.1))));
		if(w<.3 || hole>.5*step(.2,uv.y)*step(uv.y,.85)+.5) discard;
		col=mix(S(.42,.21,.08),S(.78,.48,.22),w); rough=.6; h=w*.01; emi=S(1.,.50,.16)*.16*w;`,
		{ side: THREE.DoubleSide }
	);

	/* drinks: one liquid shader, two recipes, tinted live by flavour */
	const drink = (name, body) =>
		surface(name, body, { clearcoat: 0.25, clearcoatRoughness: 0.3, roughness: 0.34 }, {
			uT: time,
			uA: { value: new THREE.Color('#5b2b12') },
			uB: { value: new THREE.Color('#f0dfc4') },
			uC: { value: new THREE.Color('#a6602a') },
		}, 'uniform float uT; uniform vec3 uA,uB,uC;');
	M.kohi = drink(
		'kohi',
		`float a=atan(p.z,p.x); float y=p.y/1.5;
		float s=fbm(vec3(cos(a)*1.4,y*2.1+a*.32,sin(a)*1.4)*1.5+vec3(0.,uT*.015,0.)); float s2=fbm(vec3(p.x*3.+s*3.,p.y*2.2,p.z*3.));
		float s3=fbm(vec3(p.x*9.+s2*5.,p.y*5.,p.z*9.+s*4.)); col=mix(uA,uB,smoothstep(.42,.60,s*.58+s2*.36+s3*.10+(y-.5)*.22)); col=mix(col,mix(uA,uB,.55),.35*smoothstep(.35,.7,s3));
		float drip=smoothstep(.575,.61,fbm(vec3(cos(a)*3.2,p.y*.9,sin(a)*3.2)+3.)); col=mix(col,uC,drip*.85); rough=.34; gSss=col*.5;`
	);
	M.matcha = drink(
		'matcha',
		`float a=atan(p.z,p.x); float y=p.y/1.5; float n1=fbm(vec3(p.x*3.4,p.y*2.4,p.z*3.4)+vec3(0.,uT*.01,0.))-.46; n1+=.12*(fbm(vec3(p.x*8.,p.y*4.,p.z*8.))-.46);
		vec3 g=mix(S(.33,.45,.10),S(.56,.64,.22),fbm(p*5.));
		col=mix(uA,uB,smoothstep(.20,.36,y+n1*.30)); col=mix(col,g,smoothstep(.50,.68,y+n1*.52)); rough=.34; gSss=col*.6;`
	);
	M.cream = surface('cream', `float d=smoothstep(.66,.74,fbm2(p*vec3(52.,52.,52.))+.16*fbm(p*4.)-.03)*smoothstep(.15,.7,n.y+.2); vec4 e=det(p,n,2.); col=mix(S(.99,.955,.885),uDust,d*uAmt*.85); gN=e.xyz*.10; rough=mix(.38,.7,d); gOcc=.6; gSss=S(.98,.86,.66)*.55*(1.-d); gThin=S(1.,.92,.78)*.25;`,
		{ sheen: 0.4, sheenColor: new THREE.Color('#fff0d8') }, { uDust: { value: new THREE.Color('#5a2f17') }, uAmt: { value: 1 } }, 'uniform vec3 uDust; uniform float uAmt;');
	// Glass over a flat page: opacity follows the reflections and the grazing edge.
	M.glass = new THREE.MeshPhysicalMaterial({ color: '#fdfaf4', roughness: 0.05, transparent: true, opacity: 1, envMapIntensity: 1.1, side: THREE.DoubleSide, depthWrite: false });
	M.glass.customProgramCacheKey = () => 'glass';
	M.glass.onBeforeCompile = (sh) => {
		sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
			float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.4);
			vec3 sp = totalSpecular; float lum = max(sp.r, max(sp.g, sp.b));
			// Two tall softboxes, the way a drinks photographer would light it.
			float nx = normal.x, up = smoothstep(.75,.3,abs(normal.y)), fr = gl_FrontFacing ? 1. : .25;
			float streak = (smoothstep(.13,.02,abs(nx+.60))*.4 + smoothstep(.04,.005,abs(nx+.38))*.2 + smoothstep(.08,.01,abs(nx-.76))*.3) * up * fr;
			outgoingLight = mix(outgoingLight*.8, vec3(1.,.985,.95), clamp(streak*1.3,0.,1.));
			diffuseColor.a = clamp(.025 + .34*edge + lum*.6 + streak, 0., .9);
			#include <opaque_fragment>`);
	};
	// Ice: clear in the middle, bright along its edges, a little frost inside.
	M.ice = new THREE.MeshPhysicalMaterial({ color: '#f4fbff', roughness: 0.12, transparent: true, opacity: 1, envMapIntensity: 1.1 });
	M.ice.customProgramCacheKey = () => 'ice';
	M.ice.onBeforeCompile = (sh) => {
		sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position;');
		sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <opaque_fragment>', `
			float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.7), lum = max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b));
			float frost = smoothstep(.30, .02, length(vQ*vec3(1.,1.5,1.) + .05*sin(vQ.zxy*31.)));
			outgoingLight = mix(outgoingLight, vec3(.97,1.,1.), .35);
			diffuseColor.a = clamp(.10 + .42*edge + lum*.7 + frost*.22, 0., .82);
			#include <opaque_fragment>`);
	};
	return M;
}

/** Slow, volumetric-looking steam on a camera-facing card. */
export function steam(w, h, strength = 0.22, tint = '#ffe6d2') {
	const m = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms: { uN3: noiseCube(), uT: { value: 0 }, uK: { value: strength }, uC: { value: new THREE.Color(tint) } },
		vertexShader: `varying vec2 v; void main(){ v=uv; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz)); gl_Position=projectionMatrix*c; }`,
		fragmentShader: `varying vec2 v; uniform float uT,uK; uniform vec3 uC; ${NOISE}
			void main(){ vec2 q=v; q.x+=(fbm2(vec3(v*vec2(2.,1.6)-vec2(0.,uT*.16),uT*.07))-.46)*.55*v.y;
			float n=fbm2(vec3(q.x*4.2,q.y*2.1-uT*.26,uT*.09)); n=smoothstep(.36,.78,n);
			float m=smoothstep(.5,.08,abs(q.x-.5))*smoothstep(.5,.34,abs(v.x-.5))*smoothstep(0.,.16,v.y)*smoothstep(1.,.25,v.y);
			gl_FragColor=vec4(uC,n*m*uK); }`,
	});
	const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
	mesh.renderOrder = 10;
	mesh.frustumCulled = false;
	return mesh;
}
