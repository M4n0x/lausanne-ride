// The ground floors as drawn: every windowed facade of public/data/buildings/buildings.bin.gz, bay by bay, as JSON lines for
// pipeline/buildings/fronts_audit.py (how many metres of shop window have a shop, w19).
//   node tools/ground-fronts.mjs > fronts.json
//   [[building, x0, z0, x1, z1, shop, base, foot, top, era, bay, doors, kind], ...]   one row per run of equal bays; the house lies on the
//   right of 0 -> 1 (outwards = (dz, -dx)); base = the shader's floor line, foot = ground in front, top = of the wall
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';
import { Heightfield } from '../src/core/heightfield.js';

export async function groundFronts() {
  const { byId, chunks, decode } = await loadBuildings(), hf = await Heightfield.load(), out = [];
  for (const [id, runs] of byId) {
    const planes = new Map();
    for (const [ci, s0, n] of runs) {
      const { pos, col, ext, idx, o, s } = decode(chunks[ci]);
      for (let t = s0; t < s0 + n; t++) {
        const v = [0, 1, 2].map((k) => idx[3 * t + k]), fl = ext[4 * v[0] + 1], kind = col[4 * v[0] + 3] >> 6;
        if (!(fl & 4096) || kind === 0) continue;
        const p = v.map((q) => [0, 1, 2].map((a) => o[a] + pos[4 * q + a] * s));
        const u = [0, 1, 2].map((a) => p[1][a] - p[0][a]), w = [0, 1, 2].map((a) => p[2][a] - p[0][a]);
        const nr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...nr);
        if (l < 1e-3 || Math.abs(nr[1]) > 0.2 * l) continue;
        const h = Math.hypot(nr[0], nr[2]), nx = nr[0] / h, nz = nr[2] / h, d = p[0][0] * nx + p[0][2] * nz, base = p[0][1] - (ext[4 * v[0]] * 0.01 - 100);
        const key = [Math.round(Math.atan2(nx, nz) * 40), Math.round(d * 4), fl & 1023, Math.round(base * 4), kind].join();
        if (!planes.has(key)) planes.set(key, { nx, nz, d, base, bay: (fl & 1023) / 100, era: ext[4 * v[0] + 2] >> 13, doors: (ext[4 * v[0] + 2] >> 11) & 3, kind, tri: [] });
        planes.get(key).tri.push({ s: p.map((q) => -q[0] * nz + q[2] * nx), y: p.map((q) => q[1]), u: v.map((q) => pos[4 * q + 3] * 0.01), shop: (fl & 1024) / 1024 });
      }
    }
    for (const q of planes.values()) {                         // along = (-nz, nx): outwards = (dz, -dx)
      const lo = Math.min(...q.tri.flatMap((t) => t.s)), hi = Math.max(...q.tri.flatMap((t) => t.s)), step = 0.5, n = Math.max(1, Math.ceil((hi - lo) / step));
      const cell = Array.from({ length: n }, () => ({ foot: Infinity, top: -Infinity, shop: 0 }));
      for (const t of q.tri) for (let i = Math.max(0, Math.floor((Math.min(...t.s) - lo) / step)); i < n && lo + i * step < Math.max(...t.s) - 1e-6; i++) {
        const m = Math.min(lo + (i + 0.5) * step, hi - 1e-3), ys = [];
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) if ((t.s[a] - m) * (t.s[b] - m) <= 0 && t.s[a] !== t.s[b]) ys.push(t.y[a] + ((m - t.s[a]) / (t.s[b] - t.s[a])) * (t.y[b] - t.y[a]));
        if (!ys.length) continue;
        const f = Math.min(...ys);
        if (f < cell[i].foot) { cell[i].foot = f; cell[i].shop = t.shop; }
        cell[i].top = Math.max(cell[i].top, ...ys);
      }
      for (let i = 0; i < n;) {
        if (!Number.isFinite(cell[i].foot)) { i++; continue; }
        let j = i;
        while (j < n && Number.isFinite(cell[j].foot) && cell[j].shop === cell[i].shop && Math.abs(cell[j].foot - cell[i].foot) < 0.6 && Math.abs(cell[j].top - cell[i].top) < 0.6) j++;
        const a = lo + i * step, b = Math.min(hi, lo + j * step), at = (s) => [q.nx * q.d - q.nz * s, q.nz * q.d + q.nx * s];
        const r = (v) => Math.round(v * 100) / 100, m = at((a + b) / 2), g = hf.getHeight(m[0] + q.nx * 0.6, m[1] + q.nz * 0.6);
        i = j;
        if (cell[i - 1].foot > g + 0.6 || cell[i - 1].top < g + 2.2) continue;       // an upper floor, a buried wall
        out.push([id, ...at(a), ...at(b), cell[i - 1].shop, q.base, g, cell[i - 1].top, q.era, q.bay, q.doors, q.kind].map(r));
      }
    }
  }
  return out;
}

if (process.argv[1]?.endsWith('ground-fronts.mjs')) process.stdout.write(JSON.stringify(await groundFronts()));
