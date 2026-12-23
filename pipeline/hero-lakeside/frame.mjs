// Dev helper: a footprint ring and the LOD2 triangles of a building in a rotated local frame (a along the axis,
// b across), with the terrain height at each ring vertex. node pipeline/hero-lakeside/frame.mjs <id> <deg> [ox oz]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { lod2Triangles } from '../heroes/lod2.mjs';
const [id, deg, ox = 0, oz = 0] = process.argv.slice(2).map(Number);
const th = (deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
const L = (x, z) => [(x - ox) * c + (z - oz) * s, -(x - ox) * s + (z - oz) * c];
import { loadHeightfield } from "./hf.mjs";
const hf = loadHeightfield();
const fps = parseFootprints(zlib.gunzipSync(fs.readFileSync('public/data/buildings/footprints.bin.gz')).buffer).filter((f) => f.id === id);
for (const f of fps) {
  const out = [];
  for (let i = 0; i < f.ring.length; i += 2) { const [a, b] = L(f.ring[i], f.ring[i + 1]); out.push(`${a.toFixed(1)},${b.toFixed(1)}${hf ? '@' + hf.getHeight(f.ring[i], f.ring[i + 1]).toFixed(1) : ''}`); }
  console.log('ring', f.yMin, f.yMax, out.join('  '));
}
