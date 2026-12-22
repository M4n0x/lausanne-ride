// Sight-line test used by the landmark tags (hud agent): node reports/hud/occlusion-check.mjs
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { CollisionWorld } from '../../src/physics/collision.js';
import { CONFIG } from '../../src/core/config.js';
import { registerColliders } from '../../src/world/buildings/colliders.js';
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
const { landmarks } = await assets.loadJSON('landmarks/landmarks.json');
const L = Object.fromEntries(landmarks.map((l) => [l.id, l]));
function blocked(cam, l) {
  const [x, y, z] = l.anchor; const dx = x - cam.x, dz = z - cam.z; const dist = Math.hypot(dx, dz); const end = dist - l.clear;
  if (end <= 3) return false;
  const n = Math.min(120, Math.ceil(end / 4));
  for (let i = 1; i <= n; i++) {
    const t = (3 + ((end - 3) * i) / n) / dist; const px = cam.x + dx * t, pz = cam.z + dz * t, py = cam.y + (y - cam.y) * t;
    if (hf.getHeight(px, pz) > py + 0.5) return 'terrain';
    const h = world.insideSolid(px, pz, py - 1); if (h && (h.kind === 'building' || h.kind === 'wall')) return h.id;
  }
  return false;
}
const cams = { 'cath-south (60,-855)': [60, -855], 'esc-bottom (-30,-860)': [-30, -860], 'riponne (-50,-1085)': [-50, -1085] };
for (const [name, [cx, cz]] of Object.entries(cams)) {
  const cam = { x: cx, z: cz, y: hf.getHeight(cx, cz) + 2.5 };
  console.log(name, ['chateau-saint-maire', 'rumine', 'cathedrale'].map((id) => `${id}: ${blocked(cam, L[id])}`).join(' | '));
}
