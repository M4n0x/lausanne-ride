#!/usr/bin/env node
// Paths past the open stairs keep an even slope (w19).
//
//   node pipeline/stairs/paths.mjs <heights in> <heights out>     (u16 as height.bin; ground.py beside_stairs calls it, last step of the bake)
//
// The ground beside a flight takes the level of its side (ground.py), and in the cells an opening cuts, corners under the flight count with that
// level (src/world/stairs/pits.js): a path that runs past a flight or up to it got steps from both. Along each such path this takes the nearest
// profile no steeper than SLOPE, held where the path touches a flight, a wall's cut, a street or goes on, and moves the corners of the grid as little
// as that needs, measured with the height the game itself uses.
import fs from 'node:fs';
import { loadJSON } from '../../src/core/assets.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { parseWalls, WALLS_FILE } from '../../src/world/walls/format.js';
import { prepareWallCuts } from '../../src/world/walls/cut.js';
import { STAIRS_FILE } from '../../src/world/stairs/pits.js';
import { groundPools, SHORE_FILE } from '../../src/world/shore/layout.js';

const PAST = 7, SLOPE = 0.24, MOST = 2, STEP = 0.5, OTHER = 1.6, ROUNDS = 14;     // m from a flight; rise over run; m a corner moves; m between samples; m: another level, no slope
const HANGS = 0.2, SOFT = 0.3, WORSE = 0.1;      // the least share a sample has in free corners (squares) to move them; damping of a move; m of steps more than before: the stretch stays as it was
const STREET = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'trunk', 'motorway', 'primary_link', 'secondary_link']);
const [from, to] = process.argv.slice(2);
const [meta, wj, metro, stairs, shore, roads] = await Promise.all(['terrain/meta.json', WALLS_FILE, 'metro/metro.json', STAIRS_FILE, SHORE_FILE, 'roads/roads.json'].map((f) => loadJSON(f).catch(() => null)));
const b = fs.readFileSync(from), u16 = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), { cols, rows, res, x0, z0, offset, scale } = meta;
const cuts = wj ? prepareWallCuts(meta, parseWalls(wj), metro?.lines.flatMap((l) => l.tracks)) : null, wet = (meta.lakeLevel ?? 372.13) + 0.5;
const flights = stairs.flights.filter((f) => !f.fixed), own = new Set(flights.flatMap((f) => [f.id, ...(f.with ?? [])]));

/** Corners on a street stay. */
const street = new Uint8Array(cols * rows);
for (const w of roads.ways) {
  if (!STREET.has(w.kind) || w.bridge || w.tunnel) continue;
  for (let q = 0; q + 3 < w.pts.length; q += 2) {
    const [ax, az, bx, bz] = w.pts.slice(q, q + 4), r = w.width / 2, l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
    for (let j = Math.max(0, Math.ceil((Math.min(az, bz) - r - z0) / res)); j <= Math.min(rows - 1, (Math.max(az, bz) + r - z0) / res); j++) for (let i = Math.max(0, Math.ceil((Math.min(ax, bx) - r - x0) / res)); i <= Math.min(cols - 1, (Math.max(ax, bx) + r - x0) / res); i++) {
      const X = x0 + i * res, Z = z0 + j * res, t = Math.min(1, Math.max(0, ((X - ax) * (bx - ax) + (Z - az) * (bz - az)) / l2));
      if (Math.hypot(X - ax - t * (bx - ax), Z - az - t * (bz - az)) <= r) street[j * cols + i] = 1;
    }
  }
}

