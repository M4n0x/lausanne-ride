import * as THREE from 'three';
import assets from '../../src/core/assets.js';
import { Events } from '../../src/core/events.js';
import { CONFIG } from '../../src/core/config.js';
import layer from '../../src/world/buildings/index.js';
const [x0, x1, z0, z1] = process.argv.slice(2).map(Number);
const cam = new THREE.PerspectiveCamera(); cam.updateMatrixWorld();
const L = await layer.load({ THREE, assets, scene: new THREE.Scene(), camera: cam, config: CONFIG, quality: { shadows: false }, events: new Events(), state: 'loading', progress() {} });
const h = {};
const v = new THREE.Vector3();
for (const g of L.groups) {
  const p = g.full.attributes.position, c = g.full.attributes.aCol, e = g.full.attributes.aExt;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(g.mesh.matrix);
    if (v.x < x0 || v.x > x1 || v.z < z0 || v.z > z1) continue;
    const info = c.array[4 * i + 3], kind = info >> 6;
    if (kind !== 0) continue;
    const w = e.array[4 * i + 3];
    const k = `era${w >> 13} rgb${c.array[4 * i]},${c.array[4 * i + 1]},${c.array[4 * i + 2]}`;
    h[k] = (h[k] || 0) + 1;
  }
}
console.log(Object.entries(h).sort((a, b) => b[1] - a[1]).slice(0, 15));
