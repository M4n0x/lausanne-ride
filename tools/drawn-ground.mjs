#!/usr/bin/env node
// The ground as the game draws it (walls and house fronts cut in), at the middle of every metre cell of the map: 2498 × 2998 float32, x −1248.5…, z −1498.5… (w19).
//
//   node tools/drawn-ground.mjs <out.f32> [data folder]      # 5 s; read by tools/ground-off-laser.py
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ground } from './ground-over-roofs.mjs';

const [out, data = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data')] = process.argv.slice(2);
if (!out) { console.error('usage: node tools/drawn-ground.mjs <out.f32> [data folder]'); process.exit(1); }
const m = JSON.parse(fs.readFileSync(`${data}/terrain/meta.json`)), b = fs.readFileSync(`${data}/terrain/height.bin`);
const grid = `${out}.grid`;
fs.writeFileSync(grid, Buffer.from(Float32Array.from(new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), (v) => v * m.scale + m.offset).buffer));
const hf = await ground({ grid, walls: `${data}/walls/walls.json.gz`, fronts: `${data}/walls/fronts.json.gz` });
fs.unlinkSync(grid);
const NX = 2498, NZ = 2998, H = new Float32Array(NX * NZ);
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = hf.getHeight(-1248.5 + i, -1498.5 + j);
fs.writeFileSync(out, Buffer.from(H.buffer));
