// debug: details whose anchor point is not on any wall of the building mesh (floating balconies / awnings)
// usage: node reports/facades/balc-float.mjs x,z,R
import * as THREE from 'three';
import assets from '../../src/core/assets.js';
import { Events } from '../../src/core/events.js';
import { CONFIG } from '../../src/core/config.js';
import layer from '../../src/world/buildings/index.js';
import { parseDetails } from '../../src/world/buildings/details.js';
const [cx, cz, R] = (process.argv[2] || '300,-810,250').split(',').map(Number);
const cam = new THREE.PerspectiveCamera(); cam.updateMatrixWorld();
const L = await layer.load({ THREE, assets, scene: new THREE.Scene(), camera: cam, config: CONFIG, quality: { shadows: false }, events: new Events(), state: 'loading', progress() {} });
const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz'));
const tris = [];
for (const g of L.groups) {
  const m = g.mesh.matrix, pos = g.full.attributes.position, ix = g.src.idx;
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let t = 0; t < ix.length / 3; t++) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ix[3 * t + k]).applyMatrix4(m);
    if (Math.hypot(v[0].x - cx, v[0].z - cz) > R + 50) continue;
    tris.push(new THREE.Triangle(v[0].clone(), v[1].clone(), v[2].clone()));
  }
}
const p = new THREE.Vector3(), q = new THREE.Vector3();
let n = 0; const bad = [];
for (let i = 0; i < d.n; i++) {
  if (Math.hypot(d.x[i] - cx, d.z[i] - cz) > R) continue; n++;
  // probe 0.3 m above the anchor (slab top / awning top sits on the wall)
  p.set(d.x[i], d.y[i] + 0.3, d.z[i]);
  let best = 1e9;
  for (const t of tris) { t.closestPointToPoint(p, q); const dd = q.distanceTo(p); if (dd < best) best = dd; }
  if (best > 0.5) bad.push([i, d.kind[i], d.building[i], +d.x[i].toFixed(1), +d.y[i].toFixed(1), +d.z[i].toFixed(1), +best.toFixed(2)]);
}
console.log('near', n, 'floating', bad.length);
for (const b of bad.slice(0, 40)) console.log(b.join(' '));
