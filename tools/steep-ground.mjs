#!/usr/bin/env node
// Bare steep ground beside the ways: where a wall is missing, the 2 m grid lets the ground fall in sharp green triangles. Counted are places where the drawn ground is steeper than 50 degrees over
// 0.7 m or more of height and at least 0.75 m2, with no wall within 0.55 m, no house, no stairs, within 14 m of a way in the open. Real banks are among them: the number is there to be compared.
//   node tools/steep-ground.mjs [--top 20] [--at x,z,r] [--json file]       (3 s)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';
import { loadScene } from './wall-teeth.mjs';

const S = 0.5, X0 = -1245, Z0 = -1495, NX = 4980, NZ = 5980;      // m between two samples, the first one, how many
const STEEP = 1.2, CLIFF = 40, HEIGHT = 0.7, CELLS = 3, NEAR = 14;
const col = (x) => Math.round((x - X0) / S), row = (z) => Math.round((z - Z0) / S);

/** Marks the samples within r of the line a-b. */
function paint(mask, ax, az, bx, bz, r) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / Math.max(0.25, r / 7))), k = Math.ceil(r / S);
  for (let i = 0; i <= n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, ci = col(x), cj = row(z);
    for (let J = cj - k; J <= cj + k; J++) for (let I = ci - k; I <= ci + k; I++) if (I >= 0 && J >= 0 && I < NX && J < NZ && Math.hypot(X0 + I * S - x, Z0 + J * S - z) <= r) mask[J * NX + I] = 1;
  }
}

/** Marks the inside of a ring [x, z, x, z ...] and 0.4 m round it. */
function fill(mask, r) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length;
    x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]);
    paint(mask, r[i], r[i + 1], r[j], r[j + 1], 0.4);
  }
  for (let J = Math.max(0, Math.floor((z0 - Z0) / S)); J <= Math.min(NZ - 1, (z1 - Z0) / S); J++) for (let I = Math.max(0, Math.floor((x0 - X0) / S)); I <= Math.min(NX - 1, (x1 - X0) / S); I++) {
    const x = X0 + I * S, z = Z0 + J * S;
    let inside = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
    if (inside) mask[J * NX + I] = 1;
  }
}

/** → [{ x, z, m2, h (m of height), way (m to the nearest way) }], the largest first. */
export function steepGround(hf, scene) {
  const mask = new Uint8Array(NX * NZ), by = new Uint8Array(NX * NZ), h = (x, z) => hf.getHeight(x, z);
  for (const w of scene.walls) for (let k = 1; k < w.pts.length; k++) paint(mask, w.pts[k - 1].x, w.pts[k - 1].z, w.pts[k].x, w.pts[k].z, 0.55);
  for (const f of scene.footprints) fill(mask, f.ring);
  for (const f of hf.pits?.flights ?? []) {
    const n = Math.ceil(f.L / 0.5);
    for (let i = 0; i <= n; i++) for (let t = -f.half - 0.5; t <= f.half + 0.5; t += 0.4) { const p = f.at(f.L * i / n, t, {}); paint(mask, p.x, p.z, p.x, p.z, 0.36); }
  }
  for (const w of scene.ways) if (!w.tunnel && !w.bridge) for (let k = 0; k + 3 < w.pts.length; k += 2) paint(by, w.pts[k], w.pts[k + 1], w.pts[k + 2], w.pts[k + 3], NEAR);
  const hit = new Set();
  for (let J = 1; J < NZ - 1; J++) for (let I = 1; I < NX - 1; I++) {
    const x = X0 + I * S, z = Z0 + J * S;
    if (mask[J * NX + I] || !by[J * NX + I]) continue;
    const g = Math.hypot(h(x + 0.25, z) - h(x - 0.25, z), h(x, z + 0.25) - h(x, z - 0.25)) / 0.5;
    if (g >= STEEP && g <= CLIFF) hit.add(J * NX + I);
  }
  const seen = new Set(), out = [];
  for (const first of hit) {
    if (seen.has(first)) continue;
    const q = [first];
    seen.add(first);
    let n = 0, sx = 0, sz = 0, lo = Infinity, hi = -Infinity;
    while (q.length) {
      const c = q.pop(), x = X0 + (c % NX) * S, z = Z0 + Math.floor(c / NX) * S, y = h(x, z);
      n++; sx += x; sz += z; lo = Math.min(lo, y); hi = Math.max(hi, y);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const d = c + a * NX + b; if (hit.has(d) && !seen.has(d)) { seen.add(d); q.push(d); } }
    }
    if (n >= CELLS && hi - lo > HEIGHT) out.push({ x: +(sx / n).toFixed(1), z: +(sz / n).toFixed(1), m2: n * S * S, h: +(hi - lo).toFixed(1) });
  }
  return out.sort((a, b) => b.m2 - a.m2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; }, at = arg('--at')?.split(',').map(Number);
  let l = steepGround(await Heightfield.load(), await loadScene());
  if (at) l = l.filter((q) => Math.hypot(q.x - at[0], q.z - at[1]) < at[2]);
  console.log(`${l.length} places, ${l.reduce((s, q) => s + q.m2, 0).toFixed(0)} m2; of 3 m2 and more: ${l.filter((q) => q.m2 >= 3).length}`);
  for (const q of l.slice(0, +arg('--top', 0))) console.log(JSON.stringify(q));
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(l));
}
