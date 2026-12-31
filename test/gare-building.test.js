// The passenger building of the Gare de Lausanne (w29): roofs and walls where the laser survey of 2025 has them, windows, clock, bays and glass roof where the street photos of
// February 2020 show them (their cameras are solved on the walls and roofs of the survey). Station axes: u along the front to the east, v to the south, heights in m above sea level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-gare/geom.js';
import { stationTasks } from '../src/world/hero-gare/station.js';
import { makeFrame, platformAt } from '../src/world/hero-gare/layout.js';
import { WALLS } from '../src/world/hero-gare/station-plan.js';
import { CollisionWorld } from '../src/physics/collision.js';

const D = JSON.parse(fs.readFileSync(new URL('../public/data/hero-gare/gare.json', import.meta.url))), p1 = platformAt(D, '1'), G = 447.4;
const env = { ground: () => G, south: (u) => { const p = p1(u); return p ? p[2] : G; } };
const model = (lod) => { const B = new Builder(), out = {}; for (const t of stationTasks(B, D, env, lod, out)) t(); return { B, out }; };
const M = { near: model('near'), far: model('far') };

/** Every triangle: [material, a, b, c]. */
const tris = ({ B }) => Object.entries(B.parts).flatMap(([m, p]) => Array.from({ length: p.ni / 3 }, (_, i) => [m, ...[0, 1, 2].map((k) => { const j = 3 * p.idx[3 * i + k]; return [p.pos[j], p.pos[j + 1], p.pos[j + 2]]; })]));
const T = { near: tris(M.near), far: tris(M.far) };
/** What a straight line meets: axis 1 from above at (u, v), axis 2 from the north at (u, y), axis 0 at (y, v) from the side `dir`. → { at, mat } of the first one. */
function meet(L, axis, p, q, { from = -Infinity, dir = 1, skip = [] } = {}) {
  const [i, j] = axis === 1 ? [0, 2] : axis === 2 ? [0, 1] : [1, 2]; let best = null;
  for (const [m, a, b, c] of L) {
    if (skip.includes(m) || Math.min(a[i], b[i], c[i]) > p || Math.max(a[i], b[i], c[i]) < p || Math.min(a[j], b[j], c[j]) > q || Math.max(a[j], b[j], c[j]) < q) continue;
    const d = (b[i] - a[i]) * (c[j] - a[j]) - (c[i] - a[i]) * (b[j] - a[j]); if (Math.abs(d) < 1e-9) continue;
    const s = ((p - a[i]) * (c[j] - a[j]) - (c[i] - a[i]) * (q - a[j])) / d, t = ((b[i] - a[i]) * (q - a[j]) - (p - a[i]) * (b[j] - a[j])) / d; if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
    const at = a[axis] + s * (b[axis] - a[axis]) + t * (c[axis] - a[axis]); if (dir * at < from) continue;
    if (!best || dir * at < dir * best.at) best = { at, mat: m };
  }
  return best;
}
const roof = (L, u, v) => meet(L, 1, u, v, { dir: -1 }), front = (L, u, y, o) => meet(L, 2, u, y, o);

