// Dev helper: LOD2 top-height raster of a bbox (0.5 m) → PGM-ish JSON for plotting; prints coarse ASCII.
// node pipeline/hero-ouchy/topmap.mjs x0 z0 x1 z1 step out.json
import fs from 'node:fs';
import { lod2Triangles, topAt } from '../heroes/lod2.mjs';
const [x0, z0, x1, z1, step] = process.argv.slice(2, 7).map(Number);
const tris = await lod2Triangles(x0 - 5, z0 - 5, x1 + 5, z1 + 5);
const W = Math.round((x1 - x0) / step), H = Math.round((z1 - z0) / step);
const out = new Float32Array(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) out[j * W + i] = topAt(tris, x0 + (i + 0.5) * step, z0 + (j + 0.5) * step) ?? 0;
fs.writeFileSync(process.argv[7], JSON.stringify({ x0, z0, step, W, H, h: [...out].map((v) => +v.toFixed(2)) }));
