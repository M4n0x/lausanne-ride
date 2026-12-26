// Places where the robot cyclist stopped and the laser of 2025 shows an even way (w19). Heights along the way as the game rides them; levels read from
// swissSURFACE3D 2025 (ground points). Run: node --test test/stuck.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';

const { world, roads } = await loadWorld();
const ways = new Map(roads.ways.map((w) => [w.id, w]));

/** Ground and obstacles along a way within r m of (x, z), every 0.25 m. */
function along(id, x, z, r) {
  const p = ways.get(id)?.pts ?? [], S = [];
  let s = 0, y = null;
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / 0.25));
    for (let k = 0; k < n; k++) {
      const a = p[i - 2] + (dx * k) / n, b = p[i - 1] + (dz * k) / n;
      if (Math.hypot(a - x, b - z) > r) continue;
      const g = world.groundAt(a, b, (y ?? 1000) + 0.3, {});
      y = g.y;
      S.push({ s: s + (L * k) / n, x: a, z: b, y, hit: world.collide(a, b, 0.45, y, {}).hit });
    }
    s += L;
  }
  return S;
}
/** The largest step within 0.5 m. */
const step = (S) => S.reduce((m, q, i) => { for (let k = i + 1; k < S.length && S[k].s - q.s < 0.55; k++) m = Math.max(m, Math.abs(S[k].y - q.y)); return m; }, 0);

const EVEN = [ // way, x, z, level there by the laser
  [1209093170, -405.1, 1.9, 416.5, 'the pavement at the foot of the stairs'],
  [1358629994, -917.4, -1142.7, 496.3, 'the pavement at the head of the stairs, Avenue d\'Echallens'],
  [44785453, 169.5, 737.2, 389.9, 'the path along the garden wall'],
  [668665516, 408.6, -1218.4, null, 'the path over the ramp'],
  [293241200, -141.1, 16.6, 431.9, 'the terrace before house 3172'],
];

test('no ledge across paths that are even in the laser', () => {
  const bad = [];
  for (const [id, x, z, level, name] of EVEN) {
    const S = along(id, x, z, 2.5), d = step(S), y = S.reduce((u, v) => (Math.hypot(v.x - x, v.z - z) < Math.hypot(u.x - x, u.z - z) ? v : u), S[0]).y;
    if (!(d < 0.55) || (level && Math.abs(y - level) > 0.45)) bad.push(`${name}: step ${d.toFixed(2)} m, ${y.toFixed(2)} m instead of ${level}`);
  }
  assert.deepEqual(bad, []);
});

test('a bicycle fits through the passages between houses', () => {
  const bad = [];
  for (const [id, x, z, name] of [[45781018, -383.3, -1035.9, 'between 635 and 3046'], [375289881, 130.2, -709.4, 'Ruelle des Tanneurs']]) {
    const S = along(id, x, z, 2), n = S.filter((q) => q.hit).length;
    if (!S.length || n) bad.push(`${name}: ${n} of ${S.length} places blocked`);
  }
  assert.deepEqual(bad, []);
});

test('no trunk stands on the edge of a stair or a pavement where the laser has none', () => {
  const spots = [[-850.1, 92.1], [360.2, -176.4], [395.3, -302.7]];
  assert.deepEqual(world.circles.filter((c) => String(c?.id).startsWith('tree') && spots.some(([x, z]) => Math.hypot(c.x - x, c.z - z) < 1.9)).map((c) => [c.x, c.z]), []);
});