/** Laser of 2025: places where the roof is one plane within 4 cm over half a metre, spread over every part of it: [u, v, height]. */
const LASER = {
  'west end': [[1.5, 1.25, 461.89], [1.5, 7.25, 462.83], [1.5, 18.5, 462.45], [2.5, 4.25, 463.25], [2.5, 11, 463.2], [2.5, 14.75, 463.19], [3.5, 7.25, 464.01], [3.5, 20.75, 462.18], [5.5, 5.75, 464.62], [5.5, 9.5, 464.85], [5.5, 15.5, 464.83], [5.5, 18.5, 463.81]],
  'A': [[5.5, 13.25, 464.85], [5.5, 17, 464.52], [5.5, 19.25, 463.28], [6.5, 4.25, 464.52], [6.5, 6.5, 464.83], [8.5, 18.5, 466.08], [9.5, 1.25, 464.61], [9.5, 19.25, 466.1], [10.5, 6.5, 467.65], [11.5, 11, 468.45], [12.5, 4.25, 466.91], [12.5, 11, 468.36], [12.5, 15.5, 468.36], [13.5, 20.75, 464.91], [15.5, 3.5, 465.97], [16.5, 8.75, 465.33], [16.5, 14, 465.31], [16.5, 18.5, 465.2]],
  'between': [[19.5, 1.25, 461.87], [19.5, 8.75, 465.91], [19.5, 20.75, 462.2], [20.5, 14.75, 465.6], [22.5, 3.5, 463.54], [22.5, 5, 464.38], [23.5, 11, 466.49], [24.5, 14.75, 465.59], [27.5, 3.5, 463.48], [27.5, 8, 465.68], [27.5, 11.75, 466.38], [27.5, 18.5, 463.78]],
  'B': [[28.5, 3.5, 463.53], [28.5, 8, 465.68], [28.5, 11.75, 466.36], [28.5, 20.75, 462.49], [30.5, 15.5, 465.24], [31.5, 4.25, 466.1], [32.5, 18.5, 466.61], [34.5, 5.75, 468.08], [34.5, 11, 468.43], [35.5, 10.25, 468.31], [38.5, 14.75, 465.94], [39.5, 1.25, 464.62], [39.5, 2.75, 465.19], [39.5, 20, 465.21], [39.5, 20.75, 464.9], [40.5, 6.5, 464.78], [41.5, 11.75, 465.83], [41.5, 17, 464.48]],
  'west wing': [[42.5, 11.75, 465.81], [42.5, 20.75, 462.17], [44.5, 1.25, 461.86], [45.5, 7.25, 464.94], [49.5, 18.5, 463.76], [50.5, 4.25, 464.08], [50.5, 11, 466.86], [55.5, 7.25, 464.93], [56.5, 20.75, 462.14], [57.5, 1.25, 461.9], [58.5, 12.5, 465.58], [61.5, 5.75, 464.56], [63.5, 19.25, 463.23], [65.5, 2, 462.45], [65.5, 11, 466.9], [67.5, 5.75, 464.56], [70.5, 20.75, 462.11], [71.5, 13.25, 465.4], [72.5, 8, 465.12], [73.5, 2, 462.45], [75.5, 17, 464.45], [78.5, 11.75, 466.79], [79.5, 5, 464.4], [79.5, 20, 462.6], [84.5, 1.25, 461.93], [84.5, 15.5, 464.83], [87.5, 10.25, 465.73], [87.5, 20.75, 462.09]],
  'hall': [[88.5, 18.5, 463.72], [91.5, 5, 473.6], [92.5, -2.5, 474.64], [92.5, 19.25, 474.59], [93.5, 14.75, 475.58], [94.5, -3.25, 474.97], [94.5, 10.25, 476.58], [95.5, 2, 477.62], [95.5, 20, 474.86], [96.5, 7.25, 478.41], [96.5, 14, 478.42], [98.5, 2.75, 478.98], [100.5, 9.5, 479.52], [100.5, 15.5, 478.57], [101.5, -4, 474.25], [102.5, 5, 479.68], [103.5, 0.5, 478.47], [103.5, 19.25, 475.6], [104.5, 9.5, 480.25], [106.5, 8, 480.52], [107.5, -2.5, 475.72], [107.5, 14, 479.01], [109.5, 19.25, 475.57], [110.5, 1.25, 478.68], [111.5, 5.75, 479.89], [112.5, 10.25, 479.77], [113.5, -4, 474.26], [115.5, 15.5, 478.59], [116.5, 0.5, 478.47], [117.5, -1, 477.24], [117.5, 5.75, 478.36], [117.5, 11, 478.39], [117.5, 20, 474.8], [118.5, 14.75, 477.54], [119.5, 10.25, 476.5], [120.5, -4, 474.3], [120.5, -1.75, 475.51], [122.5, 17, 473.57], [125.5, -2.5, 457.94], [125.5, 14, 465.19]],
  'east wing': [[127.5, 1.25, 461.89], [127.5, 10.25, 466.59], [127.5, 16.25, 464.57], [132.5, 20, 462.45], [133.5, 12.5, 465.58], [135.5, 2, 462.45], [137.5, 9.5, 465.6], [138.5, 16.25, 464.58], [141.5, 7.25, 465.47], [143.5, 1.25, 461.94], [143.5, 11.75, 466.62], [144.5, 18.5, 463.52], [145.5, 6.5, 464.8], [150.5, 10.25, 465.81], [150.5, 17, 464.39], [151.5, 1.25, 461.96], [154.5, 10.25, 466.75], [156.5, 6.5, 464.8], [156.5, 13.25, 466.31], [156.5, 20, 462.4], [160.5, 2, 462.49], [162.5, 18.5, 463.54], [163.5, 11.75, 465.77], [167.5, 5, 464.43], [168.5, 15.5, 464.77], [169.5, 20.75, 461.81], [174.5, 1.25, 461.97], [174.5, 11.75, 465.76]],
  'C': [[175.5, 8.75, 465.4], [175.5, 15.5, 464.77], [177.5, -0.25, 465.99], [177.5, 13.25, 465.9], [177.5, 19.25, 465.94], [178.5, -1.75, 465.99], [178.5, 8, 466.88], [180.5, 21.5, 465.1], [181.5, 3.5, 469.23], [181.5, 9.5, 469.22], [182.5, 14.75, 469.45], [183.5, 0.5, 468.19], [184.5, 19.25, 466.81], [185.5, 8, 470.29], [186.5, 9.5, 470.12], [189.5, 2, 469.18], [189.5, 21.5, 465.11], [190.5, 15.5, 469.16], [190.5, 19.25, 466.79], [191.5, -1, 466.71], [191.5, 2, 468.68], [193.5, 11, 466.65], [195.5, 11.75, 465.75], [196.5, 2, 462.53], [196.5, 7.25, 465.03], [196.5, 20, 462.38]],
  'east end': [[197.5, 1.25, 462.02], [197.5, 11.75, 465.76], [197.5, 20.75, 461.84], [198.5, 6.5, 464.82], [201.5, 10.25, 466.77], [201.5, 16.25, 464.54], [204.5, 4.25, 464.25], [205.5, 20, 462.3], [206.5, 11, 465.34], [209.5, 16.25, 464.53], [211.5, 1.25, 462.06], [212.5, 3.5, 462.8], [213.5, 14.75, 462.08], [213.5, 20.75, 461.77]],
};