const D = new Float64Array(cols * rows), touched = new Set();      // what each corner has moved
const dry = Math.ceil((wet - offset) / scale) + 3;
const moved = () => { const v = u16.slice(); for (const k of touched) v[k] = Math.max(Math.min(u16[k], dry), Math.round(u16[k] + D[k] / scale)); return v; };
let left = 0, back = 0;
const stretches = [];              // of paths, along a flight; was: m of steps above SLOPE before anything moved
for (let round = 0, turn = 0; round <= ROUNDS; round++) {
  const hf = Heightfield.fromU16(meta, moved().buffer); if (cuts) hf.cutWalls(null, cuts);
  hf.openStairs(stairs, shore ? groundPools(shore) : []);
  const { pits } = hf, Q = {}, step = new Map(), worse = new Set(); if (round < ROUNDS) left = 0;
  const near = (x, z) => { const l = pits.lists.get((Math.floor((z - z0) / res) >> 3) * pits.tw + (Math.floor((x - x0) / res) >> 3)); let d = Infinity; for (const f of l?.f ?? []) if (!f.fixed) d = Math.min(d, f.locate(x, z, Q).d - f.half); return d; };
  /** The corners the ground at (x, z) hangs on, with their shares; null: it is held (in an opening, in a cell a wall cuts). */
  const corners = (x, z) => {
    if (pits.inside(x, z)) return null;
    const c = (x - x0) / res, r = (z - z0) / res, i = Math.floor(c), j = Math.floor(r), k = j * cols + i, fx = c - i, fz = r - j;
    if (hf.cutIndex?.[k]) return null;
    const own = pits.cells.has(k) ? pits.corners(k, pits.cells.get(k), x, z) : null, out = [];
    for (const [q, n, v] of fx + fz <= 1 ? [[0, k, 1 - fx - fz], [1, k + 1, fx], [2, k + cols, fz]] : [[3, k + cols + 1, fx + fz - 1], [2, k + cols, 1 - fx], [1, k + 1, 1 - fz]]) {
      if ((!own || Math.abs(own[q] - hf.data[n]) < 1e-6) && !street[n] && hf.data[n] > wet) out.push([n, v]);
    }
    return out;
  };
  if (!stretches.length) for (const w of roads.ways) {          // (the flights do not move: which stretches run past one is found once)
    if (STREET.has(w.kind) || w.bridge || w.tunnel || w.area || own.has(w.id) || w.pts.length < 4) continue;
    const S = []; let s = 0;
    for (let q = 0; q + 3 < w.pts.length; q += 2) {
      const [ax, az, bx, bz] = w.pts.slice(q, q + 4), L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / STEP));
      for (let i = q ? 1 : 0; i <= n; i++) S.push({ x: ax + (bx - ax) * i / n, z: az + (bz - az) * i / n, s: s + L * i / n });
      s += L;
    }
    for (const p of S) p.on = Math.abs(p.x) < 1244 && Math.abs(p.z) < 1494 && near(p.x, p.z) < PAST;
    for (let a = 0; a < S.length; a++) {
      if (!S[a].on) continue;
      let e = a; while (e + 1 < S.length && S[e + 1].on) e++;
      stretches.push({ P: S.slice(Math.max(0, a - 1), e + 2), first: a === 0, last: e === S.length - 1, was: null }); a = e;
    }
  }
  for (const stretch of stretches) {
    const { P, first, last } = stretch;
    let steep = false, over = 0;
    P.forEach((p, k) => {
      p.h = hf.getHeight(p.x, p.z); p.c = corners(p.x, p.z);
      p.held = !p.c?.length || (k === 0 && !first) || (k === P.length - 1 && !last);
      if (!k) return;
      const d = Math.abs(p.h - P[k - 1].h), ds = p.s - P[k - 1].s;
      if (d > (SLOPE + 0.01) * Math.max(0.1, ds)) steep = true;
      over += Math.max(0, d - SLOPE * ds);
    });
    stretch.was ??= over;
    if (round === ROUNDS) { if (over > stretch.was + WORSE) for (const p of P) for (const [n] of p.c ?? []) if (D[n]) worse.add(n); continue; }
    if (!steep) continue;
    const T = P.map((p) => { let lo = -Infinity, hi = Infinity; for (const q of P) { const d = SLOPE * Math.abs(p.s - q.s); lo = Math.max(lo, q.h - d); hi = Math.min(hi, q.h + d); } return (lo + hi) / 2; });
    for (const q of P) if (q.held) P.forEach((p, k) => { const d = SLOPE * Math.abs(p.s - q.s); T[k] = Math.min(q.h + d, Math.max(q.h - d, T[k])); });
    if (P.some((p, k) => !p.held && Math.abs(T[k] - p.h) > OTHER)) { left++; continue; }
    const own = new Map(), at = (p) => p.c.reduce((h, [n, v]) => h + v * (own.get(n) ?? 0), 0);
    for (let it = 0; it < 30; it++) P.forEach((p, k) => {
      if (p.held) return;
      let q = 0; for (const [, v] of p.c) q += v * v;
      if (q < HANGS) return;                     // (a corner the sample hardly hangs on would have to move several times as far: heaps)
      const r = T[k] - p.h - at(p);
      for (const [n, v] of p.c) own.set(n, (own.get(n) ?? 0) + 0.7 * r * v / (q + SOFT));
    });
    for (const [n, d] of own) { const o = step.get(n) ?? [0, 0]; o[0] += d; o[1]++; step.set(n, o); }
  }
  for (const [n, [d, m]] of step) { D[n] = Math.min(MOST, Math.max(-MOST, D[n] + d / m)); touched.add(n); }   // (where two paths pull: half way)
  if (round === ROUNDS && worse.size && turn++ < 6) { for (const n of worse) { D[n] = 0; street[n] = 1; back++; } round = ROUNDS - 6; }   // less even than it was: these corners go back and stay, a few rounds more for the others
}
const v = moved(); let n = 0, most = 0;
for (const k of touched) if (v[k] !== u16[k]) { n++; most = Math.max(most, Math.abs(v[k] - u16[k]) * scale); }
fs.writeFileSync(to, Buffer.from(v.buffer));
console.log(`paths past stairs: ${n} corners moved for an even slope, up to ${most.toFixed(2)} m; ${left} times the path is on another level; ${back} corners put back`);
