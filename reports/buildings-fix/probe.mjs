// Probe building colliders around robot spots (buildings-fix agent).
// node reports/buildings-fix/probe.mjs <stuck.json> <rank> [rank...]
import fs from 'node:fs';
import { CONFIG } from '../../src/core/config.js';
import assets from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { CollisionWorld } from '../../src/physics/collision.js';
import { registerColliders } from '../../src/world/buildings/colliders.js';

const stuck = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
await registerColliders(world, { assets, heightfield: hf, config: CONFIG });
const roads = JSON.parse(fs.readFileSync(new URL('../../public/data/roads/roads.json', import.meta.url))).ways;
const byId = new Map(roads.map((w) => [w.id, w]));
for (const r of process.argv.slice(3).map(Number)) {
  const c = stuck.clusters.find((k) => k.rank === r);
  if (!c) continue;
  const y = hf.getHeight(c.x, c.z);
  console.log(`#${r} ${c.cat} ${c.blocker.id} (${c.x}, ${c.z}) h=${c.heading} ground ${y.toFixed(1)} way ${c.ways.map((w) => w.id + ':' + w.kind).join(',')}`);
  const inside = world.insideSolid(c.x, c.z, y);
  console.log('  insideSolid', inside ? `${inside.id} y ${inside.yMin.toFixed(1)}..${inside.yMax.toFixed(1)}` : null);
  for (const dh of [-0.6, -0.3, 0, 0.3, 0.6]) {
    const h = c.heading + dh;
    const hit = world.raycast(c.x, c.z, Math.sin(h), -Math.cos(h), 8, y);
    console.log(`  ray ${dh >= 0 ? '+' : ''}${dh}: ${hit ? `${hit.kind} ${hit.id} at ${hit.dist.toFixed(2)}` : '-'}`);
  }
  // along the way: solid samples
  const w = byId.get(c.ways[0]?.id);
  if (w) {
    let best = 1e9, bi = 0;
    for (let i = 0; i < w.pts.length / 2; i++) {
      const d = Math.hypot(w.pts[2 * i] - c.x, w.pts[2 * i + 1] - c.z);
      if (d < best) { best = d; bi = i; }
    }
    const s = [];
    for (let i = Math.max(0, bi - 3); i < Math.min(w.pts.length / 2, bi + 4); i++) {
      const x = w.pts[2 * i], z = w.pts[2 * i + 1];
      const p = world.insideSolid(x, z, hf.getHeight(x, z));
      s.push(`(${x.toFixed(1)},${z.toFixed(1)})${p ? '#' + p.id : ''}`);
    }
    console.log('  way nodes', s.join(' '));
  }
}