test('the roofs lie on the laser survey, near and far', () => {
  for (const lod of ['near', 'far']) {
    const d = Object.entries(LASER).flatMap(([part, P]) => P.map(([u, v, y]) => [Math.abs((roof(T[lod], u, v)?.at ?? 0) - y), part, u, v, y, roof(T[lod], u, v)?.at])).sort((a, b) => b[0] - a[0]);
    assert.ok(d[Math.floor(d.length / 2)][0] < 0.12, `${lod}: median ${d[Math.floor(d.length / 2)][0].toFixed(2)} m`);
    assert.deepEqual(d.filter((x) => x[0] > 0.55).map(([, ...x]) => x.map((q) => (typeof q === 'number' ? +q.toFixed(2) : q)).join(' ')), [], `${lod}: over 55 cm off`);
  }
});

test('two pavilions stand side by side in the west, each with its own ridge across the wing', () => {
  for (const lod of ['near', 'far']) for (const c of [11.95, 34.95]) {
    for (const v of [7, 11, 15.5]) assert.ok(Math.abs(roof(T[lod], c, v).at - 468.65) < 0.25, `${lod} ridge at ${c}, ${v}: ${roof(T[lod], c, v).at.toFixed(2)}`);
    for (const v of [-0.6, 22.5]) assert.ok(Math.abs(roof(T[lod], c, v).at - 462.07) < 0.2, `${lod} gutter at ${c}, ${v}: ${roof(T[lod], c, v).at.toFixed(2)}`);
  }
  assert.ok(roof(T.near, 23.4, 11).at < 466.8, 'lower between them');
});

