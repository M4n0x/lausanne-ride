#!/usr/bin/env node
// Terrain vs retaining walls (walls round 4): samples the rendered terrain surface (the 2 m grid split
// NE–SW like src/world/terrain/geometry.js: A=(i,j), B=(i+1,j), C=(i,j+1), D=(i+1,j+1) → (A,C,B), (B,C,D))
// around every wall face and counts
//   - wedge samples: 0.1–3 m in front of the face (the visible, low side), the surface more than 0.1 / 0.3
//     / 1.0 m above the rolling median (±2.5 m along the wall) of the same offset: the sawtooth of grid
//     triangles crossing the face (also: above10 = more than 1 m above the wall's low level, yb + 0.4);
//   - dip samples: behind the wall top (from its back to 5.7 m), the surface more than 0.3 m below the
//     high level, split into those under the wall's backfill cap (hidden) and those beyond it (visible).
// Usage: node tools/terrain-steps.mjs [--json out.json] [--top 20]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseWalls, THICK, COPING } from '../src/world/walls/format.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const meta = JSON.parse(fs.readFileSync(root + 'public/data/terrain/meta.json', 'utf8'));
const buf = fs.readFileSync(root + 'public/data/terrain/height.bin');
const raw = new Uint16Array(buf.buffer, buf.byteOffset, buf.length / 2);
const { cols, rows, res, x0, z0, scale, offset } = meta;
const Hv = (i, j) => raw[Math.min(rows - 1, Math.max(0, j)) * cols + Math.min(cols - 1, Math.max(0, i))] * scale + offset;
function surface(x, z) {
  const fx = (x - x0) / res, fz = (z - z0) / res;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const A = Hv(i, j), B = Hv(i + 1, j), C = Hv(i, j + 1), D = Hv(i + 1, j + 1);
  return u + v <= 1 ? A + u * (B - A) + v * (C - A) : D + (1 - u) * (C - D) + (1 - v) * (B - D);
}

const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(root + 'public/data/walls/walls.json.gz'))));
const FRONT = [0.1, 0.4, 0.7, 1.0, 1.3, 1.6, 1.9, 2.2, 2.5, 2.8, 3.0];
const BACK = [0.7, 1.2, 1.7, 2.2, 2.7, 3.2, 3.7, 4.2, 4.7, 5.2, 5.7];
const by = {};
const K = (k) => (by[k] ??= { walls: 0, front: 0, peak01: 0, peak03: 0, peak10: 0, above10: 0, back: 0, dipHidden: 0, dipVisible: 0 });
const spots = [];
for (const w of walls) {
  if (w.kind === 'portal' || w.kind === 'barrel') continue;
  const lift = w.kind === 'drop' ? 1.0 : COPING;
  const c = K(w.kind); c.walls++;
  let worst = 0, wx = 0, wz = 0, cnt = 0;
  for (let k = 0; k + 1 < w.pts.length; k++) {
    const a = w.pts[k], b = w.pts[k + 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    if (L < 0.6) continue;
    const nx = (a.nx + b.nx) / 2, nz = (a.nz + b.nz) / 2, nl = Math.hypot(nx, nz) || 1;
    const S = [];
    for (let s = 0.3; s <= L - 0.3; s += 0.5) S.push(s / L);
    // front: per offset, the profile along the wall; a wedge is a local peak over the rolling median
    // (±2.5 m) of the same offset — the pyramids are a sawtooth, a slope or crossfall is not
    for (const o of FRONT) {
      const hs = S.map((t) => surface(a.x + (b.x - a.x) * t + nx / nl * o, a.z + (b.z - a.z) * t + nz / nl * o));
      hs.forEach((h, q) => {
        const win = hs.slice(Math.max(0, q - 5), q + 6).sort((u, v) => u - v);
        const d = h - win[win.length >> 1];
        const t = S[q], low = a.yb + (b.yb - a.yb) * t + 0.4;
        c.front++;
        if (d > 0.1) c.peak01++;
        if (d > 0.3) { c.peak03++; cnt++; }
        if (d > 1.0) c.peak10++;
        if (h - low > 1.0) c.above10++;
        if (d > worst) { worst = d; wx = a.x + (b.x - a.x) * t + nx / nl * o; wz = a.z + (b.z - a.z) * t + nz / nl * o; }
      });
    }
    for (const t of S) {
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, yt = a.yt + (b.yt - a.yt) * t;
      const high = yt - lift, back = Math.min(a.back ?? 0, b.back ?? 0);
      for (const o of BACK) {
        if (o < THICK + 0.1) continue;
        const d = high - surface(x - nx / nl * o, z - nz / nl * o);
        c.back++;
        if (d > 0.3) { if (o <= back) c.dipHidden++; else c.dipVisible++; }
      }
    }
  }
  if (worst > 0.3) spots.push({ kind: w.kind, id: w.id ?? null, x: +wx.toFixed(1), z: +wz.toFixed(1), worst: +worst.toFixed(2), samples: cnt });
}
spots.sort((p, q) => q.worst * q.samples - p.worst * p.samples);
const out = {
  walls: walls.length,
  byKind: by,
  wallsWithWedges: spots.length,
  worst: spots.slice(0, +opt('--top', 20)),
};
console.log(JSON.stringify(out, null, 1));
if (opt('--json')) fs.writeFileSync(opt('--json'), JSON.stringify({ ...out, worst: spots }, null, 1));
