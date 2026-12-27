/**
 * Models and photographs the two red paper lanterns (akachochin) that hang outside the entrance.
 * With `npm run dev` running, open /tools/lantern.html and call bakeLanterns().
 */
import * as THREE from 'three';
import { studio } from '../src/gl/engine.js';

const R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
R.setClearColor(0, 0);
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 1.05;
const TALL = 1.36, RIBS = 15;

/** Half the outline of the paper: barrel-shaped, pinched a little at every bamboo hoop. The hoops are one long spiral. */
const wide = (y, a) => {
	const q = Math.abs(y) / TALL, base = 0.56 + 0.44 * Math.pow(Math.max(0, 1 - q ** 2.7), 0.52);
	const t = ((y / TALL) * 0.5 + 0.5) * RIBS + a / (Math.PI * 2), f = t - Math.floor(t);
	const puff = Math.pow(Math.sin(Math.PI * f), 0.62), wob = Math.sin(a * 5 + y * 9) * 0.0035 + Math.sin(a * 11 - y * 4) * 0.002;
	return base * (1 + wob) + 0.034 * puff - 0.012;
};
function paper() {
	const g = new THREE.CylinderGeometry(1, 1, TALL * 2, 360, 620, true), p = g.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const y = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)), r = wide(y, a);
		p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r);
	}
	g.computeVertexNormals();
	return g;
}

/** Brush lettering, top to bottom. The long-vowel mark stands upright, as it does in vertical Japanese. */
async function ink(text) {
	await document.fonts.load('400 200px "Potta One"', text);
	const c = document.createElement('canvas'), g = c.getContext('2d'), n = [...text].length, s = 1536 / n;
	c.width = 640;
	c.height = 1536;
	g.fillStyle = '#000';
	g.fillRect(0, 0, 640, 1536);
	g.fillStyle = '#fff';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	[...text].forEach((ch, i) => {
		g.save();
		g.translate(320, s * (i + 0.5));
		g.scale(1.42, 1.06);
		if (ch === 'ー') g.rotate(Math.PI / 2), g.scale(1, -1);
		const small = 'ょゃゅっ'.includes(ch);
		g.font = `400 ${s * (small ? 0.8 : 1.02)}px "Potta One"`;
		g.fillText(ch, small ? s * 0.1 : 0, small ? -s * 0.03 : 0);
		g.restore();
	});
	const t = new THREE.CanvasTexture(c);
	t.anisotropy = 8;
	return t;
}

const lit = (tx) => new THREE.ShaderMaterial({
	uniforms: { tx: { value: tx }, bulb: { value: new THREE.Vector3(0, -0.12, 0) } },
	vertexShader: 'varying vec3 P,N,W; void main(){ P=position; N=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); W=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
	fragmentShader: /* glsl */ `
	varying vec3 P,N,W; uniform sampler2D tx; uniform vec3 bulb;
	float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
	float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
	float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
	void main(){
		vec3 n=normalize(N), v=normalize(cameraPosition-W); float a=atan(P.x,P.z), r=length(P.xz);
		// Light from the bulb: falls off with distance, and reaches the paper square on in the middle only.
		vec3 d=P-bulb; float e=1.12/(.32+dot(d,d))*(.45+.55*max(0.,dot(normalize(P*vec3(1.,.25,1.)),normalize(d))));
		// Looking straight through towards the bulb it is brightest; paper blurs that into a soft bloom.
		vec3 q=cross(bulb-cameraPosition,-v); float hot=exp(-dot(q,q)*3.4), core=exp(-dot(q,q)*15.);
		float t=(P.y/${TALL.toFixed(3)}*.5+.5)*${RIBS}.+a/6.28318, f=fract(t), rib=min(f,1.-f);
		float hoop=smoothstep(.075,.02,rib), near=smoothstep(.34,.0,rib);
		// Long-fibred paper, pasted on in upright strips that overlap.
		float fib=fbm(vec2(a*34.,P.y*7.))*.6+fbm(vec2(a*9.+3.,P.y*46.))*.4, cloud=fbm(vec2(a*3.,P.y*2.4)+4.);
		float s=fract(a/6.28318*9.+.32+.012*vn(vec2(P.y*7.,2.))), seam=smoothstep(.0,.006,s)*smoothstep(.062,.05,s);
		float thin=(.74+.42*fib)*(.84+.32*cloud)*(1.-.24*seam)*(1.-.30*near)*(1.-.62*hoop);
		vec3 deep=vec3(.62,.020,.008), warm=vec3(1.25,.17,.022), glow=vec3(1.7,.62,.12);
		vec3 c=deep*(.10+.62*e)+warm*e*hot*.95+glow*core*.75; c*=thin;
		float edge=pow(1.-max(0.,dot(n,v)),2.2); c*=1.-.62*edge;
		// Lettering in sumi: a little light still gets through where the brush ran dry.
		vec2 uv=vec2(a/.98+.5,(P.y+.03)/2.14+.5); float m=0.;
		if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.&&P.z>0.) m=smoothstep(.35,.62,texture2D(tx,uv).r+(fbm(uv*vec2(60.,150.))-.5)*.16);
		c=mix(c,c*vec3(.035,.03,.03)+vec3(.006,.003,.002),m*(.93+.07*fib));
		// Evening light on the outside of the paper.
		vec3 L=normalize(vec3(-.55,.75,.62)); float k=max(0.,dot(n,L));
		c+=vec3(.34,.022,.012)*k*.17*(1.-m*.8)+vec3(.9,.72,.6)*pow(max(0.,dot(reflect(-L,n),v)),14.)*.055*(1.-hoop);
		gl_FragColor=vec4(c,1.);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
	}`,
});
const lathe = (pts, mat) => new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(90), 160), mat);
const tube = (pts, r, mat, n = 60) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, 10), mat);

