#!/usr/bin/env node
// Paved squares after build_roads.py: node pipeline/roads/fit_areas.mjs (build_roads.py runs it itself).
//
// build_areas cuts the squares along every 2 m ground triangle. This step works on the ground the game really has
// (Heightfield with the retaining walls' cuts), rewrites areas.bin.gz in the same format, and
//  1. drops pieces on banks steeper than STEEP: setts and slabs climbed the hillsides beside a square (w13 gare-22).
//     Pieces next to a street or path's own surface stay, a steep cobbled lane is real, and so do the squares
//     listed in render.json 'steep' and low patches (at most LOW m from top to bottom: a ramp beside steps, w15
//     Place Saint-Francois);
//  2. removes every vertex the surface can do without: it stays within TOL of the ground, the outline within EDGE.
//     Cells beside a wall or a stair keep their triangles (build.js areas() cuts them there).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../../src/core/heightfield.js';
import { decodeAreas, wayStyle } from '../../src/world/roads/build.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/data/roads');
const TOL = 0.02, EDGE = 0.05, STEEP = Math.cos((25 * Math.PI) / 180), LOW = 1.6, LONG = 24;
const ORDER = ['pavers', 'asphalt', 'slabs', 'gravel'];

const hf = await Heightfield.load();
const file = path.join(DIR, 'areas.bin.gz');
const raw = zlib.gunzipSync(fs.readFileSync(file));
const data = decodeAreas(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const roads = JSON.parse(fs.readFileSync(path.join(DIR, 'roads.json')));
const render = JSON.parse(fs.readFileSync(path.join(DIR, 'render.json')));

// ---- surfaces drawn by the ways themselves: distance to the nearest one
const hints = { inSquare: new Set(render.inSquare), inSlabs: new Set(render.inSlabs), inArea: new Set(render.inArea), lift: new Set(render.lift) };
const near = new Map(), CELL = 8;
for (const w of roads.ways) {
  if (w.area || w.bridge || w.tunnel || wayStyle(w, { ...hints, inSlabs: new Set(), inArea: new Set() })?.type !== 'ribbon') continue;
  for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const [x0, z0, x1, z1] = w.pts.slice(i, i + 4), r = w.width / 2 + 1.5;
    for (let a = Math.floor((Math.min(x0, x1) - r) / CELL); a <= Math.floor((Math.max(x0, x1) + r) / CELL); a++) {
      for (let b = Math.floor((Math.min(z0, z1) - r) / CELL); b <= Math.floor((Math.max(z0, z1) + r) / CELL); b++) {
        const k = a * 65536 + b;
        if (!near.has(k)) near.set(k, []);
        near.get(k).push([x0, z0, x1, z1, r]);
      }
    }
  }
}
const besideWay = (x, z) => (near.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) || []).some(([x0, z0, x1, z1, r]) => {
  const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) < r;
});

// squares that really climb a slope (STEEP_SQUARES in build_roads.py) keep every piece
const climbs = (x, z) => (render.steep || []).some((p) => {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
  }
  return inside;
});

const { cols, res, x0, z0, cutIndex } = hf;
// cells with a step in them: at a wall, and round a stair's opening, where every side has its own level (src/world/stairs/pits.js)
const parted = (k) => cutIndex[k] || hf.pits?.cells.has(k);
const cellOf = (x, z) => parted(Math.floor((z - z0) / res) * cols + Math.floor((x - x0) / res));

