#!/usr/bin/env node
// Every way as the game rides it: height and obstacles every 0.35 m along its line, without a browser (about 3 s).
//   node tools/way-audit.mjs [<rides.json>]      prints the public ways that step by more than 0.55 m or are blocked; the file is read by pipeline/terrain/path_levels.py
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';

const { world, roads, heightfield: hf, config } = await loadWorld();
const tags = new Map();
const osm = new URL('../data-raw/osm/osm.json', import.meta.url);      // (without it every way counts as public)
if (fs.existsSync(osm)) for (const e of JSON.parse(fs.readFileSync(osm)).elements) if (e.type === 'way' && e.tags?.highway) tags.set(e.id, e.tags);
const yes = (v) => v === 'yes' || v === 'designated' || v === 'permissive';
const isPublic = (t) => !t || !['private', 'no'].includes(t.access) || yes(t.foot) || yes(t.bicycle);
const out = [], b = config.bounds;
for (const w of roads.ways) {
  if (w.tunnel || w.indoor || w.area || w.pts.length < 4) continue;
  const p = w.pts, S = [];
  let s = 0, prev = null;
  for (let i = 1; i < p.length / 2; i++) {
    const dx = p[2 * i] - p[2 * i - 2], dz = p[2 * i + 1] - p[2 * i - 1], L = Math.hypot(dx, dz);
    if (L < 0.01) continue;
    const k = Math.max(1, Math.round(L / 0.35));
    for (let j = S.length ? 1 : 0; j <= k; j++) {
      const x = p[2 * i - 2] + (dx * j) / k, z = p[2 * i - 1] + (dz * j) / k;
      if (x < b.xMin + 6 || x > b.xMax - 6 || z < b.zMin + 6 || z > b.zMax - 6) continue;
      const g = world.groundAt(x, z, (prev ?? (w.ys ? w.ys[0] : hf.getHeight(x, z))) + 1, {}), h = world.collide(x, z, 0.3, g.y, {});
      prev = g.y;
      S.push([+(s + (L * j) / k).toFixed(2), +x.toFixed(2), +z.toFixed(2), +g.y.toFixed(2), h.hit ? String(h.id ?? h.kind ?? 'hit') : 0, g.kind === 'terrain' ? 0 : 1]);
    }
    s += L;
  }
  out.push({ id: w.id, kind: w.kind, name: w.name, w: w.width, br: !!w.bridge, ys: !!w.ys, kerbs: !!w.e, public: isPublic(tags.get(w.id)), S });
}
let steps = 0, shut = 0;
for (const w of out) {
  if (!w.public) continue;
  let last = -9;
  w.S.forEach((q, i) => {
    const n = w.S.findIndex((r, k) => k > i && r[0] >= q[0] + 0.7);
    if (n > 0 && w.kind !== 'steps' && Math.abs(w.S[n][3] - q[3]) > 0.55 && q[0] > last + 4) { last = q[0]; steps++; console.log(`step ${(w.S[n][3] - q[3]).toFixed(2)} m  ${w.kind} ${w.id} at ${q[1]}, ${q[2]}`); }
  });
  last = -9;
  for (const q of w.S) if (q[4] && q[0] > last + 4) { last = q[0]; shut++; }
}
console.log(`${out.length} ways, ${steps} steps on public ways (stairs left out), ${shut} places with something on the line`);
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out));
