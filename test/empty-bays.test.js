// The measured parking bays can be used (w20u): a kerb, a walking line, a cycle lane, a trunk or a fence of the game stood where real cars stood, 1,064 of 6,182 bays could take no car.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadPlacementEnv, paintedKeepOut, baysAstride } from '../pipeline/traffic/placement-env.mjs';
import { inRoom } from '../src/world/traffic/placement.js';
import { sectionOf } from '../src/world/roads/edges.js';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const survey = json('pipeline/roads/street_survey.json'), roads = json('public/data/roads/roads.json'), ways = new Map(roads.ways.map((w) => [w.id, w]));
const bays = survey.stalls.flatMap(([way, , L, W, ...q]) => Array.from({ length: q.length / 3 }, (_, i) => ({ way, L, W, x: q[3 * i], z: q[3 * i + 1], h: (q[3 * i + 2] * Math.PI) / 180 })));
/** where (x, z) lies along a way: { s, t (m to its right), ux, uz } */
const on = (w, x, z) => {
  let b = null, s = 0;
  for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const dx = w.pts[i + 2] - w.pts[i], dz = w.pts[i + 3] - w.pts[i + 1], l = Math.hypot(dx, dz) || 1e-9, a = ((x - w.pts[i]) * dx + (z - w.pts[i + 1]) * dz) / l, f = Math.max(0, Math.min(l, a)), d = Math.hypot(x - w.pts[i] - (dx * f) / l, z - w.pts[i + 1] - (dz * f) / l);
    if (!b || d < b.d) b = { d, s: s + f, t: ((z - w.pts[i + 1]) * dx - (x - w.pts[i]) * dz) / l, ux: dx / l, uz: dz / l };
    s += l;
  }
  return b;
};

test('a car finds its place in more than nine of ten measured bays', async () => {
  const env = await loadPlacementEnv(), inMap = bays.filter((b) => Math.abs(b.x) < 1239 && Math.abs(b.z) < 1489), empty = {}; let n = 0;
  for (const b of inMap) {
    const c = { x: b.x, z: b.z, heading: b.h, type: 0, bay: true, room: { x: b.x, z: b.z, L: b.L, W: b.W } }, { A, B } = inRoom(c), dx = Math.sin(b.h), dz = -Math.cos(b.h); let why = null, free = false;
    for (const i of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6]) for (const j of free ? [] : [0, -1, 1, -2, 2, -3, 3]) if (!free) { const u = (A * i) / 6, v = (B * j) / 3, r = env.check({ ...c, x: b.x + dx * u - dz * v, z: b.z + dz * u + dx * v }); if (!r) free = true; else why ??= r; }
    if (!free) { n++; empty[why] = (empty[why] ?? 0) + 1; }
  }
  assert.ok(n < 0.1 * inMap.length, `${n} of ${inMap.length} bays take no car: ${JSON.stringify(empty)}`);
});

test('bays along a kerb end at it: over it only where cars stood on the pavement (`astride`)', () => {
  const up = new Set(baysAstride(survey, roads).map(([x, z]) => `${x},${z}`)), over = []; let n = 0;
  for (const b of bays) {
    const w = ways.get(b.way); if (!w?.e || up.has(`${b.x},${b.z}`)) continue;
    const q = on(w, b.x, b.z), sd = q.t > 0 ? 1 : -1; if (Math.abs(Math.sin(b.h) * q.ux - Math.cos(b.h) * q.uz) < 0.97 || Math.abs(q.t) > 9) continue;
    const m = Math.abs(q.t) + b.W / 2 - sectionOf(w).kerb(q.s, sd); n++;
    if (m > 0.12 && m < 0.6) over.push(`${w.name ?? w.id} ${b.x}, ${b.z}: ${m.toFixed(2)} m`);
  }
  assert.ok(over.length < 0.05 * n, `${over.length} of ${n} bays run over the kerb: ${over.slice(0, 5).join('; ')}`);
});

test('a cycle lane lies between its line and the kerb, not in the road, whichever way its line was drawn', () => {
  const strips = paintedKeepOut(survey, roads), lines = survey.lines.filter((l) => l[0] === 'cycle'); let wrong = 0, n = 0;
  lines.forEach((l, i) => {
    const w = ways.get(l[4]); if (!w) return;
    const k = 2 * ((l[5].length / 2) >> 1) - 2, p = strips[i].pts, a = on(w, (l[5][k] + l[5][k + 2]) / 2, (l[5][k + 1] + l[5][k + 3]) / 2), b = on(w, (p[k] + p[k + 2]) / 2, (p[k + 1] + p[k + 3]) / 2);
    if (a.d > 12) return;
    n++; if ((b.t - a.t) * l[2] < 0) wrong++;
  });
  assert.ok(n > 200 && wrong <= 0.03 * n, `${wrong} of ${n} on the wrong side of their line`);
});

test('where cars stand nose-in on the level of the street the kerb runs behind them, not before their wheels (w20x)', () => {
  // the laser of 2025 has its step 2.0 to 2.7 m behind the middle of these cars and none before them
  const behind = [[417098234, -520.32, -519.41, 'Chemin de Préville'], [417098234, -508.05, -549.6, 'the same, further up'], [417098234, -501.7, -571, 'the same, the upper row'], [24857230, -522.1, 659.25, 'Rue du Liseron'], [24857230, -527.31, 658.1, 'the same'],
    [23407536, -884.3, -753.2, 'Avenue Louis-Ruchonnet'], [1539338362, -884.15, -758, 'the same, at the corner'], [26486561, 192.57, -1227.21, 'Chemin de Couvaloup'], [26486561, 191.52, -1224.94, 'the same']];
  for (const [way, x, z, name] of behind) { const w = ways.get(way), q = on(w, x, z), k = sectionOf(w).kerb(q.s, q.t > 0 ? 1 : -1); assert.ok(k > q.d + 1.4 && k < q.d + 3.6, `${name}, ${x}, ${z}: the kerb is ${(k - q.d).toFixed(1)} m behind the middle of the car`); }
  // between two streets, before a house on the level of the street: no kerb at all
  for (const [way, x, z, name] of [[24497358, 96.75, 422, 'Avenue Fantaisie'], [24497358, 94.1, 429.7, 'the same'], [229151145, -202, -437.2, 'Avenue Sainte-Luce'], [229151145, -194.8, -434.9, 'the same']]) { const w = ways.get(way), q = on(w, x, z); assert.equal(sectionOf(w).pavement(q.s, q.t > 0 ? 1 : -1), 0, `${name}, ${x}, ${z}: no kerb`); }
});