test('the gutters: 459.1 along the wings, 462.05 round the pavilions, 470.15 round the hall, and nothing hangs out further', () => {
  for (const lod of ['near', 'far']) {
    for (const [u, v, y] of [[60, -0.75, 459.1], [150, -0.75, 459.1], [60, 22.8, 459.1], [205, -0.75, 459.1], [185.8, -4.45, 462.05], [175.2, 0, 462.05], [107, -7.3, 470.15], [88.9, 10, 470.15], [125.2, 10, 470.15], [107, 23.3, 470.15]])
      assert.ok(Math.abs(roof(T[lod], u, v).at - y) < 0.2, `${lod} at ${u}, ${v}: ${roof(T[lod], u, v).at.toFixed(2)}, surveyed ${y}`);
    for (const [u, v] of [[60, -1.3], [150, -1.3], [185.8, -5.1], [107, -7.9], [88.2, -4.8], [125.9, -4.8]]) assert.ok((roof(T[lod], u, v)?.at ?? 0) < 458.2, `${lod} at ${u}, ${v}: ${roof(T[lod], u, v)?.at.toFixed(2)}`);
  }
});

test('the walls: the hall 5.2 m before the wings, the eastern pavilion 3.2 m; round bays fill the corners', () => {
  for (const lod of ['near', 'far']) {
    const L = T[lod], at = (u, y, want, tol = 0.2) => { const f = front(L, u, y); assert.ok(f && Math.abs(f.at - want) < tol, `${lod} front at ${u}, ${y}: ${f?.at.toFixed(2)}, surveyed ${want}`); };
    at(122.4, 463, -5.15); at(91.7, 463, -5.15); at(195.0, 459, -3.1, 0.25); at(176.7, 459, -3.1, 0.25); at(40.6, 458.5, 0); at(29.3, 458.5, 0); at(16.9, 459.5, 0); at(6.8, 459.5, 0); at(105.1, 456.4, -5.25); at(119.3, 456.4, -5.25);
    at(136.1, 455.5, 0.09); at(68.0, 455.5, 0.09);
    // the bays: a quarter of a round tower of 4.2 m at the hall, of 2.3 m at the pavilion
    for (const [cu, r, s] of [[91.0, 4.3, -1], [123.0, 4.2, 1], [176.35, 2.3, -1], [195.15, 2.3, 1]]) at(cu + s * r * Math.sin(Math.PI / 4), 455.3, -1 - r * Math.cos(Math.PI / 4), 0.2);
    for (const [u, v] of [[88.1, -3.2], [125.9, -3.0], [174.5, -1.5], [197.0, -1.4]]) assert.ok(Math.abs(roof(L, u, v).at - 458.0) < 0.35, `${lod} roof of the bay at ${u}, ${v}: ${roof(L, u, v).at.toFixed(2)}`);
  }
});

test('ten tall windows over the arches of the hall, eight pairs of small ones and the clock above them (photos)', () => {
  const L = T.near, mid = 107.0;
  for (const d of [0.98, 2.95, 4.8, 6.85, 8.68]) for (const s of [-1, 1]) {
    const f = front(L, mid + s * d, 462); assert.ok(f.mat === 'glass' && Math.abs(f.at + 4.4) < 0.25, `tall window at ${mid + s * d}: ${f.mat} at ${f.at.toFixed(2)}`);
    if (d > 2) for (const o of [-0.35, 0.35]) assert.equal(front(L, mid + s * d + o, 467).mat, 'glass', `upper window at ${mid + s * d + o}`);
  }
  for (const d of [0, 1.95, 3.88, 5.85, 7.77, 9.8]) for (const s of [-1, 1]) { const f = front(L, mid + s * d, 462); assert.ok(f.mat === 'stone' && f.at < -4.6, `pier at ${mid + s * d}: ${f.mat} at ${f.at.toFixed(2)}`); }
  const { hallSigns: S } = M.near.out; assert.ok(Math.abs(S.uc - mid) < 0.05 && Math.abs(S.clockY - 467.2) < 0.05);
});

