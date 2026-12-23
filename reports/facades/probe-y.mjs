// debug: distinct vertex heights (and u) of wall vertices in an x/z box: node reports/facades/probe-y.mjs x0 x1 z0 z1
import * as THREE from 'three';
import assets from '../../src/core/assets.js';
import { Events } from '../../src/core/events.js';
import { CONFIG } from '../../src/core/config.js';
import layer from '../../src/world/buildings/index.js';
const [x0, x1, z0, z1] = process.argv.slice(2).map(Number);
const cam = new THREE.PerspectiveCamera(); cam.updateMatrixWorld();
const L = await layer.load({ THREE, assets, scene: new THREE.Scene(), camera: cam, config: CONFIG, quality: { shadows: false }, events: new Events(), state: 'loading', progress() {} });
const v = new THREE.Vector3();
const ys = new Map(); let tri = 0;
for (const g of L.groups) {
  const p = g.full.attributes.position, c = g.full.attributes.aCol, ix = g.src.idx;
  for (let t = 0; t < ix.length / 3; t++) {
    let inside = true; const P = [];
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, ix[3 * t + k]).applyMatrix4(g.mesh.matrix); P.push(v.clone()); if (v.x < x0 || v.x > x1 || v.z < z0 || v.z > z1) inside = false; }
    if (!inside) continue;
    const kind = c.array[4 * ix[3 * t] + 3] >> 6; if (kind === 0) continue;
    tri++;
    for (const q of P) { const k = q.y.toFixed(2); ys.set(k, (ys.get(k) || 0) + 1); }
  }
}
console.log('wall tris', tri);
console.log([...ys.entries()].sort((a, b) => a[0] - b[0]).map(([y, n]) => `${y}:${n}`).join(' '));