function fit({ xz, idx, angle, tone }) {
  const n = xz.length / 2, X = new Float64Array(n), Z = new Float64Array(n), Y = new Float64Array(n);
  for (let i = 0; i < n; i++) { X[i] = xz[2 * i] / 20; Z[i] = xz[2 * i + 1] / 20; Y[i] = hf.getHeight(X[i], Z[i]); }
  const T = [], of = Array.from({ length: n }, () => new Set()), locked = new Uint8Array(n);
  const nrm = { x: 0, y: 1, z: 0 };
  let steep = 0;
  const area = (a, b, c) => ((Z[b] - Z[a]) * (X[c] - X[a]) - (X[b] - X[a]) * (Z[c] - Z[a])) / 2;
  const take = (t, k) => { const id = T.push(t) - 1; for (const v of t) { of[v].add(id); if (parted(k)) locked[v] = 1; } };
  const bank = [], link = new Int32Array(n).map((_, i) => i), root = (v) => { while (link[v] !== v) v = link[v] = link[link[v]]; return v; };
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]], mx = (X[t[0]] + X[t[1]] + X[t[2]]) / 3, mz = (Z[t[0]] + Z[t[1]] + Z[t[2]]) / 3;
    const ci = Math.floor((mx - x0) / res), cj = Math.floor((mz - z0) / res), k = cj * cols + ci;
    hf.faceNormal(ci, cj, (mx - x0) / res - ci, (mz - z0) / res - cj, nrm);
    if (nrm.y < STEEP && !climbs(mx, mz)) { bank.push([t, k, besideWay(mx, mz)]); for (const v of t) link[root(v)] = root(t[0]); } else take(t, k);
  }
  // steep pieces, bank by bank
  const span = new Map();
  for (const [t] of bank) for (const v of t) { const r = root(v), s = span.get(r) || [Infinity, -Infinity]; s[0] = Math.min(s[0], Y[v]); s[1] = Math.max(s[1], Y[v]); span.set(r, s); }
  let low = 0;
  for (const [t, k, way] of bank) {
    const [a, b] = span.get(root(t[0]));
    if (!way && b - a > LOW) { steep += Math.abs(area(...t)); continue; }
    if (!way) low += Math.abs(area(...t));
    take(t, k);
  }
  /** Largest distance of triangle a, b, c from the ground (Infinity where it reaches a wall's cells). */
  const err = (a, b, c, max) => {
    const P = [a, b, c], D = 2 * area(a, b, c);
    let e = 0;
    for (let k = 0; k < 3; k++) {
      const p = P[k], q = P[(k + 1) % 3], dx = X[q] - X[p], dz = Z[q] - Z[p];
      if (dx * dx + dz * dz > LONG * LONG) return Infinity;
      const u0 = (X[p] - x0) / res, w0 = (Z[p] - z0) / res, du = dx / res, dw = dz / res;
      for (const [s0, ds] of [[u0, du], [w0, dw], [u0 + w0, du + dw]]) {
        if (Math.abs(ds) < 1e-9) continue;
        for (let s = Math.ceil(Math.min(s0, s0 + ds)); s <= Math.max(s0, s0 + ds); s++) {
          const f = (s - s0) / ds, x = X[p] + dx * f, z = Z[p] + dz * f;
          if (cellOf(x, z)) return Infinity;
          e = Math.max(e, Math.abs(hf.getHeight(x, z) - Y[p] - (Y[q] - Y[p]) * f));
          if (e > max) return e;
        }
      }
    }
    for (let j = Math.ceil((Math.min(Z[a], Z[b], Z[c]) - z0) / res); j <= (Math.max(Z[a], Z[b], Z[c]) - z0) / res; j++) {
      for (let i = Math.ceil((Math.min(X[a], X[b], X[c]) - x0) / res); i <= (Math.max(X[a], X[b], X[c]) - x0) / res; i++) {
        const x = x0 + i * res, z = z0 + j * res;
        const w1 = ((z - Z[a]) * (X[c] - X[a]) - (x - X[a]) * (Z[c] - Z[a])) / D, w2 = ((Z[b] - Z[a]) * (x - X[a]) - (X[b] - X[a]) * (z - Z[a])) / D;
        if (w1 < -1e-9 || w2 < -1e-9 || w1 + w2 > 1 + 1e-9) continue;
        if (parted(j * cols + i)) return Infinity;
        e = Math.max(e, Math.abs(hf.data[j * cols + i] - Y[a] * (1 - w1 - w2) - Y[b] * w1 - Y[c] * w2));
        if (e > max) return e;
      }
    }
    return e;
  };
  const gone = new Map();          // outline edge "a,b" -> outline points already removed from it
  const key = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  let removed = 0;
  for (const tol of [0.003, 0.007, 0.012, TOL]) for (let pass = 0; pass < 3; pass++) for (let v = 0; v < n; v++) {
    if (locked[v] || !of[v].size) continue;
    const ring = [...of[v]], count = new Map();
    for (const t of ring) for (const q of T[t]) if (q !== v) count.set(q, (count.get(q) || 0) + 1);
    const rim = [...count].filter((e) => e[1] === 1).map((e) => e[0]);
    if (rim.length && rim.length !== 2) continue;
    let to = [...count.keys()], points = null;
    if (rim.length) {              // on the outline: only along it, and only where it runs straight
      const [p, q] = rim, L = Math.hypot(X[q] - X[p], Z[q] - Z[p]);
      if (L < 0.1 || L > LONG) continue;
      points = [v, ...(gone.get(key(v, p)) || []), ...(gone.get(key(v, q)) || [])];
      const off = (i) => Math.abs((X[i] - X[p]) * (Z[q] - Z[p]) - (Z[i] - Z[p]) * (X[q] - X[p])) / L;
      const along = ((X[v] - X[p]) * (X[q] - X[p]) + (Z[v] - Z[p]) * (Z[q] - Z[p])) / L;
      if (along < 0 || along > L || points.some((i) => off(i) > EDGE)) continue;
      to = rim;
    }
    let best = null, be = tol;
    for (const u of to) {
      let worst = 0;
      const made = [];
      for (const t of ring) {
        if (T[t].includes(u)) continue;
        const m = T[t].map((q) => (q === v ? u : q)), a = area(...m);
        const l = Math.max(Math.hypot(X[m[0]] - X[m[1]], Z[m[0]] - Z[m[1]]), Math.hypot(X[m[1]] - X[m[2]], Z[m[1]] - Z[m[2]]), Math.hypot(X[m[2]] - X[m[0]], Z[m[2]] - Z[m[0]]));
        if (a * area(...T[t]) <= 0 || Math.abs(a) < 0.02 * l) { worst = Infinity; break; }   // turned over, or a sliver
        worst = Math.max(worst, err(...m, be));
        if (worst > be) break;
        made.push([t, m]);
      }
      if (worst <= be && (made.length || ring.length === 1)) { best = { u, made }; be = Math.min(be, worst); }
    }
    if (!best || !best.made.length) continue;
    if (rim.length) gone.set(key(rim[0], rim[1]), points);
    for (const t of ring) for (const q of T[t]) of[q].delete(t);
    for (const [t, m] of best.made) { T[t] = m; for (const q of m) of[q].add(t); }
    for (const t of ring) if (!best.made.some((e) => e[0] === t)) T[t] = null;
    removed++;
  }
  const at = new Int32Array(n).fill(-1), v2 = [], i2 = [], a2 = [], c2 = [];
  for (const t of T) if (t) for (const v of t) {
    if (at[v] < 0) { at[v] = v2.length / 2; v2.push(xz[2 * v], xz[2 * v + 1]); if (angle) a2.push(angle[v]); if (tone) c2.push(...tone.subarray(3 * v, 3 * v + 3)); }
    i2.push(at[v]);
  }
  return { xz: v2, idx: i2, angle: angle ? a2 : null, tone: c2, steep, low, before: [n, idx.length / 3], removed };
}