test('the wings have pairs of windows every 4.51 m, the pavilion six tall ones over its arch, the western ones five each', () => {
  const L = T.near, glass = (u, y) => front(L, u, y)?.mat === 'glass';
  const pairs = (u0) => Array.from({ length: 10 }, (_, k) => u0 + 4.51 * k + 1.5);
  for (const c of [...pairs(42.87), ...pairs(129.32)]) { for (const s of [-1, 1]) assert.ok(glass(c + s * 0.78, 457.4), `window at ${(c + s * 0.78).toFixed(1)}`); assert.ok(!glass(c, 457.4) && !glass(c + 2.25, 457.4), `wall between the windows at ${c.toFixed(1)}`); }
  for (const k of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) { assert.ok(glass(185.85 + k * 1.655, 457.2), `tall window ${k}`); assert.ok(glass(185.85 + k * 1.655, 459.6), `upper window ${k}`); }
  for (const c of [11.8, 34.95]) for (const k of [-2, -1, 0, 1, 2]) assert.ok(glass(c + k * 1.55, 458.5), `window ${k} of the pavilion at ${c}`);
});

test('glass roofs over the wings stand out of the sheet, nine of them with the one between the pavilions', () => {
  for (const [u0, u1] of [[17.6, 29.2], [46.5, 54.4], [59.3, 69.2], [72.7, 82.7], [126.4, 132.8], [139.1, 147.4], [153.0, 161.1], [166.5, 173.8], [198.6, 204.2]]) for (const lod of ['near', 'far'])
    for (const f of [0.15, 0.5, 0.85]) { const r = roof(T[lod], u0 + f * (u1 - u0), 9.5); assert.ok(r.mat === 'glazing' && r.at > 465.9, `${lod}: ${r.mat} at ${(u0 + f * (u1 - u0)).toFixed(1)}: ${r.at.toFixed(2)}`); }
});

test('the glass roofs before the building keep to the survey: 452.2 at the wings, arches before the pavilions, 454.9 with three domes before the hall', () => {
  for (const lod of ['near', 'far']) {
    const L = T[lod], at = (u, v, y, tol = 0.2) => { const r = roof(L, u, v); assert.ok(r && Math.abs(r.at - y) < tol, `${lod} at ${u}, ${v}: ${r?.at.toFixed(2)}, surveyed ${y}`); };
    for (const u of [3, 21, 60, 80, 140, 160, 208]) { at(u, -1.6, 451.9); at(u, -4.6, 452.15); }
    for (const c of [11.95, 34.95]) { at(c, -3.4, 453.43); at(c + 3, -3.4, 452.75, 0.25); }
    for (const [u, y] of [[185.9, 453.82], [182.8, 453.38], [189, 453.4], [177, 452.28], [195, 452.24]]) at(u, -6.6, y);
    for (const [u, y] of [[107, 456.17], [99.9, 456.12], [114.05, 456.16], [103.4, 454.9], [95, 454.88], [119.4, 454.92]]) at(u, -8.5, y, 0.25);
    assert.ok((roof(L, 103.5, -11.1)?.at ?? 0) < 450 && roof(L, 107, -11.1).at > 454, 'its edge bulges out under the domes only');
  }
});

