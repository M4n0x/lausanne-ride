// Walls in the south-west placed on the laser points of 2025 (pipeline/walls/southwest.json), and the ground beside walls whose levels were set by hand (w19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';
import { pieces, edgeGap } from './spans.js';

const read = (rel) => fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)));
const walls = JSON.parse(zlib.gunzipSync(read('public/data/walls/walls.json.gz'))).walls;
const placed = JSON.parse(read('pipeline/walls/southwest.json'));
const ways = JSON.parse(read('public/data/roads/roads.json')).ways;
const hf = await Heightfield.load();
const points = (w) => Array.from({ length: w.p.length / 4 }, (_, k) => w.p.slice(4 * k, 4 * k + 4));

/** Every half metre along a line of [x, z, foot, top], not the last 0.7 m of its ends: the place, the normal to its right and both levels. */
function* along(line) {
  const len = line.map((p, k) => (k ? Math.hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]) : 0)), all = len.reduce((a, b) => a + b, 0);
  for (let k = 1, at = 0; k < line.length; at += len[k++]) {
    const [a, b, L] = [line[k - 1], line[k], len[k]];
    for (let s = 0.25; s < L; s += 0.5) {
      if (at + s < 0.7 || at + s > all - 0.7) continue;
      const v = a.map((q, i) => q + (b[i] - q) * s / L);
      yield { x: v[0], z: v[1], foot: v[2], top: v[3], nx: -(b[1] - a[1]) / L, nz: (b[0] - a[0]) / L };
    }
  }
}

test('south-west: each wall placed by hand holds up a step, the ground on both sides on the level the laser has there', () => {
  let bad = 0, n = 0;
  const worst = [];
  for (const [name, line] of Object.entries(placed)) {
    assert.ok(walls.some((w) => w.id === name && w.l), `${name} is not built`);
    let off = 0, m = 0;
    for (const p of along(line)) {
      const low = hf.getHeight(p.x + p.nx * 0.7, p.z + p.nz * 0.7), high = hf.getHeight(p.x - p.nx * 0.7, p.z - p.nz * 0.7);
      m++;
      if (high - low < 0.5 * (p.top - p.foot)) off++;
    }
    bad += off; n += m;
    if (off > Math.max(3, 0.3 * m)) worst.push(`${name}: ${off / 2} of ${m / 2} m`);
  }
  assert.deepEqual(worst, [], 'walls without their step');
  assert.ok(bad < 0.08 * n, `${bad / 2} of ${n / 2} m without a step`);
});

test('Montbenon: the front of the car park has one level top, no battlements', () => {
  const tops = walls.filter((w) => String(w.id).startsWith('montbenon-parking')).flatMap((w) => points(w).map((p) => p[3]));
  assert.ok(tops.length > 8 && Math.min(...tops) > 484.5 && Math.max(...tops) < 485, `tops ${Math.min(...tops)} to ${Math.max(...tops)}`);
});

test('south-west: the walls placed by hand stand beside the ways, not on them', () => {
  const on = new Set();
  for (const w of walls.filter((q) => String(q.id).startsWith('sw-'))) for (const [x, z] of points(w)) for (const r of ways) {
    if (r.bridge || r.tunnel || r.ys || r.area || r.id === 862069089) continue;      // (that one goes into the station's passage, through the wall)
    for (const s of pieces(r)) if (edgeGap(s, x, z) < -0.3) on.add(`${w.id} on ${r.id} at (${x}, ${z}) ${edgeGap(s, x, z).toFixed(2)}`);
  }
  assert.deepEqual([...on], []);
});

test('no step behind a house front that is the step of a wall placed by hand beside it, found a second time', () => {
  const twice = [];
  for (const w of walls.filter((q) => q.g && q.id === 'cliff')) for (const [name, line] of Object.entries(placed)) {
    let near = 0;
    for (const [x, z, base, top] of points(w)) for (const p of along(line)) {
      if (Math.hypot(p.x - x, p.z - z) < 2.8 && Math.min(p.top, top) - Math.max(p.foot, base + 0.4) > 0.6 * (p.top - p.foot)) { near++; break; }
    }
    if (near > 1) twice.push(`${name}: (${w.p[0]}, ${w.p[1]})`);
  }
  assert.deepEqual(twice, []);
});

test('trails down a steep slope lie on it, and leave the path below where it is (w19)', () => {
  // [x, z, height]: ground points of 2025. Held to a slope of 28 % they were 0.8 to 1.7 m off, 1.1 m in the mean. What is left: where two trails meet
  // both take the level between them, and vertices 2 m apart cannot follow a bend 1.2 m wide
  const at = [[-891.2, -40.5, 417.52], [-893.5, -38.5, 417.41], [-901.8, -30.0, 417.13], [-907.2, -22.8, 416.87], [-883.7, -28.2, 425.11], [-886.0, -32.6, 423.31], [-890.3, -28.4, 422.52]];
  const off = at.map(([x, z, y]) => Math.abs(hf.getHeight(x, z) - y));
  assert.ok(off.reduce((a, b) => a + b, 0) / off.length < 0.75 && Math.max(...off) < 1.1, off.map((v) => v.toFixed(2)).join(', '));
});

test('Tunnel de la Fraisse: beside its upper mouth the street lies in front of the short wall and the hill behind it, not the other way round (w19)', () => {
  const at = [[-535.0, -351.0, 441.4], [-537.0, -349.0, 441.0], [-533.0, -347.0, 447.5], [-535.0, -345.0, 447.5]];   // [x, z, height]: ground points of 2025
  const off = at.map(([x, z, y]) => Math.abs(hf.getHeight(x, z) - y));
  assert.ok(Math.max(...off) < 1, off.map((v) => v.toFixed(2)).join(', '));
});

// Avenue William-Fraisse, lower mouth: a house in steps up the bank (1429, terraces at 437.7, 443.4 and 446.5 m) stood in the ground as the bank itself
// and came through its own roofs in spikes. Beside it the bed of the railway, 442.2 m (laser 2025).
test('Avenue William-Fraisse: the ground stays under the terraces of the house beside the lower mouth', () => {
  for (const [x, z] of [[-569, -292], [-566, -290], [-563.5, -290]]) assert.ok(hf.getHeight(x, z) < 437.7, `ground ${hf.getHeight(x, z).toFixed(1)} at (${x}, ${z}) in the house`);
  assert.ok(Math.abs(hf.getHeight(-561, -302) - 442.3) < 1, `bed ${hf.getHeight(-561, -302).toFixed(1)}`);
});

// (finds 63, 64; w19) its front was drawn 3.2 m further out than the edge of the deck
test('Avenue William-Fraisse: the front stands on the edge of the deck, the street before it lies open', () => {
  const [ax, az, , , bx, bz] = walls.find((w) => w.k === 'portal' && w.id === 24976122 && w.p[1] > -330).p;
  const L = Math.hypot(bx - ax, bz - az);
  for (const [x, z] of [[-572.2, -311.1], [-568, -308.45], [-563.75, -305.8]]) {      // where the laser meets the parapet
    const d = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / L;
    assert.ok(d < 0.5, `front ${d.toFixed(2)} m from the edge of the deck at (${x}, ${z})`);
  }
  for (const [x, z] of [[-573, -309], [-570, -306.5], [-567.5, -304.5], [-576.5, -311]]) assert.ok(hf.getHeight(x, z) < 437.5, `ground ${hf.getHeight(x, z).toFixed(1)} at (${x}, ${z})`);
});