async function lantern(text) {
	const g = new THREE.Group();
	const black = new THREE.MeshPhysicalMaterial({ color: '#140a07', roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.16, side: THREE.DoubleSide });
	const gold = new THREE.MeshStandardMaterial({ color: '#d79a2b', metalness: 1, roughness: 0.32 }), iron = new THREE.MeshStandardMaterial({ color: '#2a201b', metalness: 0.8, roughness: 0.42 });
	const red = new THREE.MeshStandardMaterial({ color: '#6d0d08', roughness: 0.95 }), cord = new THREE.MeshStandardMaterial({ color: '#5e0c09', roughness: 0.95 });
	g.add(new THREE.Mesh(paper(), lit(await ink(text))));
	for (const s of [1, -1]) {
		// A turned wooden cap, lacquered black, with a rolled lip and one gilt line
		const c = lathe([[0.5, -0.045], [0.592, -0.04], [0.612, -0.012], [0.594, 0.018], [0.578, 0.05], [0.578, 0.15], [0.59, 0.176], [0.6, 0.2], [0.584, 0.226], [0.53, 0.232], [0.49, 0.215]], black);
		c.position.y = s * (TALL - 0.005);
		c.scale.y = s;
		const line = new THREE.Mesh(new THREE.TorusGeometry(0.581, 0.0125, 14, 160), gold);
		line.rotation.x = Math.PI / 2;
		line.position.y = s * (TALL + 0.098);
		g.add(c, line);
	}
	// What you see of the inside from below
	const well = new THREE.Mesh(new THREE.CircleGeometry(0.5, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.42, 0.06), side: THREE.DoubleSide }));
	well.rotation.x = Math.PI / 2;
	well.position.y = -TALL - 0.14;
	g.add(well);
	const top = TALL + 0.2;
	g.add(tube([[-0.545, top - 0.06, 0], [-0.53, top + 0.2, 0], [-0.3, top + 0.42, 0], [0, top + 0.5, 0], [0.3, top + 0.42, 0], [0.53, top + 0.2, 0], [0.545, top - 0.06, 0]], 0.017, iron, 120));
	const hook = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 12, 40), iron);
	hook.position.y = top + 0.548;
	g.add(hook);
	// Two strands laid round each other
	for (const o of [0, Math.PI]) g.add(tube([...Array(80)].map((_, i) => [Math.cos(i * 0.62 + o) * 0.02, top + 0.59 + i * 0.022, Math.sin(i * 0.62 + o) * 0.02]), 0.021, cord, 420));
	// Knot and tassel
	const foot = -TALL - 0.235, knot = new THREE.Mesh(new THREE.SphereGeometry(0.062, 40, 24), red);
	g.add(tube([[-0.24, foot + 0.03, 0], [0, foot - 0.12, 0], [0.24, foot + 0.03, 0]], 0.012, cord), knot);
	knot.position.y = foot - 0.17;
	const neck = lathe([[0.03, -0.055], [0.052, -0.045], [0.056, 0], [0.052, 0.045], [0.03, 0.055]], gold);
	neck.position.y = foot - 0.27;
	g.add(neck);
	let seed = 5;
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	for (let i = 0; i < 150; i++) {
		const a = rnd() * 6.283, q = Math.sqrt(rnd()), x = Math.cos(a) * q, z = Math.sin(a) * q, y = foot - 0.31, l = 0.47 + rnd() * 0.035;
		const m = red.clone();
		m.color.multiplyScalar(0.72 + rnd() * 0.6);
		g.add(tube([[x * 0.036, y, z * 0.036], [x * 0.068, y - l * 0.35, z * 0.068], [x * 0.082 + (rnd() - 0.5) * 0.012, y - l, z * 0.082]], 0.0052, m, 12));
	}
	return g;
}

window.bakeLanterns = async (w = 620, h = 1140) => {
	const out = [], scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(17.8, w / h, 0.1, 60);
	scene.environment = studio(R);
	scene.environmentIntensity = 0.5;
	const under = new THREE.PointLight('#ff7a2a', 5, 4);
	under.position.set(0, -TALL - 0.6, 0.9);
	const key = new THREE.DirectionalLight('#ffe2c4', 1.5);
	key.position.set(-3, 4, 4);
	scene.add(under, key);
	cam.position.set(0, -1.7, 14.4);
	cam.lookAt(0, -0.1, 0);
	for (const [name, text] of [['lantern-ramen', 'らーめん'], ['lantern-gyoza', 'ぎょうざ']]) {
		const g = await lantern(text);
		g.rotation.y = name.endsWith('ramen') ? 0.16 : -0.16;
		scene.add(g);
		// Drawn at twice the size and brought down, so hoops and threads stay clean.
		R.setSize(w * 2, h * 2, false);
		R.render(scene, cam);
		const c = document.createElement('canvas'), x = c.getContext('2d');
		c.width = w;
		c.height = h;
		x.imageSmoothingQuality = 'high';
		x.drawImage(R.domElement, 0, 0, w, h);
		document.getElementById('o').append(c);
		const b = await new Promise((f) => c.toBlob(f, 'image/webp', 0.88));
		await fetch('/__still?name=' + name, { method: 'POST', body: b });
		out.push(`${name} ${Math.round(b.size / 1024)}KB`);
		scene.remove(g);
	}
	return out;
};
