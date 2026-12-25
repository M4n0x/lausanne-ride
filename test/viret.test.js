// Rue Pierre-Viret, south side, and the metro house at the Flon (w19, reports 8, 9 and 19): the wall under the terrace is one piece, the ground
// on both sides of it is even, and no bank of the hill stands out of the gap between two houses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';

const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(fileURLToPath(new URL('../public/data/walls/walls.json.gz', import.meta.url))))));
const hf = await Heightfield.load();

test('Rue Pierre-Viret: one wall from the covered stairs to the stair by the houses, the terrace behind it level, its foot on the path', () => {
  const parts = walls.filter((w) => w.id === 'viret-sued');
  assert.equal(parts.length, 1, `${parts.length} pieces`);
  const P = parts[0].pts, a = P[0], b = P.at(-1);
  assert.ok(Math.hypot(a.x - 19.7, a.z + 878.9) < 0.6 && Math.hypot(b.x - 48.5, b.z + 844.9) < 0.6, 'from end to end');
  const top = [], foot = [];
  for (let k = 0; k + 1 < P.length; k++) {
    const p = P[k], q = P[k + 1], L = Math.hypot(q.x - p.x, q.z - p.z), ux = (q.x - p.x) / L, uz = (q.z - p.z) / L;
    for (let s = 0.5; s < L; s += 0.5) { // the low side is on the right
      const x = p.x + ux * s, z = p.z + uz * s, y0 = p.yb + (q.yb - p.yb) * s / L;
      if (Math.hypot(b.x - x, b.z - z) < 1.5) continue;      // (the stair up to the terrace begins there)
      top.push(hf.getHeight(x + uz * 1.2, z - ux * 1.2));
      foot.push([hf.getHeight(x - uz * 0.8, z + ux * 0.8), y0, x, z]);
    }
  }
  assert.ok(Math.min(...top) > 512.2 && Math.max(...top) < 513.4, `terrace from ${Math.min(...top).toFixed(2)} to ${Math.max(...top).toFixed(2)}`);
  for (let k = 1; k < top.length; k++) assert.ok(Math.abs(top[k] - top[k - 1]) < 0.15, `a step of ${(top[k] - top[k - 1]).toFixed(2)} m on the terrace at (${foot[k][2].toFixed(1)}, ${foot[k][3].toFixed(1)})`);
  for (const [y, y0, x, z] of foot) assert.ok(y > 504.4 && y < 508 && y > y0, `foot ${y.toFixed(2)}, wall from ${y0.toFixed(2)} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  for (let k = 1; k < foot.length; k++) assert.ok(Math.abs(foot[k][0] - foot[k - 1][0]) < 0.5, `a step of ${(foot[k][0] - foot[k - 1][0]).toFixed(2)} m on the path at (${foot[k][2].toFixed(1)}, ${foot[k][3].toFixed(1)})`);
});

test('Flon: the hill stays behind the metro entrance and the shop, no rock stands out between them (report 19)', () => {
  // the hidden step in the ground runs through the house on the hill's side: up to 1 m before it the yard is level
  const L = [[-253.9, -652.9], [-255.6, -655.2], [-257.1, -656.5], [-255.25, -665.5], [-253.63, -673.0]], high = [];
  for (let k = 0; k + 1 < L.length; k++) {
    const [a, b] = [L[k], L[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    for (let s = 0; s < l; s += 0.5) for (const d of [1, 2, 3]) {
      const x = a[0] + ux * s - uz * d, z = a[1] + uz * s + ux * d, y = hf.getHeight(x, z);
      if (z > -673 && y > 479.9) high.push(`${y.toFixed(1)} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
    }
  }
  assert.deepEqual(high, []);
});