test('the domes of the hall and the glass roof before pavilion c: low domes with an iron ring, a level vault whose edge hangs before it (laser 2025, two photos of 2020)', () => {
  for (const lod of ['near', 'far']) {
    const L = T[lod]; for (const c of [99.95, 107, 114.08]) for (const [r, y] of [[2.3, 455.12], [1.5, 455.65], [1.0, 455.96], [0.3, 456.2]]) { const h = roof(L, c, -8.4 - r)?.at; assert.ok(Math.abs(h - y) < 0.12, `${lod}: dome at ${c}, ${r} m from its middle: ${h?.toFixed(2)}, surveyed ${y}`); }
    for (const v of [-8.6, -7.2, -5.7]) assert.ok(Math.abs(roof(L, 186, v).at - 453.84) < 0.1, `${lod}: the vault is level (${v})`);
    for (const [u, y] of [[186, 453.97], [177, 452.6], [195, 452.6]]) assert.ok(Math.abs(front(L, u, y).at + 9.67) < 0.15, `${lod}: edge at ${u}, ${y}: ${front(L, u, y).at.toFixed(2)}`);
    assert.ok(front(L, 186, 452.9).at > -8, 'and nothing under the arch'); assert.ok(front(L, 173.3, 452.6).at > -6.4 && front(L, 198.5, 452.6).at > -6.4, 'it ends at 174 and 197.8');
  }
});

test('the round towers end in a drum four courses high and a flat cap of lead (three photos)', () => {
  for (const lod of ['near', 'far']) for (const [u, r] of [[91, 4.3], [123, 4.2], [176.35, 2.3], [195.15, 2.3]]) {
    const L = T[lod], s = u === 91 || u === 176.35 ? -1 : 1, x = u + s * r * 0.45, v = -1 - Math.sqrt(r * r * (1 - 0.45 ** 2));
    for (const y of [456.8, 457.4]) { const f = front(L, x, y); assert.ok(f.mat === 'stone' && Math.abs(f.at - v) < 0.25, `${lod}: drum of the tower at ${u}, ${y}: ${f.at.toFixed(2)}, ${v.toFixed(2)} expected`); }
    assert.ok(front(L, x, 457.8).mat === 'metal', 'lead over it'); const top = meet(L, 1, u + s * r * 0.4, -1 - r * 0.4, { dir: -1, from: -460 }).at; assert.ok(Math.abs(top - 458.05) < 0.12, `${lod}: flat top of ${u}: ${top.toFixed(2)}`);
  }
});

test('the entrance halls: signs, notice boards, two ticket machines before a lift; one rides past them, not through them', () => {
  const L = T.near, at = (u, y, v, what) => { const f = front(L, u, y); assert.ok(f && Math.abs(f.at - v) < 0.12, `${what} at ${u}, ${y}: ${f?.at.toFixed(2)} (${f?.mat}), ${v} expected`); };
  at(189, 451.02, -2.62, 'sign to the platforms'); at(182.8, 451, -2.62, 'sign to the services'); at(186.05, 451.3, -1.52, 'clock'); at(186.5, 449.1, -2, 'ticket machine'); at(185.5, 449.1, -2, 'second ticket machine'); at(186.6, 450.3, -1.25, 'lift');
  for (const u of [177.1, 178.2, 179.3]) at(u, 449.5, -3.68, 'notice board');
  assert.ok(tris(M.near).filter(([m]) => m === 'sign').length >= 30, 'pictures on the boards');
  const W = new CollisionWorld(), fr = makeFrame(D.frame); for (const [a, b, c, d, lo, hi] of D.colliders.walls) W.addWall(a, b, c, d, { yMin: lo, yMax: hi, kind: 'building', id: 's' });
  const hit = (u, v, r = 0.35) => { const [x, z] = fr.toWorld(u, v); return !!W.collide(x, z, r, G + 0.05, {}).hit; };
  for (const [u, v0, v1] of [[99.5, -8, -1.6], [107.6, -8, 1], [114.5, -8, -1.6], [184.2, -8, 3.4], [188.9, -8, 1.6]]) for (let v = v0; v <= v1; v += 0.1) assert.ok(!hit(u, v), `free at ${u}, ${v.toFixed(1)}`);
  for (const [u, v] of [[99.5, -1], [114.5, -1], [104.9, -0.6], [186.6, -1.9], [185.2, -1], [178.2, -3.65], [192.5, -3.1]]) assert.ok(hit(u, v), `solid at ${u}, ${v}`);
});

