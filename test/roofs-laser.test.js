// Every roof against the laser survey of 2025: houses of a block raised or pulled down since, low buildings, and the sum of what is still off (pipeline/buildings/laser_parts.py, w19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { drawnRoofs, W, N } from '../tools/drawn-roofs.mjs';
import { Heightfield } from '../src/core/heightfield.js';

const read = (f) => fs.readFileSync(new URL(`../pipeline/buildings/${f}`, import.meta.url));
const rec = JSON.parse(read('laser_parts.json')), { M } = await drawnRoofs(), hf = await Heightfield.load();
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
/** Cells of a metre wholly inside a ring: [index of the cell, x, z]. */
const cells = (p) => {
  const X = p.filter((_, i) => i % 2 === 0), Z = p.filter((_, i) => i % 2), out = [];
  for (let z = Math.floor(Math.min(...Z)) + 0.5; z < Math.max(...Z); z++) for (let x = Math.floor(Math.min(...X)) + 0.5; x < Math.max(...X); x++) {
    if (Math.abs(x) < W / 2 && Math.abs(z) < N / 2 && [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => inside(x + a, z + b, p))) out.push([Math.floor(z + N / 2) * W + Math.floor(x + W / 2), x, z]);
  }
  return out;
};
/** Records whose roof is not within a metre of its measured planes on most of its cells. */
const wrong = (list) => list.filter((r) => {
  const d = r.parts.flatMap((q) => cells(q.p).filter(([, x, z]) => !(q.holes ?? []).some((h) => inside(x, z, h))).map(([k, x, z]) => Math.abs(M[k] - (q.y + q.sx * (x - r.at[0]) + q.sz * (z - r.at[1])))));
  return d.length > 3 && d.sort((a, b) => a - b)[d.length >> 1] > 1;
}).map((r) => `${r.at} ${r.area} m2`);

test('roofs: houses of a block that were raised or lowered since 2020 have the roof the laser measured, within 1 m', () => {
  assert.ok(rec.parts.length >= 115, `${rec.parts.length} parts`);
  assert.deepEqual(wrong(rec.parts), []);
});

test('roofs: low buildings and canopies from 12 m2 on stand where the laser has them, within 1 m', () => {
  const list = rec.new.filter((r) => !r.gone);
  assert.ok(list.length >= 200, `${list.length} new ones`);
  assert.deepEqual(wrong(list), []);
});

test('roofs: the Haute école de musique has a roof (its block belongs to the old post office, which is a model)', () => {
  const y = M[(-503 + N / 2) * W + (-63 + W / 2)];
  assert.ok(Math.abs(y - 505.5) < 1, `roof at ${y}`);
});

test('roofs: little is left that stands and is not drawn, or is drawn and does not stand', () => {
  const b = zlib.gunzipSync(read('laser_roofs.bin.gz')), w = Math.ceil((W - 1) / 3), n = Math.ceil((N - 1) / 3), a = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.equal(a.length, 2 * w * n);
  let missing = 0, gone = 0, all = 0;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < w - 1; i++) {
    const house = a[j * w + i] / 10, solid = a[w * n + j * w + i] / 10, k = (3 * j + 1) * W + 3 * i + 1;
    let hi = 0, lo = Infinity;
    for (const dz of [-1, 0, 1]) for (const dx of [-1, 0, 1]) { const y = M[k + dz * W + dx]; hi = Math.max(hi, y); lo = Math.min(lo, y); }
    const g = hf.getHeight(3 * i + 1.5 - W / 2, 3 * j + 1.5 - N / 2);
    if (house) { all += 9; if (hi < house - 2.5 && house - g > 2) missing += 9; }
    if (solid && lo > 0 && lo - 2.5 > solid && lo - g > 2.5) gone += 9;
  }
  console.log(`roofs of the laser ${all} m2, missing or too low ${missing} m2, over nothing ${gone} m2`);
  assert.ok(all > 1e6, `${all} m2 of roofs compared`);
  assert.ok(missing < 9300, `missing ${missing} m2`);
  assert.ok(gone < 550, `gone ${gone} m2`);
});
