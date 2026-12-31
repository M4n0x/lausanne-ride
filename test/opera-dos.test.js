// The back of the Opéra de Lausanne on the Rue Beau-Séjour and the Rue Charles-Monnard (w20, report 151 "deserve better model"): stage, side stage and workshops of 2012 stood there as a stone
// house with rows of windows. They are a block in a skin of steel panels, 1 m wide in seven rows, with a red gate for the sets, the stage tower in strips a third as wide, and the white walls of
// the old stage house and of the yard. Model: src/world/hero-palud/opera-dos.js, the skin: pattern 21 of facade-shader.js.
// Edges and tops: laser survey of 2025 (lines through the outermost points of every metre, 4 cm scatter), [u, c] in the frame of the opera. Rows, gate and doors: photos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../src/robot/load-world.js';
import { drawnTriangles } from '../tools/ghost-walls.mjs';
import { Builder } from '../src/world/hero-palud/geom.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { FACADE_PARS } from '../src/world/hero-palud/facade-shader.js';

const W = await loadWorld(), hf = W.heightfield, world = W.world, h = KNOWN.opera, F = h.frame();
const make = (lod) => { const B = new Builder(); h.build(B, { lod }); return B; }, near = make('near'), far = make('far');
/** Triangles of a model in the frame of the opera: corners, material, pattern, colour, pattern coordinates. */
const list = (B) => Object.entries(B.parts).flatMap(([m, p]) => Array.from({ length: p.pos.length / 9 }, (_, i) => ({ m, v: [0, 3, 6].map((k) => F.inv(p.pos.slice(9 * i + k, 9 * i + k + 3))), pat: p.pat[3 * i], col: p.col.slice(9 * i, 9 * i + 3), uv: [0, 2, 4].map((k) => p.uv.slice(6 * i + k, 6 * i + k + 2)) })));
/** The first thing a look from p along d meets: { t, …triangle }. */
function look(T, p, d, reach = 6) {
  let best = null;
  for (const q of T) {
    const [a, b, c] = q.v, e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]), n = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * n[0] + e[1] * n[1] + e[2] * n[2]; if (Math.abs(det) < 1e-9) continue;
    const s = [0, 1, 2].map((k) => p[k] - a[k]), u = (s[0] * n[0] + s[1] * n[1] + s[2] * n[2]) / det; if (u < -1e-6 || u > 1.000001) continue;
    const r = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det; if (v < -1e-6 || u + v > 1.000001) continue;
    const t = (f[0] * r[0] + f[1] * r[1] + f[2] * r[2]) / det; if (t > 0 && t < reach && (!best || t < best.t)) best = { ...q, t, at: q.uv[0].map((w, k) => w + (q.uv[1][k] - w) * u + (q.uv[2][k] - w) * v) };
  }
  return best;
}
const ROWS = [479.58, 482.31, 484.8, 487.24, 489.32, 491.18, 492.75], TOWER = [495.49, 497.97, 500.23, 502.2, 503.99, 505.49, 506.48]; // tops of the rows
// name, from, to (left to right seen from outside), foot, top, tops of its rows
const SIDES = [
  ['south', [57.57, -51.87], [0.5, -51.41], 477.3, 492.75, ROWS], ['east', [0.5, -51.41], [0.25, -33.57], 480.0, 492.75, ROWS], ['north, east part', [0.25, -33.6], [6.0, -33.66], 485.6, 492.75, ROWS],
  ['west', [57.32, -26.76], [57.57, -51.87], 484.0, 492.75, ROWS], ['north, west part', [43.5, -26.84], [57.32, -26.76], 484.3, 492.75, ROWS],
  ['low, south', [66.58, -51.93], [57.57, -51.87], 477.3, 483.88, ROWS], ['low, west', [66.25, -26.73], [66.58, -51.93], 481.4, 483.88, ROWS],
  ['tower, south', [33.17, -48.01], [7.64, -48.27], 492.9, 506.48, TOWER], ['tower, west', [33.01, -33.28], [33.17, -48.01], 492.9, 506.48, TOWER], ['tower, east', [7.64, -48.27], [7.37, -33.64], 496.6, 506.48, TOWER], ['tower, north', [7.37, -33.64], [33.01, -33.28], 501.5, 506.48, TOWER],
];
const along = ([, a, b]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { L, t, n: [-t[1], t[0]], at: (s, y, out) => [a[0] + t[0] * s - t[1] * out, y, a[1] + t[1] * s + t[0] * out] }; };