const head = [ORDER.length], body = [];
for (const [k, mat] of ORDER.entries()) {
  const r = fit(data[mat]);
  head.push(k, r.xz.length / 2, r.idx.length / 3);
  body.push(Buffer.from(Int16Array.from(r.xz).buffer), Buffer.from(Uint32Array.from(r.idx).buffer));
  data[mat].out = r;
  console.log(`${mat}: ${r.before.join(' vertices, ')} -> ${r.xz.length / 2} vertices, ${r.idx.length / 3} triangles; ${r.steep.toFixed(0)} m2 of steep bank dropped, ${r.low.toFixed(0)} m2 of low ramps kept`);
}
const ang = data.slabs.out.angle.map((a) => Math.round(Math.min(65535, (a / Math.PI) * 65535)));
const buf = Buffer.concat([Buffer.from(Int32Array.from(head).buffer), ...body, Buffer.from('ANG1'), Buffer.from(Uint16Array.from(ang).buffer),
  ...(data.slabs.tone ? [Buffer.from('TON1'), Buffer.from(data.slabs.out.tone)] : [])]);      // the stones' colour (square_tones.py)
fs.writeFileSync(file, zlib.gzipSync(buf, { level: 9 }));
console.log(`areas.bin.gz: ${fs.statSync(file).size} bytes`);
