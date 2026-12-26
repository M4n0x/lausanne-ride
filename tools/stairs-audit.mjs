#!/usr/bin/env node
// Stairs against the laser survey (w19): node tools/stairs-audit.mjs [--root <copy of the game>] [--list]
//   off:  flights whose treads lie more than 0.15 m (median) over or under the laser's
//   gap:  flights beside which the drawn ground is 0.35 m or more off the treads with no wall or edge between, along a quarter of their length
//   wall: flights with a step of over 0.7 m beside them in the laser, and no wall within 1 m of it in the game
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const HERE = path.resolve(import.meta.dirname, '..'), ROOT = path.resolve(arg('--root') ?? HERE);
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const { Heightfield } = await mod('src/core/heightfield.js'), { stairs, Geo } = await mod('src/world/roads/build.js');
const { parseWalls } = await mod('src/world/walls/format.js'), { loadJSON } = await mod('src/core/assets.js');
const survey = JSON.parse(readFileSync(path.join(HERE, 'pipeline/stairs/survey.json')));
const roads = await loadJSON('roads/roads.json'), hf = await Heightfield.load(), walls = parseWalls(await loadJSON('walls/walls.json.gz'));
const shape = hf.pits ? await mod('src/world/stairs/mesh.js') : null, pit = new Map((hf.pits?.flights ?? []).flatMap((f) => [...(f.with ?? []), f.id].map((id) => [id, f])));
const segs = walls.filter((w) => w.kind !== 'barrel').flatMap((w) => w.pts.slice(1).map((b, i) => [w.pts[i], b]));
const wallNear = (x, z) => segs.some(([a, b]) => {
  if (Math.min(a.x, b.x) - 1 > x || Math.max(a.x, b.x) + 1 < x || Math.min(a.z, b.z) - 1 > z || Math.max(a.z, b.z) + 1 < z) return false;
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < 1;
});
const ways = new Map(roads.ways.map((w) => [w.id, w])), median = (a) => a.slice().sort((u, v) => u - v)[a.length >> 1];
const R = { flights: 0, off: [], gap: [], step: [], wall: [] };
for (const [key, v] of Object.entries(survey)) {
  const id = +key, w = ways.get(id);
  if (!v.y || !w || v.raw === undefined) continue;
  const climb = Math.max(...v.y.map((q) => q[1])) - Math.min(...v.y.map((q) => q[1]));
  if (climb < 0.3 || (w.stepCount && climb < 0.45 * w.stepCount * 0.16)) continue; // (the laser did not see the flight)
  R.flights++;
  const P = v.p ?? w.pts, D = [0];
  for (let i = 2; i < P.length; i += 2) D.push(D[D.length - 1] + Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]));
  const L = D[D.length - 1], half = (v.w ?? w.width) / 2;
  const at = (s, t) => { let k = 0; while (k + 2 < D.length && s > D[k + 1]) k++; const l = D[k + 1] - D[k] || 1, ux = (P[2 * k + 2] - P[2 * k]) / l, uz = (P[2 * k + 3] - P[2 * k + 1]) / l; return [P[2 * k] + ux * (s - D[k]) - uz * t, P[2 * k + 1] + uz * (s - D[k]) + ux * t]; };
  const f = pit.get(id);
  let tread;                                          // height of the drawn tread at a place
  if (f) { const T = shape.treads(f), q = {}; tread = (x, z) => { f.locate(x, z, q); const t = T.find((u) => q.s <= u[1]) ?? T[T.length - 1]; return typeof t[2] === 'number' ? t[2] : f.height(q.s); }; } else {
    const g = new Geo(); stairs(g, hf, w.pts, null, w.width, w.stepCount);
    const F = []; for (let i = 0; i < g.ni; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => g.idx[i + k] * 3); if (g.nrm[a + 1] > 0.9) F.push([a, b, c].map((k) => [g.pos[k], g.pos[k + 1], g.pos[k + 2]])); }
    tread = (x, z) => { for (const [a, b, c] of F) { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]), p = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, q = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (p >= -1e-6 && q >= -1e-6 && p + q <= 1 + 1e-6) return p * a[1] + q * b[1] + (1 - p - q) * c[1]; } return hf.getHeight(x, z); };
  }
  const n = v.raw.length, d = [];
  for (let i = 0; i < n; i++) if (v.raw[i] !== null) d.push(Math.abs(tread(...at((i + 0.5) * L / n, 0)) - v.raw[i]));
  if (median(d) > 0.15) R.off.push([id, median(d).toFixed(2), ...at(L / 2, 0).map(Math.round)]);
  let gap = 0, step = 0, bare = 0, m = 0;
  for (const [side, G] of [[-1, v.l], [1, v.r]]) for (let i = 0; i < G.length; i++) {
    const s = Math.min(L - 0.3, Math.max(0.3, i * L / (G.length - 1))), H = (f ? f.half : w.width / 2) + 0.3, p = at(s, side * H), y = tread(...at(s, 0)), own = f && !shape.openAt(f, side, s), has = own || wallNear(...p);
    m++;
    if (Math.abs(hf.getHeight(...p) - y) > 0.35 && !has) gap++;
    const q = at(s, side * (half + 0.3)), yl = Math.max(...v.y.map((k) => k[1])) && v.y.reduce((u, k, j) => (j && s >= v.y[j - 1][0] && s <= k[0] ? v.y[j - 1][1] + (k[1] - v.y[j - 1][1]) * (s - v.y[j - 1][0]) / (k[0] - v.y[j - 1][0] || 1) : u), v.y[0][1]);
    if (G[i] !== null && Math.abs(G[i] - yl) > 0.7) { step++; if (!own && !wallNear(...q)) bare++; }
  }
  if (gap > m / 4) R.gap.push(id);
  if (step >= 2) { R.step.push(id); if (bare > step / 3) R.wall.push(id); }
}
console.log(`${R.flights} flights the laser shows: ${R.off.length} with treads more than 0.15 m off it, ${R.gap.length} with open ground beside them, ${R.wall.length} of ${R.step.length} beside a step of 0.7 m without a wall`);
if (process.argv.includes('--list')) for (const o of R.off.sort((a, b) => b[1] - a[1])) console.log(o.join(' '));
