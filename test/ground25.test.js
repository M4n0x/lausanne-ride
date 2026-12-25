// The ground follows the laser points of 2025 wherever they differ from the older survey (pipeline/terrain/ground25.py, w19).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';

const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url));
const NX = 5000, NZ = 6000, X0 = -1250, Z0 = -1500;
const hf = await Heightfield.load();

function cells() {
  const b = zlib.gunzipSync(fs.readFileSync(at('pipeline/terrain/ground25.bin.gz')));
  assert.equal(b.toString('latin1', 0, 4), 'CMG1');
  const n = b.readUInt32LE(4), k = NX * NZ / 8, lo = 8 + 2 * k, hi = lo + n, y = new Float32Array(NX * NZ).fill(NaN);
  let c = 0, v = 0;
  for (let q = 0; q < NX * NZ; q++) {
    if (!(b[8 + (q >> 3)] >> (7 - (q & 7)) & 1)) continue;
    v += (b[lo + c] | b[hi + c] << 8) << 16 >> 16; c++;
    y[q] = v * 0.02 + 360;
  }
  assert.equal(c, n);
  return y;
}

test('ground: where the laser of 2025 saw it elsewhere than the older survey, the game has it there', () => {
  const y = cells(), miss = [];
  let n = 0;
  for (let z = -1497; z < 1499; z += 2) for (let x = -1247; x < 1249; x += 2) {
    const j = (z - Z0) * 2, i = (x - X0) * 2, v = [y[(j - 1) * NX + i - 1], y[(j - 1) * NX + i], y[j * NX + i - 1], y[j * NX + i]].filter(Number.isFinite);
    if (v.length < 4 || Math.max(...v) - Math.min(...v) > 0.3) continue;   // (whole cells on even ground only: at an edge the grid cannot follow)
    const d = Math.abs(hf.getHeight(x, z) - (v[0] + v[1] + v[2] + v[3]) / 4);
    n++; if (d > 0.5) miss.push([d, x, z]);
  }
  assert.ok(n > 12000, `${n} vertices`);
  miss.sort((a, b) => b[0] - a[0]);   // (49.7 % before w19, 7.4 % with it: decks, garage tops, and what was set on purpose)
  assert.ok(miss.length / n < 0.09, `${(miss.length / n * 100).toFixed(1)} % of ${n} vertices off by more than 0.5 m, worst ${miss.slice(0, 6).map((m) => `${m[0].toFixed(1)} m at (${m[1]}, ${m[2]})`).join(', ')}`);
});

test('ground: a street under a bridge does not climb onto it (Chemin de Pierraz-Portay, 3 m)', () => {
  const w = JSON.parse(fs.readFileSync(at('public/data/roads/roads.json'))).ways.find((v) => v.id === 24813763), h = [];
  for (let k = 0; k + 3 < w.pts.length; k += 2) {
    const [ax, az, bx, bz] = w.pts.slice(k, k + 4), l = Math.hypot(bx - ax, bz - az);
    for (let s = 0; s < l; s += 1) h.push(hf.getHeight(ax + (bx - ax) * s / l, az + (bz - az) * s / l));
  }
  for (let k = 4; k < h.length; k++) assert.ok(Math.abs(h[k] - h[k - 4]) < 0.6, `${(h[k] - h[k - 4]).toFixed(2)} m within 4 m, ${k} m along`);
});
