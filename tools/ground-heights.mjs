#!/usr/bin/env node
// The ground as the game has it, for scripts in Python (pipeline/terrain/ground_check.py).
// Usage: node tools/ground-heights.mjs <points.f64: x, z, x, z …> <out.f32> [--grid <1250 × 1500 float32 heights>] [--walls <walls.json.gz>] [--fronts <fronts.json.gz> | none]
// Writes a height per point; NaN where a wall's cut runs through the cell (with --nocut), so that a kink there is not taken for a flaw.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Heightfield } from '../src/core/heightfield.js';
import { loadJSON } from '../src/core/assets.js';
import { parseWalls, WALLS_FILE } from '../src/world/walls/format.js';
import { prepareWallCuts } from '../src/world/walls/cut.js';
import { parseFronts, FRONTS_FILE } from '../src/world/walls/fronts.js';

const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const floats = (T, f) => { const b = fs.readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const hf = await Heightfield.load('terrain/', { cuts: false });
if (opt('--grid')) hf.data = hf.grid = floats(Float32Array, opt('--grid'));
const json = opt('--walls') ? JSON.parse(zlib.gunzipSync(fs.readFileSync(opt('--walls')))) : await loadJSON(WALLS_FILE);
const metro = await loadJSON('metro/metro.json');
const fronts = opt('--fronts') === 'none' ? null : opt('--fronts') ? JSON.parse(zlib.gunzipSync(fs.readFileSync(opt('--fronts')))) : await loadJSON(FRONTS_FILE).catch(() => null);
hf.cutWalls(null, prepareWallCuts(hf.meta, parseWalls(json), metro.lines.flatMap((l) => l.tracks), parseFronts(fronts)));
const p = floats(Float64Array, args[0]), out = new Float32Array(p.length / 2), nocut = args.includes('--nocut');
for (let k = 0; k < out.length; k++) {
  const x = p[2 * k], z = p[2 * k + 1], i = Math.floor((x - hf.x0) / hf.res), j = Math.floor((z - hf.z0) / hf.res);
  out[k] = nocut && i >= 0 && j >= 0 && i < hf.cols && j < hf.rows && hf.cutIndex[j * hf.cols + i] > 1 ? NaN : hf.getHeight(x, z);
}
fs.writeFileSync(args[1], Buffer.from(out.buffer));
