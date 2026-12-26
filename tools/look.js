/** Contact sheet: every piece close up, under exactly the light the site uses. look('egg,maki') */
import * as THREE from 'three';
import { createMaterials } from '../src/gl/materials.js';
import { studio, makeRenderer } from '../src/gl/engine.js';
import { lights } from '../src/gl/views.js';
import { occlude } from '../src/gl/surface.js';
import * as X from '../src/gl/models.js';

const R = makeRenderer({ preserveDrawingBuffer: true }), M = createMaterials(R), env = studio(R);
R.shadowMap.autoUpdate = true;
const out = document.getElementById('c'), g = out.getContext('2d');
const whole = {
	ramen: () => X.ramen(M).group, plate: () => X.gyozaPlate(M).group, bowlk: () => X.karaageBowl(M).group, roll: () => X.makiPlate(M).group,
	kohi: () => X.drink(M, 'kohi', false).group, matcha: () => X.drink(M, 'matcha', false).group,
};
window.look = (list, { cols = 4, w = 420, h = 360, pitch = 0.6, yaw = 0.4, tone, ex = 1, zoom = 1, bg = '#ff6201' } = {}) => {
	const kinds = list.split(','), rows = Math.ceil(kinds.length / cols), t0 = performance.now();
	out.width = cols * w;
	out.height = rows * h;
	g.fillStyle = bg;
	g.fillRect(0, 0, out.width, out.height);
	R.setSize(w, h, false);
	if (tone) R.toneMapping = THREE[tone + 'ToneMapping'];
	R.toneMappingExposure = ex;
	kinds.forEach((k, i) => {
		const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, w / h, 0.1, 50), o = whole[k] ? whole[k]() : X.loose(M, k);
		s.environment = env;
		lights(s, { size: 2.2 });
		s.add(o);
		occlude(R, o, k, { floating: !whole[k] });
		const b = new THREE.Box3().setFromObject(o, true), m = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2;
		const d = (r / Math.sin((12 * Math.PI) / 180) / zoom) * 0.92;
		c.position.set(m.x + Math.sin(yaw) * Math.cos(pitch) * d, m.y + Math.sin(pitch) * d, m.z + Math.cos(yaw) * Math.cos(pitch) * d);
		c.lookAt(m);
		R.render(s, c);
		g.drawImage(R.domElement, (i % cols) * w, Math.floor(i / cols) * h);
	});
	return Math.round(performance.now() - t0) + ' ms';
};
window.THREE = THREE;
window.ready = 1;
