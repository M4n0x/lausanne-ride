#!/usr/bin/env node
// Where the drawn ground stands above the drawn roof of a house: triangles of the hill that come out through the tiles (w19, report 77).
// Looks at every HALF m inside the footprints; ground and walls' cuts as in the game, roofs from the shipped mesh.
//
//   node tools/ground-over-roofs.mjs [--box x0,z0,x1,z1] [--grid heights.f32] [--walls walls.json.gz] [--fronts fronts.json.gz] [--json]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';
import { Heightfield } from '../src/core/heightfield.js';
import { loadJSON } from '../src/core/assets.js';
import { parseWalls, WALLS_FILE } from '../src/world/walls/format.js';
import { prepareWallCuts } from '../src/world/walls/cut.js';
import { parseFronts, FRONTS_FILE } from '../src/world/walls/fronts.js';
import { REPLACED } from './ghost-walls.mjs';

const HALF = 0.5, OVER = 0.05;     // m: grid of the look; the ground may touch the roof by this much
const zipped = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));

export async function ground({ grid, walls, fronts } = {}) {
  const hf = await Heightfield.load('terrain/', { cuts: false });
  if (grid) { const b = fs.readFileSync(grid); hf.data = hf.grid = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
  const w = walls ? zipped(walls) : await loadJSON(WALLS_FILE), metro = await loadJSON('metro/metro.json');
  const f = fronts ? zipped(fronts) : await loadJSON(FRONTS_FILE);
  hf.cutWalls(null, prepareWallCuts(hf.meta, parseWalls(w), metro.lines.flatMap((l) => l.tracks), parseFronts(f)));
  return hf;
}

/** [{ id, x, z, roof, ground }]: points of the drawn roofs that lie under the ground. */
export async function buried(hf, box = [-1249, -1499, 1249, 1499]) {
  const { byId, chunks, decode } = await loadBuildings(), out = [];
  for (const [id, runs] of byId) {
    if (REPLACED.has(id)) continue;
    const top = new Map();        // cell -> highest roof there
    for (const [ci, s0, n] of runs) {
      const { pos, idx, o, s } = decode(chunks[ci]);
      for (let t = s0; t < s0 + n; t++) {
        const [a, b, c] = [0, 1, 2].map((k) => { const v = 4 * idx[3 * t + k]; return [o[0] + pos[v] * s, o[1] + pos[v + 1] * s, o[2] + pos[v + 2] * s]; });
        const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        if (ny <= 0.3 * Math.hypot(nx, ny, nz)) continue;
        const [x0, x1] = [Math.max(box[0], Math.min(a[0], b[0], c[0])), Math.min(box[2], Math.max(a[0], b[0], c[0]))];
        const [z0, z1] = [Math.max(box[1], Math.min(a[2], b[2], c[2])), Math.min(box[3], Math.max(a[2], b[2], c[2]))];
        for (let i = Math.ceil(x0 / HALF); i * HALF <= x1; i++) for (let j = Math.ceil(z0 / HALF); j * HALF <= z1; j++) {
          const x = i * HALF, z = j * HALF, y = a[1] - (nx * (x - a[0]) + nz * (z - a[2])) / ny;
          const e = (p, q) => (q[2] - p[2]) * (x - p[0]) - (q[0] - p[0]) * (z - p[2]);
          if (e(a, b) < -1e-6 || e(b, c) < -1e-6 || e(c, a) < -1e-6) continue;
          const k = i * 10007 + j, was = top.get(k);
          if (!was || was[2] < y) top.set(k, [x, z, y]);
        }
      }
    }
    for (const [x, z, y] of top.values()) { const g = hf.getHeight(x, z); if (g > y + OVER) out.push({ id, x, z, roof: y, ground: g }); }
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? undefined : args[i + 1]; };
  const list = await buried(await ground({ grid: opt('--grid'), walls: opt('--walls'), fronts: opt('--fronts') }), opt('--box')?.split(',').map(Number));
  if (args.includes('--json')) console.log(JSON.stringify(list));
  else {
    const by = new Map();
    for (const p of list) { const b = by.get(p.id) ?? { n: 0, most: 0 }; b.n++; if (p.ground - p.roof > b.most) Object.assign(b, { most: p.ground - p.roof, x: p.x, z: p.z }); by.set(p.id, b); }
    console.log(`${(list.length * HALF * HALF).toFixed(0)} m² of roof under the ground, ${by.size} houses`);
    for (const [id, b] of [...by].sort((a, b) => b[1].n - a[1].n).slice(0, 40)) console.log(`${id}\t${(b.n * HALF * HALF).toFixed(1)} m²\tup to ${b.most.toFixed(2)} m at ${b.x}, ${b.z}`);
  }
}
