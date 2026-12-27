// The block Rue des Terreaux 2-10, Rue Mauborget 4-12 (w20, src/world/hero-palud/mauborget.js, report 132 "deserve a better model"). The numbers were read from the laser survey of 2025 once.
// Heights of its roofs, budgets and what is left of the surveyed house: test/hero-known.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-palud/geom.js';
import { MB, buildMauborget, mbFrame, mbNames } from '../src/world/hero-palud/mauborget.js';

const build = (lod) => { const B = new Builder(); buildMauborget(B, { lod }); return B; }, near = build('near'), far = build('far');
const tris = (B, only) => Object.entries(B.parts).filter(([m]) => !only || only.includes(m)).flatMap(([, { pos: P }]) => Array.from({ length: P.length / 9 }, (_, i) => P.slice(9 * i, 9 * i + 9)));
/** Along a street front: u, out of its measured line. */
const on = ({ o, t, n }, x, z) => [(x - o[0]) * t[0] + (z - o[1]) * t[1], (x - o[0]) * n[0] + (z - o[1]) * n[1]];

test('Mauborget: the three fronts stand on their measured lines, from the pavement to the cornice', () => {
  // corners of the fronts by the laser: Rue des Terreaux, the cut corner to the crossing, Rue Mauborget
  const at = [[-427.7, -941.7], [-395.8, -924.6], [-376.3, -931.0], [-356.9, -966.4]];
  for (const [k, L] of Object.entries(MB.lines)) {
    const i = ['terreaux', 'corner', 'mauborget'].indexOf(k); for (const p of [at[i], at[i + 1]]) assert.ok(Math.abs(on(L, ...p)[1] - 0.25) < 0.05, `${k}: the wall stands 0.25 m behind the outermost stones`);
    for (const [B, T] of [['near', tris(near, ['stone'])], ['far', tris(far, ['stone'])]]) {
      let wide = 0; for (const P of T) { const q = [0, 3, 6].map((j) => [...on(L, P[j], P[j + 2]), P[j + 1]]); if (!q.every(([u, c]) => u > -0.5 && u < L.L + 0.5 && Math.abs(c) < 0.05)) continue; const [a, b, c] = q; wide += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2; }
      assert.ok(wide > 0.45 * L.L * (MB.cornice - 494), `${B} ${k}: ${wide.toFixed(0)} m2 of wall on the line`);
    }
  }
});

test('Mauborget: three arches 10 m high over the shop at the corner, a glass canopy before it, dormers with an eye over each', () => {
  const C = MB.corner, F = mbFrame(); assert.equal(C.axes.length, 3); assert.ok(C.crown - C.slab > 9.5 && C.w > 3);
  const P = tris(near).map((t) => [0, 3, 6].map((k) => F.inv(t.slice(k, k + 3))));
  for (const u of C.axes) assert.ok(!P.some((t) => t.every((p) => Math.abs(p[0] - u) < 1.2 && p[1] > 503 && p[1] < 508 && Math.abs(p[2]) < 0.02) && Math.hypot(t[1][0] - t[0][0], t[1][1] - t[0][1]) > 1), `no wall in the arch at ${u}`);
  let roof = 0; for (const [a, b, c] of P) if ([a, b, c].every((p) => p[2] > 0.2 && p[2] < 4 && p[1] > 499.6 && p[1] < 500)) roof += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2; assert.ok(roof > 2 * 0.95 * 20.4 * 3.4, `canopy, both faces: ${roof.toFixed(0)} m2`);
  assert.deepEqual(mbNames(), ['Fooby']);
});

test('Mauborget: the two drives through the house come out at the court where the survey has them, and nothing stands in them', () => {
  // openings of the federal survey: street [u0, u1, height], court [u0, u1, height, depth]
  for (const [k, a, b] of [['terreaux', [-2.2, 1.9, 497.0], [-5.3, -1.0, 498.0, -13.2]], ['mauborget', [23.1, 26.8, 499.7], [23.0, 26.6, 499.6, -10]]]) {
    const { passage: p, out: q } = MB[k]; for (const i of [0, 1, 2]) assert.ok(Math.abs(p[i] - a[i]) < 0.15 && Math.abs(q[i] - b[i]) < 0.15, `${k}: ${p} / ${q}`); assert.ok(Math.abs(q[3] - b[3]) < 0.05);
    const T = tris(near).map((t) => [0, 3, 6].map((j) => [...on(MB.lines[k], t[j], t[j + 2]), t[j + 1]]));
    for (let c = 0.4; c > q[3] + 0.2; c -= 0.4) { const f = c > 0 ? 0 : c / q[3], u0 = p[0] + f * (q[0] - p[0]) + 0.1, u1 = p[1] + f * (q[1] - p[1]) - 0.1, y1 = Math.min(p[2], q[2]) - 0.1; const bad = T.find((t) => { const m = [0, 1, 2].map((j) => (t[0][j] + t[1][j] + t[2][j]) / 3); return Math.abs(m[1] - c) < 0.21 && m[0] > u0 && m[0] < u1 && m[2] < y1 && m[2] > 493; }); assert.equal(bad, undefined, `${k} at ${c.toFixed(1)}: ${JSON.stringify(bad)}`); }
  }
});

test('Mauborget: the seven other shops have their names on the fronts, over or on their windows', () => {
  const { places } = JSON.parse(fs.readFileSync(new URL('../pipeline/signs/places.json', import.meta.url))), mine = places.filter((p) => p.id.startsWith('mb-'));
  assert.equal(mine.length, 7);
  for (const p of mine) for (const s of p.signs) {
    const [x, z, h] = s.at, [k, L] = Object.entries(MB.lines).find(([, l]) => { const [u, c] = on(l, x, z); return u > 0 && u < l.L && Math.abs(c) < 0.3; }) ?? []; assert.ok(k, `${p.id} hangs on no front`);
    const out = (Math.atan2(L.n[0], -L.n[1]) * 180) / Math.PI; assert.ok(Math.abs(((h - out + 540) % 360) - 180) < 1, `${p.id} looks along ${h}`);
    assert.ok(s.abs > 496 && s.abs < MB.belt, `${p.id} at ${s.abs}`); assert.ok(p.general.length, `${p.id}: what is guessed is said`);
  }
});
