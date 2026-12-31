// Every roof against the laser survey of 2025: houses of a block raised or pulled down since, low buildings, and the sum of what is still off (pipeline/buildings/laser_parts.py, w19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { drawnRoofs, W, N } from '../tools/drawn-roofs.mjs';
import { heroes, surveyed } from '../tools/leftovers.mjs';
import { Heightfield } from '../src/core/heightfield.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import assets from '../src/core/assets.js';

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
  assert.ok(rec.parts.length >= 180, `${rec.parts.length} parts`);
  assert.deepEqual(wrong(rec.parts), []);
});

test('roofs: low buildings and canopies from 12 m2 on stand where the laser has them, within 1 m', () => {
  const list = rec.new.filter((r) => !r.gone);
  assert.ok(list.length >= 260, `${list.length} new ones`);
  assert.deepEqual(wrong(list), []);
});

test('roofs: sheds, garages, low shop fronts and canopies that rules had left out stand: the closed ones with walls to run into, the others open below (w27)', async () => {
  const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)).map((q) => q.ring), solid = (x, z) => rings.some((r) => inside(x, z, r));
  const at = (x, z) => M[Math.floor(z + N / 2) * W + Math.floor(x + W / 2)];
  for (const [what, x, z, y, shut] of [['garage, planted roof', -896.4, -373.2, 440.7, true], ['arbour on the wall over the street', 308.6, -94.5, 480.4, false], ['white roof on posts in the corner of the car park', 307.4, -101.8, 480.6, false], ['garage', 344.6, -338.4, 487.9, true], ['row of garages', 107, -1210.8, 522.3, true],
    ['low building in a yard', -661.4, -1368.6, 525.2, true], ['shops with a terrace on them', -406.6, -1034.7, 502.9, true], ['shops with a terrace on them', -302, -979.3, 503.1, true], ['pavilion in the Flon', -474.5, -806.5, 481.9, false], ['the box on its roof', -476, -800.3, 483.4, false],
    ['glass roof over a passage', -474.9, -844.2, 486, false], ['canopy at the Place Saint-François', 31.8, -585.2, 498.8, false], ['the same before the next house', 44.9, -581.1, 498.8, false], ['canopy at the Riponne, east', -218.7, -1003.1, 508.3, false], ['the same, west', -245, -1012.4, 508.3, false],
    ['bicycle shelter', 741, -649.2, 532.3, false], ['the second one', 743.4, -652.5, 532.4, false], ['red vault before the hotel', -490, 222.2, 415.7, false]]) {
    assert.ok(Math.abs(at(x, z) - y) < 1, `${what} at ${x}, ${z}: roof at ${at(x, z).toFixed(1)}, not ${y}`);
    assert.equal(solid(x, z), shut, `${what} at ${x}, ${z}: ${shut ? 'one rides through it' : 'one cannot ride under it'}`);
  }
});

test('roofs: the box on the open pavilion in the Flon has sides, and under its roof nothing hangs (w27)', async () => {
  const S = (await surveyed([-479, -810, -471, -796], await heroes(hf))).filter((t) => !t.gone).map(({ v }) => { const a = [3, 4, 5].map((k) => v[k] - v[k - 3]), b = [6, 7, 8].map((k) => v[k] - v[k - 6]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) || 1; return { m2: l / 2, up: Math.abs(n[1]) / l, lo: Math.min(v[1], v[4], v[7]), hi: Math.max(v[1], v[4], v[7]) }; });
  const sides = S.filter((t) => t.up < 0.05 && t.lo > 481.5 && t.hi > 482.5 && t.hi < 483.6).reduce((m, t) => m + t.m2, 0), below = S.filter((t) => t.up < 0.05 && t.lo < 481 && t.hi > 481.5).reduce((m, t) => m + (t.m2 * (481.7 - t.lo)) / (Math.max(t.hi, 481.7) - t.lo), 0);      // (up to the lower side of the roof: the posts of the box end inside it)
  assert.ok(sides > 15 && sides < 25, `${sides.toFixed(1)} m2 of sides, the box is 2.7 x 4.15 m and 1.45 m high`);
  assert.ok(below < 20, `${below.toFixed(1)} m2 of walls under the roof: only its posts stand there (walls all round would be 73)`);
});

test('roofs: the court of house 458 is open, the top storeys of house 799 are set back, the glass roof of house 578 lies in its court (w27)', () => {
  const at = (x, z) => M[Math.floor(z + N / 2) * W + Math.floor(x + W / 2)];
  for (const [x, z] of [[228, -1186], [219, -1188], [235.5, -1188], [214, -1200], [241.8, -1194]]) assert.ok(at(x, z) < 518, `a roof at ${at(x, z).toFixed(1)} over the court at ${x}, ${z}`);
  for (const [x, z, y] of [[-951.5, -842.5, 487], [-905, -844, 487], [-947, -835.5, 489.8], [-915, -833.2, 489.8], [-905, -838, 492.5], [-922, -838, 494.1], [-890, -837, 492.5], [-951.5, -834.5, 483.8], [-549, -1080, 510.3], [-548.8, -1074, 512.1]])
    assert.ok(Math.abs(at(x, z) - y) < 0.8, `roof at ${x}, ${z}: ${at(x, z).toFixed(1)}, the laser has ${y}`);
});

test('roofs: the Haute école de musique has a roof (its block belongs to the old post office, which is a model)', () => {
  const y = M[(-503 + N / 2) * W + (-63 + W / 2)];
  assert.ok(Math.abs(y - 505.5) < 1, `roof at ${y}`);
});

test('roofs: the hall of the building years over the old turntable of the station is not drawn, the pit lies open (w30)', () => {
  const at = (x, z) => M[Math.floor(z + N / 2) * W + Math.floor(x + W / 2)];
  for (const [x, z] of [[-539, -385], [-535.5, -392], [-530, -386], [-517, -387], [-541, -379]]) assert.ok(at(x, z) < 449, `a roof at ${at(x, z).toFixed(1)} over ${x}, ${z}`);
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
  assert.ok(missing < 3750, `missing ${missing} m2`);      // (8,500 before the roofs over the platforms of the station were counted too: w30)
  assert.ok(gone < 400, `gone ${gone} m2`);
});
