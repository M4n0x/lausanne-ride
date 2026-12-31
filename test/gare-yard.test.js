// The roofs over the platforms of the station (w30): where they lie (laser of April 2025), what carries them, what one sees from below, and that one rides past their real posts.
// Everything in the frame of the station: u along the building to the east, v across to the south, heights above sea level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-gare/geom.js';
import { buildCanopies, CC } from '../src/world/hero-gare/canopy.js';
import { canopyColumns, makeFrame, platformAt } from '../src/world/hero-gare/layout.js';
import { leanAt } from '../src/world/hero-gare/yard-plan.js';
import { loadWorld } from '../src/robot/load-world.js';

const D = JSON.parse(fs.readFileSync(new URL('../public/data/hero-gare/gare.json', import.meta.url))), fr = makeFrame(D.frame);
const between = (rows, u, k) => { let i = 0; while (i + 2 < rows.length && rows[i + 1][0] < u) i++; const [a, b] = [rows[i], rows[i + 1]], t = (u - a[0]) / (b[0] - a[0]); return a[k] + (b[k] - a[k]) * t; };
const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** The model as one looks at it from above and from below: what lies highest at a place, what one meets first on the way up from a height. */
function build(lod) {
  const B = new Builder(), C = 2, cells = new Map(); buildCanopies(B, D, lod);
  for (const [mat, p] of Object.entries(B.parts)) for (let q = 0; q < p.ni; q += 3) {
    const I = [0, 1, 2].map((k) => 3 * p.idx[q + k]), T = I.map((i) => [p.pos[i], p.pos[i + 1], p.pos[i + 2]]), box = [0, 2].flatMap((k) => [Math.floor(Math.min(...T.map((P) => P[k])) / C), Math.floor(Math.max(...T.map((P) => P[k])) / C)]), t = { T, mat, col: [p.col[I[0]], p.col[I[0] + 1], p.col[I[0] + 2]] };
    for (let i = box[0]; i <= box[1]; i++) for (let j = box[2]; j <= box[3]; j++) { const k = `${i},${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  }
  const at = (u, v, better, from, to) => {
    let best = null;
    for (const t of cells.get(`${Math.floor(u / C)},${Math.floor(v / C)}`) ?? []) {
      const [a, b, c] = t.T, x1 = a[0] - u, z1 = a[2] - v, x2 = b[0] - u, z2 = b[2] - v, x3 = c[0] - u, z3 = c[2] - v, e = x2 * z3 - x3 * z2, f = x3 * z1 - x1 * z3, g = x1 * z2 - x2 * z1, s = e + f + g;
      if (Math.abs(s) < 1e-9 || !((e >= 0 && f >= 0 && g >= 0) || (e <= 0 && f <= 0 && g <= 0))) continue;
      const y = (e * a[1] + f * b[1] + g * c[1]) / s; if (y > from && y < to && (!best || better(y, best.y))) best = { y, mat: t.mat, col: t.col };
    }
    return best;
  };
  return { B, top: (u, v, to = 1e9) => at(u, v, (a, b) => a > b, 0, to), low: (u, v, from = 0) => at(u, v, (a, b) => a < b, from, 1e9) };
}
const near = build('near'), far = build('far');

// medians of the laser over 2 m along the roof and 0.4 m across: [u, [v, height] ...]
const LASER = {
  west: [[-58, [15.67, 452.21], [16.98, 451.84], [18.35, 451.53], [19.59, 451.76], [20.77, 452]], [-48, [16.77, 452.22], [18.12, 451.85], [19.53, 451.52], [20.69, 451.78], [21.81, 451.99]], [-38, [17.96, 452.2], [19.29, 451.93], [20.69, 451.6], [21.91, 451.86], [23.07, 452.08]],
    [-28, [19.06, 452.28], [20.39, 451.92], [21.77, 451.54], [23, 451.8], [24.18, 452.03]], [-18, [20.13, 452.31], [21.46, 451.91], [22.86, 451.51], [24.13, 451.8], [25.34, 452.08]], [-8, [21.28, 452.25], [24.03, 451.56], [25.29, 451.86], [26.49, 452.08]]],
  building: [[5, [24.6, 451.91], [26.4, 452.05], [27.9, 452.21]], [14, [24, 451.8], [26.4, 452.04], [28.6, 452.21]], [30, [24, 451.82], [26.8, 452.04], [29.3, 452.21]], [48, [24, 451.82], [27, 452.03], [29.6, 452.22]], [66, [24, 451.85], [27, 452.07], [29.6, 452.27]], [82, [24, 451.82], [27, 452.07], [29.6, 452.27]],
    [95, [26, 451.95], [29.4, 452.19]], [107, [26, 451.98], [29.4, 452.21]], [120, [23.5, 452.01], [24.8, 452.19], [25.8, 451.93], [29.4, 452.2]], [134, [23.5, 452.01], [24.8, 452.2], [25.8, 451.97], [29.4, 452.22]], [146, [26, 451.98], [29.4, 452.24]], [160, [22.8, 451.72], [26, 451.99], [29.3, 452.25]],
    [174, [22.8, 451.75], [26, 451.96], [29.3, 452.19]], [186, [26, 451.95], [29.3, 452.21]], [200, [26, 452], [29.2, 452.24]], [211, [26, 451.98], [29.2, 452.23]]],
  east1: [[218, [21.73, 451.77], [23.43, 451.86], [25.22, 452], [27.07, 451.89], [28.84, 451.81]], [228, [21.68, 451.68], [23.46, 451.79], [25.31, 451.94], [27.15, 451.82], [28.91, 451.72]], [238, [21.87, 451.63], [23.72, 451.74], [25.65, 451.85], [27.49, 451.78], [29.25, 451.7]], [248, [22.37, 451.65], [24.22, 451.78], [26.14, 451.9], [28.06, 451.82], [29.9, 451.73]],
    [258, [23.37, 451.74], [25.23, 451.86], [27.16, 451.98], [29.12, 451.89], [30.99, 451.77]], [268, [24.82, 451.76], [26.77, 451.88], [28.8, 451.98], [30.71, 451.88], [32.53, 451.75]], [278, [26.79, 451.72], [28.65, 451.86], [30.61, 451.96], [32.57, 451.88], [34.43, 451.76]], [288, [29.18, 451.76], [31.06, 451.86], [33.03, 451.96], [34.93, 451.86], [36.74, 451.79]],
    [298, [31.99, 451.71], [33.85, 451.84], [35.81, 451.99], [37.77, 451.86], [39.64, 451.75]], [308, [35.51, 451.73], [37.32, 451.86], [39.22, 451.95], [41.09, 451.86], [42.87, 451.73]], [315, [38.02, 451.75], [39.89, 451.85], [41.84, 451.97], [43.68, 451.88], [45.44, 451.76]]],
  islands: [[200, [40.85, 451.83], [42.68, 451.91], [48.43, 451.84], [56.36, 451.82], [58.19, 451.94], [60.1, 452], [62.01, 451.91], [63.84, 451.81], [71.75, 451.77], [76.16, 451.86], [77.61, 451.74]], [210, [40.9, 451.8], [42.74, 451.9], [44.66, 451.99], [46.6, 451.91], [48.45, 451.78], [56.34, 451.81], [58.18, 451.92], [60.1, 451.99], [62.02, 451.9], [63.85, 451.78], [71.67, 451.77], [73.13, 451.87], [74.65, 451.91], [76.18, 451.87], [77.64, 451.76]],
    [221, [40.91, 451.81], [42.73, 451.9], [44.63, 452], [46.56, 451.91], [48.4, 451.81], [56.38, 451.83], [58.21, 451.92], [60.12, 452], [62.02, 451.9], [63.83, 451.78], [71.62, 451.76], [73.1, 451.86], [74.65, 451.94], [76.16, 451.87], [77.61, 451.77]], [232, [41.3, 451.83], [43.08, 451.92], [44.95, 452.02], [46.83, 451.91], [48.62, 451.82], [56.56, 451.85], [58.34, 451.93], [60.2, 452.01], [62.04, 451.93], [63.8, 451.84], [71.58, 451.74], [73.08, 451.87], [74.65, 451.96], [76.18, 451.87], [77.64, 451.76]],
    [243, [42.22, 451.82], [44.01, 451.93], [45.89, 452], [47.68, 451.93], [49.39, 451.81], [57.16, 451.82], [58.86, 451.93], [60.64, 452], [62.36, 451.92], [64.01, 451.81], [71.63, 451.79], [73.11, 451.88], [74.65, 451.93], [76.17, 451.85], [77.63, 451.75]], [252, [43.21, 451.81], [45.04, 451.9], [46.95, 451.98], [48.71, 451.9], [50.38, 451.76], [58.06, 451.79], [59.62, 451.92], [61.25, 451.96], [62.88, 451.88], [64.44, 451.76], [72.05, 451.75], [73.42, 451.86], [74.85, 451.9], [76.26, 451.87], [77.6, 451.75]],
    [257, [43.97, 451.78], [45.69, 451.9], [47.5, 451.98], [49.29, 451.89], [51, 451.76], [58.84, 451.8], [60.28, 451.9], [61.78, 451.94], [63.31, 451.87], [64.76, 451.77], [72.35, 451.73], [73.67, 451.85], [75.05, 451.94], [76.41, 451.86], [77.71, 451.75]]],
};
// where the laser has the last point of the roofs: [u, north, south] (no north edge where the roof meets a wall)
const EDGES = {
  west: [[-55, null, 21.55], [-40, null, 23.12], [-25, null, 24.82], [-10, null, 26.57]], building: [[4, null, 28.21], [16, null, 29.04], [40, null, 29.84], [80, null, 29.9], [130, null, 29.82], [170, null, 29.6], [200, null, 29.55]],
  east1: [[220, 21.22, 29.3], [240, 21.4, 29.83], [260, 23.03, 31.73], [280, 26.64, 35.38], [300, 32.06, 40.8], [315, 37.5, 45.93]], 3: [[199, 40.33, 48.95], [222, 40.4, 48.9], [240, 41.42, 49.53], [256, 43.3, 51.37]], 5: [[199, 55.85, 64.35], [228, 55.93, 64.3], [256, 58.3, 65.12]], 7: [[204, 71.3, 78.1], [240, 71.12, 78.07], [256, 71.9, 78.04]],
};
const RIDGE = { 1: [[215.1, 25.2], [220, 25.23], [225, 25.26], [230, 25.35], [235, 25.5], [240, 25.75], [245, 25.98], [250, 26.25], [255, 26.73], [260, 27.45], [265, 28.35], [270, 29.1], [275, 29.95], [280, 31.05], [285, 32.33], [290, 33.5], [295, 34.92], [300, 36.4], [305, 38.05], [310, 40], [315, 41.84], [320, 43.7]],
  '3-4': [[190, 44.6], [199, 44.6], [216, 44.7], [222, 44.62], [228, 44.75], [232, 44.95], [236, 45.2], [240, 45.55], [244, 46], [248, 46.4], [252, 46.95], [256, 47.37], [260, 47.9]], '5-6': [[190, 60], [199, 60.1], [216, 60.1], [228, 60.15], [236, 60.25], [244, 60.7], [252, 61.25], [260, 62]], '7-8': [[190, 74.65], [244, 74.65], [252, 74.85], [260, 75.2]] };
// frames of the big hall (photos of 2005, 2015 and 2017): 15.45 m apart, one short bay beside the stairs in the west. Over the two ramps a portal carries the arch, no column
const FRAMES = [0.1, 15.5, 31, 46.4, 56.15, 71.6, 87, 102.4, 117.85, 133.3, 148.6, 164.1, 179.5, 195], RAMP = 71.6, PORTAL = { '3-4': [43.65, 46.65], '7-8': [74.15, 77.15] };
// (photo of 2011) the first post of platform 5-6 would stand in the middle of the stair up from the central passage: two slim ones carry the roof there, one beside each of its walls
const PAIR = [195.5, 58.5, 62.1];
const inPortal = (u, v) => Math.abs(u - RAMP) < 0.3 && Object.values(PORTAL).some(([n, s]) => v > n - 0.3 && v < s + 0.3);

test('platform roofs: they lie on the laser of 2025', () => {
  for (const [name, M, tol] of [['near', near, 0.08], ['far', far, 0.15]]) for (const [part, rows] of Object.entries(LASER)) {
    const off = rows.flatMap(([u, ...row]) => row.map(([v, y]) => [u, v, y, M.top(u, v)?.y]).filter(([, , y, t]) => !(Math.abs(t - y) <= tol)).map(([a, b, y, t]) => `${a}, ${b}: ${t?.toFixed(2)}, laser ${y}`));
    assert.deepEqual(off, [], `${name}, ${part}`);
  }
});
test('platform roofs: they end where the laser has their edges, and at both ends of the platforms', () => {
  for (const [name, M] of [['near', near], ['far', far]]) {
    const off = [], roof = (u, v) => (M.top(u, v, 454)?.y ?? 0) > 451.2;
    for (const rows of Object.values(EDGES)) for (const [u, n, s] of rows) { if (n !== null && (!roof(u, n + 0.15) || roof(u, n - 0.35))) off.push(`${name} ${u}: north edge at ${n}`); if (!roof(u, s - 0.15) || roof(u, s + 0.35)) off.push(`${name} ${u}: south edge at ${s}`); }
    for (const [u, v, yes] of [[-60.9, 18, 1], [-62, 18, 0], [318.4, 43.4, 1], [320.4, 43.4, 0], [259.5, 47.5, 1], [261.2, 47.5, 0], [259.5, 62, 1], [261.2, 62, 0], [259.6, 75.4, 1], [261.2, 75.4, 0], [191, 44.6, 1], [191, 60, 1], [191, 74.6, 1], [189, 60, 0]]) if (roof(u, v) !== !!yes) off.push(`${name} ${u}, ${v}: ${yes ? 'no roof' : 'a roof'}`);
    assert.deepEqual(off, []);
  }
});
/** Platform 1, not on a grid (three photos agree within 0.3 m): posts before the old station (two of 2006 and one of March 2022; the last two in the west are not on them), girders before the building (2006, 2012, November 2015, February 2020, March 2022). */
const POSTS = [-58, -49.6, -40.8, -31.1, -22.9, -16.1, -6.86, 0.54], GIRDERS = [0.88, 5.5, 10.12, 14.74, 19.36, 23.98, 28.6, 33.22, 37.84, 42.46, 47.08, 51.7, 56.32, 60.94, 65.56, 70.18, 74.8, 79.42, 84.04, 88.66, 93, 98, 104, 110.1, 116.3, 122.8, 129.3, 133.7, 138, 141.9, 145.9, 151, 157.9, 164.7, 172.35, 178.95, 183.6, 188.5, 192.95, 198.3, 203.9, 208.45, 212.9];
test('posts: one row under the middle of the roofs, 12 m apart in the east, under the gutter in the west, none before the building', () => {
  const C = canopyColumns(D), row = (r, f = () => true) => C.filter((c) => c.row === r && c.kind !== 'hall' && c.kind !== 'portal' && f(c)).sort((a, b) => a.u - b.u), us = (L) => L.map((c) => +c.u.toFixed(2)), grid = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => 195.5 + 12 * (a + k));
  const west = us(row('1', (c) => c.u < 2)); assert.equal(west.length, POSTS.length); west.forEach((u, k) => assert.ok(Math.abs(u - POSTS[k]) < 0.05, `post at ${u}, in the photos at ${POSTS[k]}`));
  assert.deepEqual(us(row('1', (c) => c.u >= 2)), grid(2, 10)); assert.deepEqual(us(row('5-6')), [PAIR[0], ...grid(0, 5)]); assert.deepEqual(row('5-6').slice(0, 2).map((c) => c.v).sort((a, b) => a - b), PAIR.slice(1));
  for (const r of ['3-4', '7-8']) assert.deepEqual(us(row(r)), grid(1, 5), `${r}: the last column of the hall stands where the first post would`);
  for (const c of C.filter((q) => q.kind !== 'hall' && q.u > 200)) assert.ok(Math.abs(c.v - between(RIDGE[c.row], c.u, 1)) < 0.12, `${c.row}, ${c.u}: v ${c.v}`);
});
test('posts of the gables: steel beams 0.3 m wide either way with the downpipe in their slot, not thicker', () => {
  const T = [], y = 449.2, bad = []; for (const p of Object.values(near.B.parts)) for (let i = 0; i < p.ni; i += 3) { const t = [0, 1, 2].map((k) => { const j = 3 * p.idx[i + k]; return [p.pos[j], p.pos[j + 1], p.pos[j + 2]]; }); if (Math.min(...t.map((q) => q[1])) < y && Math.max(...t.map((q) => q[1])) > y) T.push(t); }
  for (const c of canopyColumns(D).filter((q) => q.roof)) {
    const P = []; for (const t of T) for (let k = 0; k < 3; k++) { const [a, b] = [t[k], t[(k + 1) % 3]]; if (a[1] < y !== b[1] < y) { const f = (y - a[1]) / (b[1] - a[1]), q = [a[0] + (b[0] - a[0]) * f - c.u, a[2] + (b[2] - a[2]) * f - c.v]; if (Math.hypot(...q) < 0.7) P.push(q); } }
    const w = [0, 1].map((k) => Math.max(...P.map((q) => q[k])) - Math.min(...P.map((q) => q[k]))), slim = c.row === '5-6' && c.u < 200; if (w.some((x) => (slim ? !(x > 0.18 && x < 0.23) : !(x > 0.28 && x < 0.33)))) bad.push(`${c.row}, ${c.u}: ${w.map((x) => x.toFixed(2)).join(' x ')}`);
  }
  assert.deepEqual(bad, []);
});
test('one rides along platform 1 before the building without a post in the way, and is stopped by a post in the east', async () => {
  const { world } = await loadWorld(), p1 = platformAt(D, '1'), hits = [], at = (u, v) => { const [x, z] = fr.toWorld(u, v); return world.collide(x, z, 0.35, 447.6, {}); };
  for (let u = 3; u < 213; u += 0.25) for (const d of [1, 2, 2.6]) { const [m, w] = p1(u), v = m + w / 2 - d; if (at(u, v)?.hit) hits.push([u, +v.toFixed(2)]); }       // (so far from the edge at the tracks)
  assert.deepEqual(hits.slice(0, 5), []); const p = canopyColumns(D).find((c) => c.row === '1' && Math.abs(c.u - 267.5) < 0.1); assert.ok(at(p.u - 0.45, p.v)?.hit, 'a post one rides through');
});
test('seen from below: light boards on joists 0.8 m apart, dark beams beside the middle, a row of lamps on either side', () => {
  for (const [r, u0] of [['3-4', 208.3], ['5-6', 220.3], ['7-8', 208.3], ['1', 232.3]]) {
    const y = Array.from({ length: 240 }, (_, k) => { const u = u0 + k * 0.04, v = between(RIDGE[r], u, 1) + 2.75; return near.low(u, v, 450); }), board = Math.max(...y.map((t) => t?.y ?? 0)); let joists = 0;
    for (let k = 1; k < y.length; k++) if (y[k].y < board - 0.08 && y[k - 1].y >= board - 0.08) joists++;
    assert.ok(joists >= 11 && joists <= 13, `${r}: ${joists} joists in 9.6 m`); assert.ok(light(y.find((t) => t.y >= board - 0.08).col) > 0.3, `${r}: the boards are dark`);
    for (const d of [-2.3, 2.3]) { const t = near.low(u0 + 1.2, between(RIDGE[r], u0 + 1.2, 1) + d, 450); assert.ok(t.y < 451.5 && t.y > 451.2 && (t.mat === 'lit' || light(t.col) < 0.2), `${r}: beam at ${d}: ${t.y.toFixed(2)}`); }
  }
  const lamps = []; for (const r of ['1', '3-4', '5-6', '7-8']) for (let u = r === '1' ? 222.5 : 198.5; u < (r === '1' ? 316 : 258); u += 6) for (const d of [-2.3, 2.3]) if (near.low(u, between(RIDGE[r], u, 1) + d, 450)?.mat !== 'lit') lamps.push(`${r}: ${u}, ${d}`);
  assert.deepEqual(lamps, []);
});
test('joists and battens hang in the shade of their roof: no sun on their sides, wherever it stands (the map of the shadows is too coarse for them)', () => {
  const p = near.B.parts.metal, bad = []; let sides = 0;
  for (let i = 0; i < p.ni; i += 3) {
    const I = [0, 1, 2].map((k) => 3 * p.idx[i + k]), [a, b, c] = I.map((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...g); if (l < 1e-4 || Math.abs(g[0]) / l < 0.95) continue;
    const m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3), tone = (C) => [0, 1, 2].map((k) => p.col[I[0] + k] / C[k]), roof = near.top(m[0], m[2]); if (![CC.joist, CC.batten].some((C) => { const [r, g2, b2] = tone(C); return r > 0.5 && Math.abs(r - g2) < 0.01 && Math.abs(r - b2) < 0.01; }) || !roof || m[1] > roof.y - 0.05 || m[1] < roof.y - 0.3) continue;
    sides++; if (I.some((j) => p.nrm[j + 1] > -0.9)) bad.push(m.map((x) => +x.toFixed(1)).join(', '));
  }
  assert.ok(sides > 1500, `${sides} sides`); assert.deepEqual(bad.slice(0, 5), [], `${bad.length} of ${sides}`);
});
test('before the building: girders from wall to edge where the photos have them, 4.6 m apart in the west and up to 7.7 m in the east, white battens between them, two rows of lamps', () => {
  const bad = []; let battens = 0;
  const deep = (u) => { const v = u < 20 ? 26.5 : 27, t = near.low(u, v, 450), r = near.top(u, v).y; return t && t.y < r - 0.35 && t.y > 451 && light(t.col) < 0.15; };
  for (const u of GIRDERS) if (!deep(u)) bad.push(`none at ${u}`); GIRDERS.slice(1).forEach((b, k) => { for (const f of [0.3, 0.5, 0.7]) { const u = GIRDERS[k] + (b - GIRDERS[k]) * f; if (deep(u)) bad.push(`one at ${u.toFixed(2)}`); } }); assert.deepEqual(bad, []);
  // between two of them the battens are as far from each other everywhere: four in 4.6 m, more in the wide fields of the east
  for (const [a, b, n] of [[60.94, 65.56, 4], [164.7, 172.35, 7], [203.9, 208.45, 4]]) { battens = 0; for (let u = a + 0.15, was = false; u < b - 0.15; u += 0.01) { const t = near.low(u, 26.9, 450), is = t.y < near.top(u, 26.9).y - 0.12 && light(t.col) > 0.3; if (is && !was) battens++; was = is; } assert.equal(battens, n, `battens between ${a} and ${b}`); }
  for (const a of [60, 140]) { const L = { wall: 0, edge: 0 }; for (let u = a; u < a + 46.2; u += 0.3) for (const [k, v0, v1] of [['wall', 23, 25.5], ['edge', 27.2, 29.4]]) for (let v = v0, on = false; v < v1 && !on; v += 0.06) if (near.low(u, v, 450)?.mat === 'lit') { L[k] += 0.3; on = true; } for (const k of ['wall', 'edge']) assert.ok(L[k] > 10 && L[k] < 17, `${k} at ${a}: ${L[k].toFixed(1)} m of light in ten bays`); }
});
test('the big hall stands on two rows of columns, on platforms 3-4 and 7-8, fourteen frames, none over the ramps; none on platform 5-6', () => {
  const C = canopyColumns(D).filter((c) => c.kind === 'hall'); for (const r of ['3-4', '7-8']) assert.deepEqual(C.filter((c) => c.row === r).map((c) => +c.u.toFixed(2)).sort((a, b) => a - b), FRAMES.filter((u) => u !== RAMP), r); assert.equal(C.length, 26);
  // the masts of the overhead line stand on columns (laser of 2025)
  for (const [u, v] of [[0.1, 42.2], [56.15, 45], [102.4, 45], [148.55, 45], [195, 44.6], [56.15, 74.6], [102.5, 74.65], [148.85, 74.7], [195.15, 74.45]]) assert.ok(C.some((c) => Math.hypot(c.u - u, c.v - v) < 0.5), `no column under the mast at ${u}, ${v}`);
});
test('over the ramps down to the western underpass a portal carries the arch: two slim posts beside the ramp, a beam on them; one walks and rides through', async () => {
  const P = canopyColumns(D).filter((c) => c.kind === 'portal'), { world } = await loadWorld(); assert.equal(P.length, 4);
  for (const [r, [n, s]] of Object.entries(PORTAL)) {
    const C = P.filter((c) => c.row === r).sort((a, b) => a.v - b.v), m = (n + s) / 2; assert.deepEqual(C.map((c) => c.u), [RAMP, RAMP]); C.forEach((c, k) => assert.ok(Math.abs(c.v - [n, s][k]) < 0.1, `${r}: post at ${c.v}`));
    for (const M of [near, far]) {
      for (const v of [m - 0.9, m, m + 0.9]) { const b = M.low(RAMP, v, 451.5), t = M.top(RAMP, v, 454.2); assert.ok(b.y > 453.3 && b.y < 453.65, `${r}: beam at ${b.y}`); assert.ok(Math.abs(t.y - 453.9) < 0.06, `${r}: top of the beam ${t.y}`); }
      const low = M.low(RAMP, m, 447); assert.ok(low.y > 450.75 && low.y < 451, `${r}: ${low.y} over the ramp`);          // a flat bar, the signs hang from it
      for (const c of C) { let foot = 1e9; for (const p of Object.values(M.B.parts)) for (let i = 0; i < p.n; i++) if (Math.hypot(p.pos[3 * i] - c.u, p.pos[3 * i + 2] - c.v) < 0.25) foot = Math.min(foot, p.pos[3 * i + 1]); assert.ok(Math.abs(foot - c.y0) < 0.01, `${r}: the post at ${c.v} stands at ${foot}`); }
    }
    const hit = (u, v) => { const [x, z] = fr.toWorld(u, v); return world.collide(x, z, 0.35, C[0].y0, {})?.hit && world.circles.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.35); };
    for (const c of C) { assert.ok(hit(c.u - 0.4, c.v), `${r}: one rides through the post at ${c.v}`); const w = P.find((q) => q === c); assert.ok(w.r < 0.2, 'slim'); }
    for (let u = 69; u < 74; u += 0.25) for (const v of [m - 0.6, m, m + 0.6]) assert.ok(!hit(u, v), `${r}: a post in the way at ${u}, ${v}`);
  }
});
test('the big hall: arches between the rows and arms out to the eaves, as high as in the photos', () => {
  const off = []; for (const u of FRAMES.slice(4)) {
    for (const [v, y] of [[59.8, 459.05], [54.8, 458.58], [64.8, 458.58], [49.8, 457.17], [69.8, 457.17], [47, 455.97], [72.6, 455.97], [43.06, 455.15], [41.48, 455.28], [39.66, 455.15], [76.6, 455.15], [78.2, 455.28], [80, 455.15]]) if (!inPortal(u, v)) { const t = near.low(u + 0.02, v, 452); if (!t || Math.abs(t.y - y) > 0.22) off.push(`${u}, ${v}: ${t?.y.toFixed(2)}, photo ${y}`); }
  }
  assert.deepEqual(off, []);
});
test('the big hall: its ends are open, no wall of glass over the tracks; between the bars one looks into the hall', () => {
  for (const [name, M] of [['near', near], ['far', far]]) {
    const p = M.B.parts.glazing; let glass = 0; for (let q = 0; q < p.ni; q += 3) if (Math.abs(p.nrm[3 * p.idx[q] + 1]) < 0.5) glass++; assert.equal(glass, 0, `${name}: upright panes`);
    let open = 0, all = 0; const T = []; for (const q of Object.values(M.B.parts)) for (let i = 0; i < q.ni; i += 3) { const t = [0, 1, 2].map((k) => { const j = 3 * q.idx[i + k]; return [q.pos[j], q.pos[j + 1], q.pos[j + 2]]; }); if (Math.max(...t.map((a) => a[0])) > -1.3 && Math.min(...t.map((a) => a[0])) < 0.9) T.push(t); }
    for (let v = 44; v < 69; v += 0.37) for (let y = 456.2; y < 461.5; y += 0.31) {                // through the first two metres, where the first arch and the edge of the roof are
      const lowEdge = 459.05 - 0.0188 * (v - 56.5) ** 2, roof = v < 56.4 ? 455.13 + ((v - 35.1) / 21.3) * 7.8 : 462.94 - ((v - 56.4) / 21.4) * 7.8; if (y < lowEdge + 0.3 || y > roof - 0.75) continue; all++;
      if (!T.some((t) => { const [a, b, c] = t, x1 = a[1] - y, z1 = a[2] - v, x2 = b[1] - y, z2 = b[2] - v, x3 = c[1] - y, z3 = c[2] - v, e = x2 * z3 - x3 * z2, f = x3 * z1 - x1 * z3, g = x1 * z2 - x2 * z1, s = e + f + g; if (Math.abs(s) < 1e-9 || !((e >= 0 && f >= 0 && g >= 0) || (e <= 0 && f <= 0 && g <= 0))) return false; const u = (e * a[0] + f * b[0] + g * c[0]) / s; return u > -1.3 && u < 0.9; })) open++;
    }
    assert.ok(all > 300 && open / all > 0.55, `${name}: ${open} of ${all} places are open`);
  }
});
test('nothing of the roofs hangs lower than a train or a rider needs, but at the posts', () => {
  const C = canopyColumns(D).map((c) => ({ ...c, d: c.kind === 'hall' ? 0.9 : 0.62 })), low = []; for (const M of [near, far]) for (const p of Object.values(M.B.parts)) for (let i = 0; i < p.n; i++) { const [u, y, v] = [p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]], hall = v > 34 && u < 190; if (y < (hall && !inPortal(u, v) ? 454.3 : 450.7) && !C.some((c) => Math.hypot(c.u - u, c.v - v) < c.d)) low.push([u, v, y].map((x) => +x.toFixed(2)).join(', ')); }
  assert.deepEqual(low.slice(0, 6), []);
});
test('the camera stays under the roofs, close below their beams', async () => {
  const { roofOver } = await import('../src/world/hero-gare/layout.js'), off = [];
  for (const [u, v] of [[-40, 21], [-20, 24], [30, 27], [100, 26], [128, 28], [190, 25], [230, 27], [280, 30], [312, 41], [210, 44], [236, 47], [205, 60], [250, 63], [215, 75], [20, 58], [79, 60], [79, 49], [110, 70], [140, 41], [171, 78]]) {
    // (in the hall it stays under the arches also between them, or it would jump up and down on the way through)
    const y = roofOver(D, u, v), hall = v > 34 && u < 190, t = (hall ? FRAMES.filter((f) => f < 190 && Math.abs(f - u) < 9).map((f) => near.low(f + 0.02, v, 450)) : [near.low(u, v, 450)]).sort((a, b) => a.y - b.y)[0]; if (!(y < t.y - 0.02 && y > t.y - 1.6)) off.push(`${u}, ${v}: ${y?.toFixed(2)}, the roof ${t?.y.toFixed(2)}`);
  }
  assert.deepEqual(off, []); for (const [u, v] of [[-80, 20], [100, 33], [230, 36], [330, 48], [270, 60], [200, 68], [100, 85]]) assert.equal(roofOver(D, u, v), null, `${u}, ${v}`);
});

test('platform 1 along the building: pale sheet stands up over the free edge, a dark beam under it; every girder ends in a white plate', () => {
  // (photo of March 2022, its camera solved on the laser: sheet 452.20 … 452.40, a bright lip under it, the beam to 451.98, the plates 0.18 m wide from there down to 451.80)
  const L = Object.entries(near.B.parts).flatMap(([mat, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const I = [0, 1, 2].map((k) => 3 * p.idx[3 * i + k]); return { mat, T: I.map((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), col: [p.col[I[0]], p.col[I[0] + 1], p.col[I[0] + 2]] }; })).filter(({ T }) => T.some((q) => q[2] > 27 && q[2] < 31 && q[0] > 0 && q[0] < 215));
  const seen = (u, y) => { let b = null; for (const { mat, T: [p, q, r], col } of L) { const d = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]); if (Math.abs(d) < 1e-9) continue; const s = ((u - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (y - p[1])) / d, t = ((q[0] - p[0]) * (y - p[1]) - (u - p[0]) * (q[1] - p[1])) / d; if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue; const v = p[2] + s * (q[2] - p[2]) + t * (r[2] - p[2]); if (!b || v > b.v) b = { v, mat, col }; } return b; };
  const bad = [], edge = (u) => between(EDGES.building.map(([a, , v]) => [a, v]), u, 1);
  for (const u of [50, 99, 113, 148, 180, 186, 196]) for (const [y, what, ok] of [[452.33, 'pale sheet', (c) => light(c) > 0.2 && light(c) < 0.45 && c[0] / c[2] < 1.5], [452.05, 'dark beam', (c) => light(c) < 0.08]]) { const q = seen(u, y); if (!(q && Math.abs(q.v - edge(u)) < 0.35 && ok(q.col))) bad.push(`${u}, ${y}: no ${what}, but ${q?.mat} ${q?.col.map((x) => x.toFixed(2))} at ${q?.v.toFixed(2)}`); }
  for (const u of GIRDERS.filter((g) => g > 1)) { const q = seen(u, leanAt(u).y - 0.35); if (!(q && light(q.col) > 0.5 && q.v > leanAt(u).s - 0.15)) bad.push(`girder at ${u}: no white end, but ${q?.mat} ${q?.col.map((x) => x.toFixed(2))} at ${q?.v.toFixed(2)}`); } assert.deepEqual(bad, []);
});
test('no relief is computed on a face whose normal stands at right angles to it: its pixels would divide by nothing and come out black', () => {
  // (the sides of beams close under a roof look down, canopy.js under(); the girders of platform 1 were speckled with black by that)
  const src = fs.readFileSync(new URL('../src/world/hero-gare/materials.js', import.meta.url), 'utf8'), all = [...src.matchAll(/vec3 (g\w*Bump)\(vec3 p[^{]*\{([\s\S]*?)\n\}/g)]; assert.equal(all.length, 3);
  for (const [, name, body] of all) assert.match(body.slice(0, body.indexOf('normalize(')), /if \(abs\(det\) < [\d.]+ \* length\(sx\) \* length\(sy\)\) return n;/, name);
});