for (const [lod, B] of [['near', near], ['far', far]]) test(`opera, ${lod}: a skin of steel all round, on the measured planes and up to the measured edges`, () => {
  const T = list(B), bad = []; let n = 0, other = 0;
  for (const S of SIDES) {
    const { L, n: N, at } = along(S), y0 = S[3], y1 = S[4];
    for (let s = 0.4; s < L; s += L / 23) for (const y of [y0 + 0.1, y0 + 0.37 * (y1 - y0), y0 + 0.71 * (y1 - y0), y1 - 0.12]) {
      const q = look(T, at(s, y, 1.5), [-N[0], 0, -N[1]], 3); n++;
      if (!q) { bad.push(`${S[0]} ${s.toFixed(1)} m, ${y.toFixed(1)}: nothing`); continue; }
      if (q.m !== 'stone' || q.pat !== 21) { other++; continue; }        // (gate, doors, handles)
      if (Math.abs(q.t - 1.5) > 0.12) bad.push(`${S[0]} ${s.toFixed(1)} m, ${y.toFixed(1)}: ${(1.5 - q.t).toFixed(2)} m before its plane`);
    }
    const over = look(T, at(L / 2, y1 + 0.15, 1.5), [-N[0], 0, -N[1]], 1.8); if (over) bad.push(`${S[0]}: goes on over ${y1}`);
  }
  assert.deepEqual(bad, []); assert.ok(other < 0.12 * n, `${other} of ${n} looks met something else`);
});

