// The m2 in the open between the stations Grancy and Délices (w19, reports 98 and 111): the rails where the laser has them, and nothing on them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';

const [hf, metro, wallData] = await Promise.all([Heightfield.load(), assets.loadJSON('metro/metro.json'), assets.loadJSON('walls/walls.json.gz')]);
const walls = parseWalls(wallData);
const lines = Array.isArray(metro.lines) ? metro.lines : Object.values(metro.lines);
const tracks = lines.find((l) => l.id === 'm2').tracks.map(({ pts }) => { const P = []; for (let i = 0; i < pts.length; i += 3) if (pts[i] < -390 && pts[i] > -470 && pts[i + 1] > -66 && pts[i + 1] < 186) P.push([pts[i], pts[i + 1], pts[i + 2]]); return P; });
/** Every metre of the two tracks in the open: → [x, z, y of the rails, unit vector across] */
function* metres() {
  for (const P of tracks) for (let k = 0; k + 1 < P.length; k++) {
    const [a, b] = [P[k], P[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > 40) continue;
    for (let s = 0; s < l; s += 1) { const f = s / l; yield [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, -(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }
  }
}

test('m2 between Grancy and Délices: the rails on the bed of the laser, and nothing on them', () => {
  const bed = [[-64, 424.6], [-50, 424], [-35, 423.3], [-19.6, 422.5]];
  for (const P of tracks) for (const [z, y] of bed) {
    const k = P.findIndex((p, i) => i + 1 < P.length && (p[1] - z) * (P[i + 1][1] - z) <= 0), f = (z - P[k][1]) / (P[k + 1][1] - P[k][1]), r = P[k][2] + (P[k + 1][2] - P[k][2]) * f;
    assert.ok(Math.abs(r - y) < 0.35, `rails at z ${z}: ${r.toFixed(2)}, bed ${y}`);
  }
  let n = 0; const high = [];
  for (const [x, z, y, nx, nz] of metres()) {
    n++;
    for (const o of [-1.1, 0, 1.1]) { const g = hf.getHeight(x + nx * o, z + nz * o); if (g > y + 0.12) high.push([x, z, (g - y).toFixed(1)].map((v) => Math.round(v * 10) / 10).join(' ')); }
  }
  assert.ok(n > 400, `${n} m`);
  assert.deepEqual(high, [], 'ground over the rails');
  for (const w of walls) for (let k = 0; k + 1 < w.pts.length; k++) {
    const a = w.pts[k], b = w.pts[k + 1];
    if (Math.min(a.x, b.x) > -385 || Math.max(a.x, b.x) < -475 || Math.min(a.z, b.z) > 186 || Math.max(a.z, b.z) < -64) continue;
    for (const [x, z, y, nx, nz] of metres()) {
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / l ** 2;
      if (t < 0 || t > 1) continue;
      const d = Math.hypot(a.x + (b.x - a.x) * t - x, a.z + (b.z - a.z) * t - z), top = a.yt + (b.yt - a.yt) * t;
      assert.ok(d > 1.45 || top < y || w.k === 'portal' || w.k === 'barrel', `wall ${w.id} ${d.toFixed(1)} m from the rails at ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  }
});

test('beside the m2 the ground lies at its own level: the lane 0.5 to 6 m under the track, not a pit', () => {
  for (const [x, z, y] of [[-404.6, -54, 422.1], [-413.5, -34, 416.7], [-416, -22, 416.5]]) assert.ok(Math.abs(hf.getHeight(x - 1.5, z) - y) < 0.9, `${x}, ${z}: ${hf.getHeight(x - 1.5, z).toFixed(1)}, measured ${y}`);
  for (const [x, z] of [[-404, -40], [-401, -50]]) assert.ok(hf.getHeight(x, z) > 422.6, `pit at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(1)}`);
});