test('from the platform: a white corner of the hall, windows in pairs between white panels, the tall window of pavilion c; the data keep to the plan', () => {
  const L = T.near, south = (u, y, o) => meet(L, 2, u, y, { dir: -1, ...o });
  assert.ok(Math.abs(south(93, 460).at - 21.72) < 0.1);
  for (const c of [62.95, 68.25, 135.9, 149]) for (const k of [-0.75, 0.75]) { const f = south(c + k, 457.2); assert.ok(f.mat === 'glass' && f.at < 21.8, `window at ${(c + k).toFixed(2)}: ${f.mat} at ${f.at.toFixed(2)}`); }
  assert.equal(south(64.5, 457.2).mat, 'stone'); assert.ok(south(186, 458).at < 21.75 && ['glass', 'metal', 'dark'].includes(south(186, 458).mat));
  for (const [k, w] of [['wing', 'wing'], ['hall', 'hall'], ['eastPav', 'c'], ['westPav', 'b'], ['endPav', 'a']]) assert.deepEqual([D.station[k].u0, D.station[k].u1, D.station[k].vN, D.station[k].vS], [WALLS[w].w, WALLS[w].e, WALLS[w].n, WALLS[w].s ?? WALLS.wing.s], k);
});

test('the hall towards the tracks: its wall steps back over a slanting course, ten windows lie deep between stone piers, small ones in pairs over them (laser 2025, photo of 2006)', () => {
  const m = WALLS.hall.mid; for (const lod of ['near', 'far']) {
    const L = T[lod], south = (s, y) => meet(L, 2, m + s, y, { dir: -1, skip: ['metal'] }), near = lod === 'near', at = (s, y, v, tol, mat, name) => { const f = south(s, y); assert.ok(f.mat === mat && Math.abs(f.at - v) < tol, `${lod}, ${name}: ${f.mat} at ${f.at.toFixed(2)}, not ${v}`); };
    for (const s of [-9.8, -5.8, 0, 3.87, 9.75]) at(s, 455, 21.72, 0.05, 'stone', 'wall under the windows');
    for (const s of [-5.8, 0.97, 8.7]) at(s, 457.95, 21.3, 0.06, 'stone', 'upright face over the course');
    for (const [a, b] of [[-9.29, -8.07], [-3.59, -2.31], [0.35, 1.6], [6.22, 7.47]]) { const c = (a + b) / 2; for (const y of [459.6, 462, 464.8]) at(c, y, near ? 20.5 : 20.85, 0.06, 'glass', 'tall window'); if (Math.abs(c) > 2) for (const k of [-0.3, 0.3]) at(c + k, 467, near ? 20.5 : 20.85, 0.06, 'glass', 'one of the small windows in pairs'); at(c, 465.45, 20.85, 0.09, 'stone', 'course between them'); at(c, 468.8, 21.33, 0.06, 'stone', 'wall over the windows'); }
    for (const s of [-7.77, -3.88, 0, 1.955, 5.825]) for (const y of [459.5, 463, 467.5]) at(s, y, 21.37, 0.06, 'stone', 'pier');
    if (near) { const f = south(0.97, 458.75); assert.ok(f.at > 20.8 && f.at < 21.1, `the sill slants: ${f.at.toFixed(2)}`); }
  }
  // the bright panes of the hall inside lie behind them, not before them
  const inner = meet(T.near, 2, m + 0.97, 462, { from: 19, skip: ['metal', 'stone', 'glazing'] }); assert.ok(inner.mat === 'lit' && inner.at < 20.48, `${inner.mat} at ${inner.at.toFixed(2)}`);
});
