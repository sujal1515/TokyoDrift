/**
 * Paints the restaurant entrance shown while the site opens: sliding screens,
 * beam, sill, name board, lantern, paper, and the shadow of the ramen behind it.
 * With `npm run dev` running, open /tools/doors.html and call bakeDoors().
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { createMaterials } from '../src/gl/materials.js';
import * as X from '../src/gl/models.js';

const R = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
R.setPixelRatio(1);
const FRAG = /* glsl */ `
precision highp float;
varying vec2 v;
uniform vec2 jit;    // where in the pixel this pass looks
uniform vec2 size;   // of the piece, in units: a screen is 2 units tall
uniform float kind, W, RR, CY;
uniform sampler2D tx;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
float box(vec2 p, vec2 a, vec2 b){ vec2 c=(a+b)*.5, h=(b-a)*.5, d=abs(p-c)-h; return length(max(d,0.))+min(max(d.x,d.y),0.); }

float H, Sd, All; vec3 G; // height, distance inside the top piece, distance to any wood, grain: direction, seed, lacquer
void beam(float sd, float top, float bev, float dir, float seed, float lac){
	All=min(All,sd);
	if(sd<0.){ float k=clamp(1.+sd/bev,0.,1.), h=top-bev*.7*k*k; if(h>H){ H=h; Sd=sd; G=vec3(dir,seed,lac); } }
}
void screen(vec2 p, bool round){
	float s=p.x<0.?-1.:1., u=abs(p.x), b=round?1.:0.;
	if(!round){ u=mod(p.x,W); s=1.; }
	float circ=round?length(vec2(p.x,p.y-CY))-RR:1.;
	float id=s*3.+(round?0.:9.);
	beam(box(vec2(u,p.y),vec2(.002,0.),vec2(round?.036:.05,2.)),.050,.007,1.,id+1.,0.);
	beam(box(vec2(u,p.y),vec2(W-.052,0.),vec2(W-.002,2.)),.050,.007,1.,id+2.,0.);
	beam(box(vec2(u,p.y),vec2(.03,1.925),vec2(W-.04,2.)),.047,.007,0.,id+3.,0.);
	beam(box(vec2(u,p.y),vec2(.03,0.),vec2(W-.04,.095)),.047,.007,0.,id+4.,0.);
	beam(box(vec2(u,p.y),vec2(.03,.40),vec2(W-.04,.45)),.047,.006,0.,id+5.,0.);
	// The solid board along the foot, in planks
	float n=floor(W/.17), pw=(W-.08)/n, k=floor((u-.04)/pw), x0=.04+k*pw;
	if(u>.04&&u<W-.04) beam(box(vec2(u,p.y),vec2(x0+.0015,.09),vec2(x0+pw-.0015,.405)),.018,.005,1.,id+20.+k,0.);
	// Fine lattice, cut away for the round window
	float cut=round?-(circ-.012):-1.;
	float cols=floor(W/.2+.5), cw=(W-.08)/cols, cx=.04+floor((u-.04)/cw+.5)*cw;
	if(u>.06&&u<W-.06) beam(max(box(vec2(u,p.y),vec2(cx-.0075,.44),vec2(cx+.0075,1.93)),cut),.020,.004,1.,id+40.+floor(cx*30.),0.);
	float rh=(1.925-.45)/8., cy=.45+floor((p.y-.45)/rh+.5)*rh;
	if(p.y>.5&&p.y<1.88) beam(max(box(vec2(u,p.y),vec2(.03,cy-.0075),vec2(W-.04,cy+.0075)),cut),.022,.004,0.,id+70.+floor(cy*30.),0.);
	if(round) beam(abs(circ)-.021,.040,.012,2.,id+90.,1.);
}
void map(vec2 p){
	H=0.; Sd=0.; All=1.; G=vec3(0);
	if(kind<.5) screen(p-vec2(size.x*.5,0.),true);
	else if(kind<1.5) screen(p,false);
	else if(kind<2.5){ // the beam over the door
		beam(box(p,vec2(-9.,.07),vec2(99.,.86)),.09,.02,0.,3.,0.);
		beam(box(p,vec2(-9.,.80),vec2(99.,1.2)),.13,.03,0.,5.,0.);
		beam(box(p,vec2(-9.,-.1),vec2(99.,.10)),.12,.018,0.,7.,0.);
		float c=(floor(p.x/.62)+.5)*.62; beam(box(p,vec2(c-.075,.60),vec2(c+.075,.84)),.17,.022,2.5,floor(p.x/.62)+11.,0.);
	} else if(kind<3.5){ // the sill it slides in
		beam(box(p,vec2(-9.,.80),vec2(99.,1.05)),.10,.02,0.,21.,0.);
		beam(box(p,vec2(-9.,.62),vec2(99.,.77)),.10,.02,0.,22.,0.);
		beam(box(p,vec2(-9.,-.1),vec2(99.,.59)),.12,.03,0.,23.,0.);
	} else if(kind<4.5){ // the name board
		vec2 q=p-size*.5; float o=box(q,-size*.5+.05,size*.5-.05)-.03;
		beam(o,.10,.03,0.,31.,0.);
		beam(max(o,-(o+.055)),.13,.016,0.,33.,1.);
	}
}
vec4 lantern(vec2 p){ // paper over bamboo hoops, lit from inside
	vec2 q=p-size*.5; float hh=size.y*.36, r=size.x*.46*pow(max(0.,1.-pow(abs(q.y)/(hh*1.28),2.6)),.5);
	vec4 c=vec4(0);
	if(abs(q.y)<hh&&abs(q.x)<r){
		float nx=q.x/r, nz=sqrt(1.-nx*nx), rib=fract(q.y/hh*7.5+nx*nx*.12*sign(q.y)), bulge=sin(rib*3.14159);
		float inner=exp(-dot(q*vec2(1.5,1.),q*vec2(1.5,1.))*7.);
		vec3 a=mix(vec3(.17,.006,.003),vec3(.62,.052,.010),nz*.5+inner*.7);
		a+=vec3(1.,.40,.08)*inner*inner*.55; a*=.62+.42*bulge; a*=.9+.2*fbm(q*vec2(60.,18.));
		a*=mix(1.,.35,smoothstep(.09,0.,min(rib,1.-rib))); a+=vec3(.25,.12,.08)*pow(max(0.,nz*.7+nx*-.5),8.)*.35;
		c=vec4(a,smoothstep(0.,.012,r-abs(q.x)));
	}
	float cy=abs(q.y)-hh, cr=size.x*.27;
	if(cy>-.012&&cy<size.y*.055&&abs(q.x)<cr){ float nx=q.x/cr; c=vec4(mix(vec3(.018,.010,.008),vec3(.20,.12,.08),pow(max(0.,sqrt(1.-nx*nx)*.8-nx*.4),6.))+vec3(.5,.09,.01)*exp(-cy*90.)*.35,1.); }
	if(q.y>hh&&abs(q.x)<.007) c=vec4(.02,.012,.01,1.);
	if(q.y<-hh-size.y*.05&&q.y>-size.y*.5+.03){ float w=.012+.03*smoothstep(-hh-size.y*.05,-size.y*.5,q.y); if(abs(q.x)<w) c=vec4(vec3(.50,.05,.02)*(.6+.5*noise(vec2(q.x*260.,q.y*8.))),1.); }
	return c;
}
vec4 shade(vec2 p){
	if(kind>4.5) return lantern(p);
	map(p);
	float h=H, sd=Sd, all=All; vec3 g=G;
	if(all>0.) return vec4(.10,.035,.01, .55*exp(-all/.012)+.22*exp(-all/.05)); // paper darkens where the frame touches it
	float e=.0014; map(p+vec2(e,0.)); float hx=H; map(p+vec2(0.,e)); float hy=H;
	vec2 d=clamp(vec2(h-hx,h-hy)/e,-1.6,1.6);
	vec2 q=g.x<.5?p.yx:g.x<1.5?p.xy:g.x<2.2?vec2(length(vec2(p.x-size.x*.5,p.y-CY)),atan(p.x-size.x*.5,p.y-CY)):p;
	q+=g.y*vec2(3.17,7.71);
	float warp=fbm(vec2(q.x*4.,q.y*.8))*.07, rings=fbm(vec2((q.x+warp)*120.,q.y*1.1)), pores=noise(vec2(q.x*620.,q.y*16.)), tone=noise(vec2(g.y*5.3,1.7));
	vec3 w=mix(vec3(.017,.0062,.0036),vec3(.066,.025,.0115),smoothstep(.12,.88,rings))*(.78+.5*tone)*(.86+.22*pores);
	vec3 lac=vec3(.27,.017,.0065)*(.92+.12*fbm(q*vec2(9.,9.)));
	float gl=0.;
	w=mix(w,lac,g.z);
	if(kind>3.5&&g.z<.5){ // raised, gilded lettering
		vec2 t=p/size; float m=texture2D(tx,t).r, mx=texture2D(tx,t+vec2(.0016,0.)).r, my=texture2D(tx,t+vec2(0.,.0016*size.x/size.y)).r;
		gl=smoothstep(.45,.55,m); d+=vec2(m-mx,m-my)*4.5; w=mix(w*(1.-.55*smoothstep(.12,.5,m)),vec3(.46,.19,.026)*(.85+.3*fbm(p*40.)),gl);
	}
	d+=vec2(noise(q*vec2(300.,8.))-.5)*(g.x<.5?vec2(0.,.12):vec2(.12,0.))*(1.-g.z)*(1.-gl);
	vec3 n=normalize(vec3(d,1.)), L=normalize(vec3(-.42,.72,.66)), V=vec3(0.,0.,1.);
	float sh=0.; for(int i=1;i<9;i++){ float s=float(i)*.0045; map(p+L.xy*s); sh=max(sh,smoothstep(0.,.006,H-(h+s*L.z*.9))); }
	float dif=max(0.,dot(n,L))*(1.-.72*sh), sp=pow(max(0.,dot(reflect(-L,n),V)),mix(18.,46.,max(g.z,gl)))*(1.-sh);
	vec3 c=w*(.36+1.65*dif)+sp*mix(vec3(.055,.038,.026),vec3(.34,.24,.16),max(g.z,gl*.9));
	if(kind<1.5) c+=vec3(1.,.34,.06)*.20*exp(all/.0045)+w*vec3(2.,.9,.3)*.9*exp(all/.03); // light from inside creeps round the edges
	return vec4(c,1.);
}
vec3 aces(vec3 x){ return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec4 c=shade((v+jit)*size); gl_FragColor=vec4(aces(c.rgb*1.5)*c.a,c.a)/16.; }`;
const mat = new THREE.ShaderMaterial({
	vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: FRAG, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false,
	uniforms: { jit: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, kind: { value: 0 }, W: { value: 1 }, RR: { value: 0.5 }, CY: { value: 1.2 }, tx: { value: null } },
});
const quad = new FullScreenQuad(mat);
const develop = new FullScreenQuad(new THREE.ShaderMaterial({
	vertexShader: mat.vertexShader, blending: THREE.NoBlending, transparent: true, uniforms: { t: { value: null } },
	fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ vec4 s=texture2D(t,v); gl_FragColor=vec4(pow(s.rgb/max(s.a,1e-4),vec3(1./2.2)),s.a); }',
}));