test('opera: panels of one metre in seven rows on the block, strips a third as wide on the tower', () => {
  const T = list(near).filter((q) => q.pat === 21 && q.m === 'stone'), bad = [];
  for (const S of SIDES) {
    const { L, n: N, at } = along(S), y = (S[3] + S[4]) / 2, a = look(T, at(0.6, y, 1), [-N[0], 0, -N[1]]), b = look(T, at(L - 0.6, y, 1), [-N[0], 0, -N[1]]), wide = (L - 1.2) / Math.abs(b.at[0] - a.at[0]), want = S[5] === ROWS ? 1 : 0.319;
    if (Math.abs(wide - want) > 0.05 * want) bad.push(`${S[0]}: panels ${wide.toFixed(3)} m wide`);
    for (let k = 0; k < 6; k++) if (S[5][k] > S[3] + 0.2 && S[5][k] < S[4] - 0.2) { // a new row begins where one ends
      const [lo, hi] = [-0.05, 0.05].map((e) => look(T, at(1.3, S[5][k] + e, 1), [-N[0], 0, -N[1]])); if (Math.floor(hi.at[1]) === Math.floor(lo.at[1])) bad.push(`${S[0]}: no joint at ${S[5][k]}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('opera: the red gate for the sets, 8 m wide and 10 m high, 35 m from the corner of the Rue Charles-Monnard, and no gate where the surveyed house had its niche', () => {
  const { L, n: N, at } = along(SIDES[0]), from = (i) => L - i, red = (q) => q && q.m === 'paint' && q.col[0] > 0.35 && q.col[1] < 0.05 && q.col[2] < 0.06;
  for (const B of [near, far]) {
    const T = list(B), q = (i, y) => look(T, at(from(i), y, 1.5), [-N[0], 0, -N[1]], 2.2);
    for (const i of [35.3, 39, 42.7]) for (const y of [477.8, 480.4, 483, 487]) assert.ok(red(q(i, y)), `no red at ${i} m, ${y}`);
    for (const [i, y] of [[34.6, 480], [43.4, 480], [39, 487.6], [28, 479], [31, 482]]) { const p = q(i, y); assert.ok(p && !red(p) && Math.abs(p.t - 1.5) < 0.2, `${i} m, ${y}`); }
  }
});

test('opera: nothing is left of the stone house with its windows', async () => {
  const T = (await drawnTriangles(1234)).map((t) => [0, 3, 6].map((k) => F.inv(t.slice(k, k + 3)))); let m2 = 0; const at = [];
  for (const [a, b, c] of T) {
    const e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], A = Math.hypot(...n) / 2, m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
    if (Math.abs(n[1]) > A || Math.max(a[1], b[1], c[1]) < 478) continue;
    if (m[2] < -26 || (m[0] < 8.5 && m[2] < -16.5)) { m2 += A; at.push(m.map((v) => v.toFixed(1)).join(' ')); }
  }
  assert.ok(m2 < 3, `${m2.toFixed(1)} m² of old walls: ${at.slice(0, 5).join(' | ')}`);
});

test('opera: the old stage house and the wall of the yard are white and plain, the units stand in the yard', () => {
  for (const B of [near, far]) {
    const T = list(B), white = (q) => q && q.m === 'stone' && q.pat <= 0 && Math.min(...q.col) > 0.45 && Math.max(...q.col) / Math.min(...q.col) < 1.15;
    for (const [c, y, x] of [[-31, 481.5, 0.3], [-27, 484.8, 0.28], [-21, 483, 0.22], [-31, 489, 6.95], [-29, 494, 6.95], [-22, 490, 7.8], [-19, 495, 7.8]]) { const q = look(T, [x - 1.5, y, c], [1, 0, 0], 3); assert.ok(white(q), `${c}, ${y}: ${q ? `${q.m} ${q.pat} ${q.col.map((v) => v.toFixed(2))}` : 'nothing'}`); assert.ok(Math.abs(q.t - 1.5) < 0.2, `${c}, ${y}: ${q.t.toFixed(2)}`); }
    assert.ok(!look(T, [-1.3, 485.7, -26], [1, 0, 0], 4), 'the wall of the yard ends at 485.4 m');
  }
  const y = Math.max(...list(near).filter((q) => q.v.every((p) => p[0] > 0.8 && p[0] < 5.2 && p[2] < -20 && p[2] > -31)).flatMap((q) => q.v.map((p) => p[1]))); assert.ok(Math.abs(y - 485) < 0.2, `units up to ${y.toFixed(2)}`);
});

// (laser of 2025: the old stage house goes on 3 m along the tower, on the roof of the block; the stair head beside it has an eave)
const LIDS = [[7.2, -28, 496.4], [7.2, -30, 496.4], [7.4, -32, 496.4], [7.2, -35, 496.4], [7.0, -36.4, 496.4], [35, -26.7, 496.4], [33.4, -26.9, 496.4], [36.7, -26.9, 496.4], [34, -30, 496.4], [15, -40, 506.2], [25, -40, 506.2], [20, -50, 492.5], [50, -40, 492.5], [62, -40, 483.9]];
test('opera: no slit in its roofs', async () => {
  const old = (await drawnTriangles(1234)).map((t) => [0, 3, 6].map((k) => F.inv(t.slice(k, k + 3))));
  for (const [lod, B] of [['near', near], ['far', far]]) for (const [u, c, y] of LIDS) {
    const top = [...list(B).map((t) => t.v), ...old].reduce((m, [p, q, r]) => {
      const x1 = p[0] - u, z1 = p[2] - c, x2 = q[0] - u, z2 = q[2] - c, x3 = r[0] - u, z3 = r[2] - c, k = [x2 * z3 - x3 * z2, x3 * z1 - x1 * z3, x1 * z2 - x2 * z1], s = k[0] + k[1] + k[2];
      return Math.abs(s) < 1e-9 || !(k.every((v) => v >= 0) || k.every((v) => v <= 0)) ? m : Math.max(m, (k[0] * p[1] + k[1] * q[1] + k[2] * r[1]) / s);
    }, -Infinity);
    assert.ok(Math.abs(top - y) < 0.35, `${lod}: roof at ${u}, ${c}: ${top.toFixed(2)}, in the laser ${y}`);
  }
});

test('opera: a rider meets the skin where it is drawn, and no niche or gap in it', () => {
  const bad = [];
  for (const S of SIDES.filter((s) => ['south', 'east', 'low, south', 'low, west'].includes(s[0]))) {
    const { L, at } = along(S);
    for (let s = 0.5; s < L - 0.4; s += 0.5) {
      const hit = (out) => { const p = at(s, 0, out), [x, , z] = F(...p), y = Math.max(hf.getHeight(x, z), 476); return world.collide(x, z, 0.3, y).hit; };
      if (!hit(0.18)) bad.push(`${S[0]} ${s.toFixed(1)}: one rides into it`); if (S[0] !== 'low, west' && hit(0.75)) bad.push(`${S[0]} ${s.toFixed(1)}: stopped before it`);
    }
  }
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} places`);
});

test('opera: the shader has the pattern of the skin; the back costs less than the old tower did', () => {
  assert.match(FACADE_PARS, /pat > 20\.5/); assert.ok(near.triangles < 9000 && far.triangles < 1500, `${near.triangles} ${far.triangles}`);
});
