#!/usr/bin/env node
// The roofs as the game draws them: the highest face of all houses and models in every metre cell of the map (w19).
//
//   node tools/drawn-roofs.mjs <out.f32>      # 3 s; read by tools/roofs-off-laser.py
//
// Two grids of 2500 × 3000 float32, x −1250…, z −1500…: the height (0 = nothing), and what it belongs to (number of the house + 1, −1 − n for model n; 0 = nothing).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';
import { heroes, surveyed } from './leftovers.mjs';

export const W = 2500, N = 3000;

/** { M: heights, O: owners, models: their names, parts: what they hide of merged blocks } */
export async function drawnRoofs() {
  const hf = await Heightfield.load(), H = await heroes(hf), M = new Float32Array(W * N), O = new Float32Array(W * N);
  const face = (v, o, owner) => {
    const ax = v[o] + 1250, ay = v[o + 1], az = v[o + 2] + 1500, bx = v[o + 3] + 1250, by = v[o + 4], bz = v[o + 5] + 1500, cx = v[o + 6] + 1250, cy = v[o + 7], cz = v[o + 8] + 1500;
    const D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(D) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const z0 = Math.max(0, Math.floor(Math.min(az, bz, cz) - 0.5)), z1 = Math.min(N - 1, Math.ceil(Math.max(az, bz, cz)));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const px = i + 0.5, pz = j + 0.5, u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / D, w = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / D;
      if (u < -0.001 || w < -0.001 || u + w > 1.001) continue;
      const y = u * ay + w * by + (1 - u - w) * cy, k = j * W + i;
      if (y > M[k]) { M[k] = y; O[k] = owner; }
    }
  };
  H.models.forEach((m, n) => { for (let o = 0; o < m.tri.length; o += 9) face(m.tri, o, -1 - n); });
  for (const s of await surveyed([-1250, -1500, 1250, 1500], H)) if (!s.gone) face(s.v, 0, s.id + 1);
  return { M, O, models: H.models.map((m) => m.key), parts: H.parts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2];
  if (!out) { console.error('usage: node tools/drawn-roofs.mjs <out.f32>'); process.exit(1); }
  const { M, O, models, parts } = await drawnRoofs();
  fs.writeFileSync(out, Buffer.concat([Buffer.from(M.buffer), Buffer.from(O.buffer)]));
  fs.writeFileSync(`${out}.json`, JSON.stringify({ models, parts: parts.map((p) => ({ id: p.id, ring: p.ring })) }));
}
