// w19, report 95: the slope between Avenue Jules-Gonin and Avenue Jean-Jacques-Mercier. One wall below, a planted bank with the path of
// setts over it, and along the pavement above a railing, a fence, a hedge and a railing that follow one another without a hole.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { parseHedges } from '../src/world/grass/format.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz')))));
const dist = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
const toLine = (x, z, line) => Math.min(...line.slice(1).map((b, k) => dist(x, z, ...line[k], ...b)));

test('gonin: one wall along the lower pavement, from the car park to the steps, its top without a jump', () => {
  const low = walls.filter((w) => w.id === 'gonin-bas');
  assert.equal(low.length, 1);
  const p = low[0].pts;
  assert.ok(Math.min(...p.map((q) => q.x)) < -463 && Math.max(...p.map((q) => q.x)) > -398, 'from end to end');
  for (let k = 1; k < p.length; k++) {
    const slope = Math.abs(p[k].yt - p[k - 1].yt) / Math.hypot(p[k].x - p[k - 1].x, p[k].z - p[k - 1].z);
    assert.ok(slope < 0.4, `top jumps at (${p[k].x}, ${p[k].z}): ${slope.toFixed(2)} m per m`);
    assert.ok(p[k].yt - p[k].yb > 1 && p[k].yt - p[k].yb < 4.2, `${(p[k].yt - p[k].yb).toFixed(1)} m high at (${p[k].x}, ${p[k].z})`);
  }
  for (const end of ['gonin-haut', 'gonin-rampe', 'gonin-marches']) assert.ok(walls.some((w) => w.id === end), end);
});

test('gonin: no wall on the bank over it', () => {
  const bank = [[-446, -709], [-440, -706.3], [-433, -703.5], [-425, -702], [-410, -703], [-402, -702.5]];
  const on = walls.filter((w) => !String(w.id).startsWith('gonin') && w.pts.some((q) => toLine(q.x, q.z, bank) < 2.5));
  assert.deepEqual(on.map((w) => `${w.id} ${w.pts[0].x},${w.pts[0].z}`), []);
});

test('gonin: the bank lies as measured (swissSURFACE3D 2025)', async () => {
  const hf = await Heightfield.load();
  const spots = [[-459.3, -716.8, 485.1], [-452.1, -712.6, 490.12], [-452.6, -710.2, 491.2], [-444.2, -710.9, 489.08], [-444.8, -708.5, 490.81], [-436.4, -709.2, 487.94], [-437, -706.8, 489.58],
    [-428.1, -709.9, 485.74], [-428.6, -707.5, 487.15], [-429.2, -705.1, 488.53], [-420.3, -708.2, 485.29], [-420.8, -705.8, 486.93], [-412.5, -706.5, 485.03], [-413, -704.1, 486.04],
    [-413.5, -701.6, 488.87], [-404.6, -704.8, 484.17], [-405.2, -702.4, 486.61], [-405.7, -699.9, 488.71]];
  const off = spots.map(([x, z, y]) => hf.getHeight(x, z) - y), mean = off.reduce((s, d) => s + Math.abs(d), 0) / off.length;
  assert.ok(mean < 0.2, `${mean.toFixed(2)} m on average: ${off.map((d) => d.toFixed(2)).join(' ')}`);
  assert.ok(Math.max(...off.map(Math.abs)) < 0.75, off.map((d) => d.toFixed(2)).join(' '));
});

test('gonin: the edge of the upper pavement is closed from the ramp to the footbridge, but for the path of setts', async () => {
  const props = parseProps(await assets.loadJSON(PROPS_FILE)), hedges = parseHedges(zlib.gunzipSync(fs.readFileSync(data('grass/hedges.bin.gz'))));
  const { lines } = JSON.parse(fs.readFileSync(new URL('../pipeline/props/edges.json', import.meta.url)));
  const have = [...props.fences.flatMap((f) => f.pts.slice(1).map((b, k) => [f.pts[k].x ?? f.pts[k][0], f.pts[k].z ?? f.pts[k][1], b.x ?? b[0], b.z ?? b[1]])),
    ...hedges.map((h) => [h.x0, h.z0, h.x1, h.z1])];
  let n = 0;
  for (const l of lines.filter((q) => q.name.includes('Gonin'))) {
    for (let k = 1; k < l.p.length; k++) {
      const [a, b] = [l.p[k - 1], l.p[k]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = 0; s < L; s += 0.5) {
        const x = a[0] + (b[0] - a[0]) * s / L, z = a[1] + (b[1] - a[1]) * s / L; n++;
        assert.ok(have.some((h) => dist(x, z, ...h) < 0.6), `${l.name}: nothing at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      }
    }
  }
  // between the two railings beside it: the parapet over the mouth of the ramp
  const mouth = walls.find((w) => w.kind === 'portal' && w.id === 23407008);
  assert.ok(mouth.pts.every((q) => q.yt > 492.7), `parapet at ${mouth.pts.map((q) => q.yt)}`);
  assert.ok(n > 350, `${n} places looked at`);
  const net = props.fences.filter((f) => f.chainlink && f.pts.some((q) => (q.x ?? q[0]) < -410 && (q.x ?? q[0]) > -470));
  assert.equal(net.length, 2, 'the fence of wire on both sides of the path');
});

test('gonin: the path of setts and its eight steps as wide as they are', async () => {
  const ways = (await assets.loadJSON('roads/roads.json')).ways;
  assert.equal(ways.find((w) => w.id === 191637307).width, 1.6);
  const steps = ways.find((w) => w.id === 560083742);
  assert.equal(steps.width, 1.6);
  assert.equal(steps.stepCount, 8);
});
