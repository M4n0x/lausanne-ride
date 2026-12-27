// Gaps in a step of the ground (w19): a retaining wall ended, the next one or a house stood a few metres further, and between the two the 2 m grid let the ground fall in steep green
// triangles: at about one of 25 places a rider passes. The missing pieces are measured on the laser of 2025 (pipeline/walls/gap_faces.json), the walls go on over them (pipeline/walls/gaps.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { loadScene } from '../tools/wall-teeth.mjs';
import { steepGround } from '../tools/steep-ground.mjs';

const scene = await loadScene(), steep = steepGround(await Heightfield.load(), scene);
const { pieces } = JSON.parse(fs.readFileSync(new URL('../pipeline/walls/gap_faces.json', import.meta.url)));

test('the walls go on over most of the measured gaps', () => {
  const near = ([x, z]) => scene.walls.some((w) => w.pts.some((a, k) => {
    const b = w.pts[k + 1];
    if (!b || Math.abs(a.x - x) > 60 || Math.abs(a.z - z) > 60) return false;
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - a.x - t * dx, z - a.z - t * dz) < 0.6;
  }));
  const middle = ({ a, p, to }) => (p.length ? p[p.length >> 1] : [(a[0] + to[0]) / 2, (a[1] + to[1]) / 2]), open = pieces.filter((q) => !near(middle(q)));
  assert.ok(pieces.length > 700, `${pieces.length} pieces`);
  assert.ok(open.length < 0.2 * pieces.length, `${open.length} of ${pieces.length} without a wall: ${open.slice(0, 5).map((q) => q.a.join(', ')).join('; ')}`);      // (left: no room beside a way, or the wall would run back and forth)
});

test('less bare steep ground beside the ways', () => {
  const m2 = steep.reduce((s, q) => s + q.m2, 0);
  assert.ok(steep.length < 2700 && m2 < 15250, `${steep.length} places, ${m2.toFixed(0)} m2`);      // (3,024 and 16,290 before the pieces)
});

test('places where the ground fell in triangles and a wall stands now', () => {
  for (const [x, z] of [[539.7, -695.6], [-796.4, -719], [-794.5, -742.8], [-776, 100], [24.5, -406.8], [759.8, -24], [-1177.5, -703.5], [-99, -1403.9], [-620.1, -943.8], [549.6, -690.8], [-377.2, -537.2], [329.4, -310.2]]) {
    assert.ok(!steep.some((q) => Math.hypot(q.x - x, q.z - z) < 4), `steep ground at ${x}, ${z}`);
  }
  // the lawn over the car park of Montbenon had a row of holes, 3 to 6 m deep, behind the parapet along the Flon
  const edge = steep.filter((q) => q.x > -664 && q.x < -624 && Math.abs(q.z - (-582.8 + (q.x + 646.2) * (q.x < -646.2 ? 0.321 : 0.327))) < 3.2);
  assert.deepEqual(edge, [], 'holes in the lawn of Montbenon');
});
