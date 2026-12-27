// Terraces, yards and beds behind a pavement (pipeline/walls/yards.json, w19): a wall stands on their edge, and the ground is level with its foot before it and with its top behind it, as the
// laser of 2025 has both. Before, the 2 m grid drew the step as spikes and mounds in front of the houses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';

const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url));
const yards = JSON.parse(read('pipeline/walls/yards.json')), walls = parseWalls(JSON.parse(zlib.gunzipSync(read('public/data/walls/walls.json.gz'))));
const LIMIT = 0.045;   // of the corners beside them (w19: set below what the ground had without these walls)
const hf = await Heightfield.load();

/** the place of (x, z) along a line of points: distance, side (> 0: low), foot and top there; null before its ends */
function beside(p, x, z) {
  let best = null;
  for (let i = 0; i + 1 < p.length; i++) {
    const [ax, az, af, at] = p[i], [bx, bz, bf, bt] = p[i + 1], ux = bx - ax, uz = bz - az, l = Math.hypot(ux, uz), t = ((x - ax) * ux + (z - az) * uz) / l / l;
    if (t < -0.2 || t > 1.2) continue;
    const u = Math.max(0, Math.min(1, t)), d = Math.hypot(x - ax - ux * u, z - az - uz * u);
    if (!best || d < best.d) best = { d, side: ((z - az) * ux - (x - ax) * uz) / l, foot: af + (bf - af) * u, top: at + (bt - at) * u };
  }
  return best;
}

test('every one of these walls is drawn along its whole line', () => {
  const gone = [];
  for (const [id, { p }] of Object.entries(yards)) for (let i = 0; i + 1 < p.length; i++) {
    const x = (p[i][0] + p[i + 1][0]) / 2, z = (p[i][1] + p[i + 1][1]) / 2;
    const near = walls.some((w) => w.pts.some((a, k) => { const b = w.pts[k + 1]; if (!b) return false; const l2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1, u = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / l2)); return Math.hypot(x - a.x - u * (b.x - a.x), z - a.z - u * (b.z - a.z)) < 0.7; }));   // (the build moves a wall aside for a path, here by 0.6 m at most)
    if (!near) gone.push(`${id} (${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
  assert.deepEqual(gone, []);
});

test('the ground beside them is level with their foot and their top', () => {
  const off = []; let n = 0;
  for (const [id, { p }] of Object.entries(yards)) {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    for (let x = 2 * Math.floor(Math.min(...xs) / 2) - 1; x < Math.max(...xs) + 3; x += 2) for (let z = 2 * Math.floor(Math.min(...zs) / 2) - 1; z < Math.max(...zs) + 3; z += 2) {
      const b = beside(p, x, z);
      if (!b || b.d < 0.3 || b.d > 1.8) continue;
      const want = b.side > 0 ? b.foot : b.top, h = hf.getHeight(x, z); n++;
      if (Math.abs(h - want) > 0.6) off.push(`${id} (${x}, ${z}) ${h.toFixed(2)} for ${want.toFixed(2)}`);
    }
  }
  assert.ok(n > 80, `${n} corners`);
  assert.ok(off.length <= LIMIT * n, `${off.length} of ${n}: ${off.slice(0, 40).join('; ')}`);
});

test("yard west of the children's hospital: a platform over the street, one ramp up to the yard and one down to a gate under it (laser of 2025), no pit", () => {
  const at = (x, z, y, d = 0.35) => { const h = hf.getHeight(x, z); if (Math.abs(h - y) > d) off.push(`(${x}, ${z}) ${h.toFixed(2)} for ${y}`); }, off = [];
  for (const [x, y] of [[568, 574.6], [571, 574.7], [574, 575.05], [577, 575.5], [580, 575.95], [583, 576.3], [587, 576.45]]) for (const z of [-1262, -1260.5]) at(x, z, y);       // up
  for (const [x, y] of [[568, 574.6], [570, 574.3], [573, 573.7], [576, 573.1], [579, 572.65], [582, 572.35], [585, 572.2]]) for (const z of [-1271.5, -1270]) at(x, z, y);     // down
  for (const [x, z] of [[590, -1270], [596, -1268], [604, -1266], [592, -1262]]) at(x, z, 576.55); for (const [x, y] of [[562, 570.2], [563, 570.2]]) at(x, -1271, y);              // yard, street
  assert.deepEqual(off, []);
  const { p } = JSON.parse(read('pipeline/props/edges.json')).lines.find((l) => l.name.includes("children's hospital")); for (const [x, z] of p.slice(1, 4)) at(x + 0.5, z - 0.5, 574.65, 0.3); assert.deepEqual(off, [], 'its railing stands on the platform');
});