async function keep(name, src, q = 0.86) {
	const c = document.createElement('canvas');
	c.width = src.width;
	c.height = src.height;
	c.getContext('2d').drawImage(src, 0, 0);
	document.getElementById('o').append(c);
	const b = await new Promise((f) => c.toBlob(f, 'image/webp', q));
	await fetch('/__still?name=' + name, { method: 'POST', body: b });
	return `${name} ${c.width}x${c.height} ${Math.round(b.size / 1024)}KB`;
}
async function piece(name, w, h, units, set) {
	const u = mat.uniforms;
	u.size.value.set(units * (w / h), units);
	Object.entries(set).forEach(([k, v]) => (u[k].value = v));
	R.setSize(w, h, false);
	const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
	R.setClearColor(0, 0);
	R.setRenderTarget(rt);
	R.clear();
	R.autoClear = false;
	await R.compileAsync(quad._mesh, new THREE.OrthographicCamera());
	// Sixteen looks per pixel, a strip at a time, so the graphics card is never held up for long.
	for (let i = 0; i < 16; i++) {
		u.jit.value.set(((i % 4) - 1.5) / 4 / w, ((i >> 2) - 1.5) / 4 / h);
		for (let y = 0; y < h; y += 400) {
			rt.scissorTest = true;
			rt.scissor.set(0, y, w, 400);
			R.setRenderTarget(rt);
			quad.render(R);
		}
		await new Promise((f) => setTimeout(f));
	}
	R.autoClear = true;
	R.setRenderTarget(null);
	develop.material.uniforms.t.value = rt.texture;
	develop.render(R);
	const said = await keep(name, R.domElement);
	rt.dispose();
	return said;
}
/** Lettering for the name board: white on black, a little soft so its edge can be lit. */
async function lettering(w, h) {
	await document.fonts.load('900 100px "Londrina Solid"', 'TOKYO DRIFT');
	const c = document.createElement('canvas'), g = c.getContext('2d');
	c.width = w;
	c.height = h;
	g.fillRect(0, 0, w, h);
	g.filter = 'blur(3px)';
	g.fillStyle = '#fff';
	g.textAlign = 'center';
	g.textBaseline = 'alphabetic';
	g.font = `900 ${h * 0.6}px "Londrina Solid"`;
	const m = g.measureText('TOKYO DRIFT'), k = Math.min(1.12, (w * 0.8) / m.width);
	g.setTransform(k, 0, 0, 1, w / 2, h / 2 + m.actualBoundingBoxAscent / 2);
	g.fillText('TOKYO DRIFT', 0, 0);
	return new THREE.CanvasTexture(c);
}
function washi(n = 768) {
	const c = document.createElement('canvas'), g = c.getContext('2d');
	c.width = c.height = n;
	let s = 11;
	const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
	g.fillStyle = '#fff';
	g.fillRect(0, 0, n, n);
	for (let i = 0; i < 90; i++) { // cloudiness, wrapped so it tiles
		const x = r() * n, y = r() * n, q = 50 + r() * 130, a = 0.02 + r() * 0.035;
		for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
			const f = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q);
			f.addColorStop(0, `rgba(120,70,30,${a})`);
			f.addColorStop(1, 'rgba(120,70,30,0)');
			g.fillStyle = f;
			g.fillRect(x + dx - q, y + dy - q, 2 * q, 2 * q);
		}
	}
	for (let i = 0; i < 620; i++) { // long mulberry fibres
		const x = r() * n, y = r() * n, a = r() * 6.28, l = 14 + r() * 60, b = (r() - 0.5) * 1.4;
		g.strokeStyle = `rgba(110,62,26,${0.05 + r() * 0.13})`;
		g.lineWidth = 0.5 + r() * 1.1;
		for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
			g.beginPath();
			g.moveTo(x + dx, y + dy);
			g.quadraticCurveTo(x + dx + Math.cos(a) * l * 0.5, y + dy + Math.sin(a) * l * 0.5, x + dx + Math.cos(a + b) * l, y + dy + Math.sin(a + b) * l);
			g.stroke();
		}
	}
	return c;
}
/** The real 3D bowl and lifted noodles, flattened to the shadow they throw on the paper. */
async function shadows() {
	const M = createMaterials(R, {}), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-2.4, 2.4, 4.4, -0.4, -20, 20), w = 1000, h = 1000, out = [];
	cam.position.set(0, 0.35, 5);
	cam.lookAt(0, 0, 0);
	scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: '#2a0f06', side: THREE.DoubleSide });
	const bowl = X.ramen(M, { spoonOn: false }).group;
	bowl.rotation.y = 0.35;
	const lift = new X.Lift(M, 46), hand = new THREE.Vector3(0, 2.9, 0), up = new THREE.Group();
	for (let i = 0; i < 260; i++) lift.step(hand, 0.016, i * 0.016);
	lift.draw();
	up.add(lift.mesh);
	[[0.055, 0], [-0.055, 0.075]].forEach(([y, a]) => {
		const s = X.chopstick(M, 3.7, 0.052);
		s.rotation.z = Math.PI / 2 + a * 0.6;
		s.position.set(1.12, y + 0.02, 0);
		const k = new THREE.Group();
		k.add(s);
		k.rotation.z = 0.2;
		k.position.copy(hand);
		up.add(k);
	});
	for (const [name, o, blur] of [['shade-bowl', bowl, 5], ['shade-lift', up, 6]]) {
		scene.clear();
		scene.add(o);
		R.setSize(w, h, false);
		R.setClearColor(0, 0);
		R.clear();
		R.render(scene, cam);
		const c = document.createElement('canvas'), g = c.getContext('2d');
		c.width = c.height = 640;
		g.filter = `blur(${blur}px)`;
		g.drawImage(R.domElement, 0, 0, 640, 640);
		out.push(await keep(name, c, 0.8));
	}
	return out;
}
const PIECES = {
	'door-pair': () => piece('door-pair', 1712, 1600, 2, { kind: 0, W: 1.07, RR: 0.6, CY: 1.22 }),
	'door-pair-tall': () => piece('door-pair-tall', 1000, 1800, 2, { kind: 0, W: 0.5555, RR: 0.46, CY: 1.18 }),
	'door-side': () => piece('door-side', 856, 1600, 2, { kind: 1, W: 1.07 }),
	'door-beam': () => piece('door-beam', 1984, 320, 1, { kind: 2 }),
	'door-sill': () => piece('door-sill', 1600, 200, 1, { kind: 3 }),
	'door-sign': async () => piece('door-sign', 1200, 288, 1, { kind: 4, tx: await lettering(1200, 288) }),
	'door-lantern': () => piece('door-lantern', 520, 800, 1.6, { kind: 5 }),
	washi: () => keep('washi', washi(), 0.7),
	shadows,
};
/** bakeDoors() paints everything; bakeDoors('door-sign') just the one. */
window.bakeDoors = async (...names) => {
	const out = [];
	for (const n of names.length ? names : Object.keys(PIECES)) out.push(await PIECES[n]());
	return out;
};
