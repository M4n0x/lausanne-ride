// The front of the station towards platform 1 (w30): what stands over the roof of the platform and what one passes under it. Places measured in photos of 2006, November 2015, November 2017, February 2020 and
// March 2022, whose cameras are solved on the gutters and dormers of the laser survey of 2025: ± 0.3 m along the wall, ± 0.1 m in height. Station axes: u to the east, v to the south, y above sea level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-gare/geom.js';
import { stationTasks } from '../src/world/hero-gare/station.js';
import { southTasks } from '../src/world/hero-gare/south.js';
import { mouths } from '../src/world/hero-gare/hall-plan.js';
import { platformAt } from '../src/world/hero-gare/layout.js';
import { turned } from './turned.js';

const D = JSON.parse(fs.readFileSync(new URL('../public/data/hero-gare/gare.json', import.meta.url))), p1 = platformAt(D, '1'), G = 447.4, FACE = 21.99, HALL = 21.72;
const env = { ground: () => G, south: (u) => p1(u)?.[2] ?? G };
/** Every triangle of the building: [material, a, b, c, colour of its first corner]. */
const model = (lod) => { const B = new Builder(); for (const t of stationTasks(B, D, env, lod, {})) t(); return Object.entries(B.parts).flatMap(([m, p]) => Array.from({ length: p.ni / 3 }, (_, i) => { const I = [0, 1, 2].map((k) => 3 * p.idx[3 * i + k]); return [m, ...I.map((j) => [p.pos[j], p.pos[j + 1], p.pos[j + 2]]), [p.col[I[0]], p.col[I[0] + 1], p.col[I[0] + 2]]]; })); };
const T = { near: model('near'), far: model('far') }, south = (L) => L.filter((t) => Math.max(t[1][2], t[2][2], t[3][2]) > 15);
const S = { near: south(T.near), far: south(T.far) };
/** What one sees at (u, y) from the platform, looking square at the wall: { at: v, mat, col }; from = where one stands. */
function look(L, u, y, from = 25.6) {
  let best = null;
  for (const [mat, a, b, c, col] of L) {
    if (Math.min(a[0], b[0], c[0]) > u || Math.max(a[0], b[0], c[0]) < u || Math.min(a[1], b[1], c[1]) > y || Math.max(a[1], b[1], c[1]) < y) continue;
    const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-9) continue;
    const s = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, t = ((b[0] - a[0]) * (y - a[1]) - (u - a[0]) * (b[1] - a[1])) / d; if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
    const at = a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2]); if (at > from || (best && at < best.at)) continue; best = { at, mat, col };
  }
  return best;
}
/** The highest thing over a place, seen from above. */
function above(L, u, v) {
  let best = -1e9;
  for (const [, a, b, c] of L) { if (Math.min(a[0], b[0], c[0]) > u || Math.max(a[0], b[0], c[0]) < u || Math.min(a[2], b[2], c[2]) > v || Math.max(a[2], b[2], c[2]) < v) continue; const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]); if (Math.abs(d) < 1e-9) continue; const s = ((u - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (v - a[2])) / d, t = ((b[0] - a[0]) * (v - a[2]) - (u - a[0]) * (b[2] - a[2])) / d; if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) best = Math.max(best, a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1])); }
  return best;
}
const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], glass = (q, lod, least = 0.2) => q && q.mat === 'glass' && (lod === 'far' || q.at < FACE - least), stone = (q, v = FACE) => q && q.mat === 'stone' && Math.abs(q.at - v) < 0.16;

/** Middles of the pairs of windows under the eaves. They stand between the dormers, not under them. */
const PAIRS = [3.35, 20.1, 23.5, 26.85, 44.5, 49.3, 53.05, 59.05, 62.95, 68.25, 72.2, 77.35, 81.25, 86.1, 89.6, 127.5, 131.75, 135.9, 140, 144.1, 149, 153.8, 158, 162.15, 167, 171.85, 177.14, 194.2, 201.46, 206.2, 210.75];
test('platform side: the pairs of windows of the main floor stand where the photos have them, stone round them', () => {
  for (const lod of ['near', 'far']) {
    const bad = []; for (const c of PAIRS) for (const k of [-0.75, 0.75]) if (!glass(look(S[lod], c + k, 457.4), lod)) bad.push(`${lod}: no window at ${(c + k).toFixed(2)}`);
    for (const c of PAIRS) for (const u of [c - 1.36, c + 1.36]) if (u > 0 && u < 214 && !stone(look(S[lod], u, 457.4))) bad.push(`${lod}: no stone beside the window at ${u.toFixed(2)}`); assert.deepEqual(bad, []);
  }
});
test('platform side: the dormers stay where the laser has them', () => {
  const bad = []; for (const c of [20.1, 23.5, 26.85, 43.7, 48.7, 52.5, 58.2, 62.05, 67, 70.8, 75.7, 79.5, 84.5, 88.3, 128, 132.3, 136.5, 140.8, 145.45, 150.35, 155, 159.4, 164.15, 169.15]) for (const lod of ['near', 'far']) { const q = look(S[lod], c + 0.15, 460.3); if (!(q?.mat === 'glass' && q.at > 21.4)) bad.push(`${lod} ${c}: ${q?.mat} at ${q?.at.toFixed(2)}`); } assert.deepEqual(bad, []);
});
test('platform side: each pavilion of the west has five windows in three rows, the lowest over the roof of the platform', () => {
  const bad = []; for (const m of [11.8, 34.95]) for (const lod of ['near', 'far']) {
    for (const [y, want] of [[453.8, 1], [455.4, 0], [457.2, 1], [458.8, 0], [460.2, 1]]) for (const k of [-3.1, -1.55, 0, 1.55, 3.1]) { const q = look(S[lod], m + k, y); if (want ? !glass(q, lod) : q?.mat !== 'stone') bad.push(`${lod} ${m + k}, ${y}: ${q?.mat}`); }
    for (const k of [-5.4, 5.4]) if (light(look(S[lod], m + k, 457)?.col ?? [0, 0, 0]) < 0.6) bad.push(`${lod} ${m + k}: no white wall beside them`);
  } assert.deepEqual(bad, []);
});
test('platform side: low windows right over the roof of the platform, wide ones in the west, two over every opening in the east', () => {
  const bad = [], wide = [[48, 55.2], [57.8, 64.3], [66.9, 73.5], [76.1, 82.7], [85.3, 90.8]], two = [176.28, 194.86, 201.48, 206.07, 210.75];
  for (const lod of ['near', 'far']) {
    for (const [a, b] of wide) { let n = 0, all = 0; for (let u = a + 0.15; u < b - 0.1; u += 0.1) { all++; if (glass(look(S[lod], u, 453.6), lod, 0.1)) n++; } if (n / all < 0.75) bad.push(`${lod} ${a}: glass over ${Math.round((100 * n) / all)} %`); if (look(S[lod], (a + b) / 2 + 0.2, 454.6)?.mat !== 'stone') bad.push(`${lod} ${a}: too high`); }
    for (const c of two) for (const k of [-0.86, 0.86]) if (!glass(look(S[lod], c + k, 453.6), lod, 0.1)) bad.push(`${lod}: none at ${(c + k).toFixed(2)}`); for (const c of two) if (look(S[lod], c, 453.6)?.mat !== 'stone') bad.push(`${lod}: no pier at ${c}`);
  } assert.deepEqual(bad, []);
});
test('platform side: the big window of pavilion c is 11.2 m wide between two slim pilasters; white walls with a small window beside it', () => {
  const bad = []; for (const lod of ['near', 'far']) {
    for (const y of [453.4, 456.3, 459]) { for (const u of [180.45, 182.6, 186.4, 189.3, 191.05]) { const q = look(S[lod], u, y); if (!q || !['glass', 'metal'].includes(q.mat) || (lod === 'near' && q.at > FACE - 0.2)) bad.push(`${lod} ${u}, ${y}: ${q?.mat} at ${q?.at.toFixed(2)}`); } for (const u of [179.9, 191.6]) if (!stone(look(S[lod], u, y))) bad.push(`${lod}: no pilaster at ${u}, ${y}`); }
    for (const u of [178.9, 192.6]) if (light(look(S[lod], u, 453.4)?.col ?? [0, 0, 0]) < 0.6) bad.push(`${lod}: not white at ${u}`); for (const u of [177.82, 178.22]) if (!glass(look(S[lod], u, 459.9), lod, 0.1)) bad.push(`${lod}: no small window at ${u}`);
  } assert.deepEqual(bad, []);
});
test('platform side: the raised wall of the eastern end begins at pavilion c', () => {
  const bad = []; for (const lod of ['near', 'far']) { for (const u of [195.4, 197.4, 199.2, 212.8]) { const q = look(S[lod], u, 460.2); if (!(q && Math.abs(q.at - 21.92) < 0.1 && light(q.col) > 0.6)) bad.push(`${lod} ${u}: ${q?.at.toFixed(2)}`); } for (const u of [196.2, 198.1, 200.7, 202, 205.3, 206.4, 209.8, 211]) if (look(S[lod], u, 460.2)?.mat !== 'glass') bad.push(`${lod}: no window at ${u}`); } assert.deepEqual(bad, []);
});
test('platform side: an iron strut over the roof at every girder, from the wall down to the sheet, none before the big window', () => {
  const at = (u, v) => { let y = null; for (const [, a, b, c] of S.near) { if (Math.min(a[0], b[0], c[0]) > u || Math.max(a[0], b[0], c[0]) < u || Math.min(a[2], b[2], c[2]) > v || Math.max(a[2], b[2], c[2]) < v) continue; const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]); if (Math.abs(d) < 1e-9) continue; const s = ((u - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (v - a[2])) / d, t = ((b[0] - a[0]) * (v - a[2]) - (u - a[0]) * (b[2] - a[2])) / d; if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue; const q = a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]); if (q < 455.4 && (y === null || q > y)) y = q; } return y; };
  const G_ = [46.94, 51.7, 60.94, 70.18, 79.42, 88.66, 93, 98, 104, 110.1, 116.3, 122.8, 129.3, 133.7, 138, 141.9, 145.9, 151, 157.9, 164.7, 172.35, 178.95, 192.95, 198.3, 203.9, 208.45, 212.9], bad = [];
  for (const u of G_) { const y = at(u === 46.94 ? 47.08 : u, 24.4); if (!(y > 453.3 && y < 454.1)) bad.push(`${u}: ${y?.toFixed(2)}`); } for (const u of [95.5, 107, 126, 154.4, 183.6, 188.5, 201]) if (at(u, 24.4) > 452.8) bad.push(`one at ${u}`); assert.deepEqual(bad, []);
});
test('over pavilion c: a studio with panes that lean back a little, five slats before it on eight posts', () => {
  const bad = [], face = (y) => 22.15 - 0.2 * (y - 462.5);
  for (const u of [179.92, 181.53, 183.2, 184.85, 186.45, 188.05, 189.72, 191.35]) { const q = look(S.near, u, 463.2); if (!(q?.mat === 'metal' && Math.abs(q.at - 22.33) < 0.08 && light(q.col) > 0.4)) bad.push(`no post at ${u}: ${q?.mat} at ${q?.at.toFixed(2)}`); }
  for (const u of [180.4, 182.3, 184.6, 186.2, 187.6, 189, 190.9]) for (const y of [463.05, 463.4]) for (const lod of ['near', 'far']) { const q = look(S[lod], u, y); if (!(q?.mat === 'glass' && Math.abs(q.at - face(y)) < 0.12)) bad.push(`${lod}: no pane at ${u}, ${y}: ${q?.mat} at ${q?.at.toFixed(2)}`); }
  for (const y of [464.68, 464.45, 464.21, 463.98, 463.75]) for (const u of [179.6, 185.6, 191.7]) { const q = look(S.near, u, y); if (!(q?.mat === 'metal' && Math.abs(q.at - 22.42) < 0.06)) bad.push(`no slat at ${u}, ${y}: ${q?.mat} at ${q?.at.toFixed(2)}`); }
  // the laser from above: the uppermost slat falls from the ridge of the slope to its outer edge, nothing farther out
  for (const [v, y] of [[21.6, 465.1], [21.9, 464.97], [22.2, 464.84], [22.38, 464.72]]) for (const u of [181, 186, 190]) { const q = above(S.near, u, v); if (!(Math.abs(q - y) < 0.06)) bad.push(`${u}, ${v}: ${q?.toFixed(2)} m, the laser has ${y}`); } for (const u of [180, 184, 188]) if (look(S.near, u, 465.16)?.at > 21.45) bad.push(`${u}: something comes up through the uppermost slat`); if (above(S.near, 184, 22.7) > 462.7) bad.push('something hangs out over the gutter'); assert.deepEqual(bad, []);
});
test('beside the big window of pavilion c the wall over the eaves of the wing is white all along', () => {
  const bad = []; for (const u of [176.7, 177.3, 178.7, 193.3, 193.9, 194.6]) for (const y of [459.5, 460.1, 460.7]) { const q = look(S.near, u, y); if (!(stone(q) && light(q.col) > 0.5)) bad.push(`${u}, ${y}: ${q?.mat} ${q?.col.map((x) => x.toFixed(2))} at ${q?.at.toFixed(2)}`); } assert.deepEqual(bad, []);
});

const at = (u, y, lod = 'near') => look(S[lod], u, y), deep = (q, least = 0.55) => q && q.at < FACE - least;
test('under the roof: doors of dark brown wood stand 0.67 m deep between piers of pale grey stone, a fixed light over them', () => {
  const bad = []; for (const [a, b] of [[22.4, 24.3], [147.3, 149.7], [175, 177.5], [200.25, 202.9], [204.9, 207.45], [209.5, 212]]) { const m = (a + b) / 2, w = (b - a) / 4;
    for (const k of [-w, w]) { for (const [y, what] of [[448.1, 'panel'], [449.3, 'panes of a leaf'], [450.5, 'fixed light']]) { const q = at(m + k, y); if (!deep(q) || (y > 449 ? q.mat !== 'glass' : light(q.col) > 0.05)) bad.push(`${m + k}, ${y}: ${what} is ${q?.mat} at ${q?.at.toFixed(2)}`); } } if (!stone(at(m, 451.1))) bad.push(`${m}: no wall over the door`); }
  for (const u of [21.8, 25, 150.3, 174.85, 203, 204.75, 207.6, 209.35]) { const q = at(u, 448.6); if (!stone(q, FACE) || q.col[0] / q.col[2] > 1.25 || light(q.col) < 0.25) bad.push(`pier at ${u}: ${q?.mat} at ${q?.at.toFixed(2)}, ${q?.col.map((x) => x.toFixed(2))}`); } assert.deepEqual(bad, []);
});
test('under the roof: recesses with glass down to the floor west of the hall, a porch of ochre wood in that of the first pavilion', () => {
  const bad = []; for (const [a, b] of [[29.6, 40.05], [43.1, 45.99], [57.8, 64.3], [76.1, 82.7], [6.4, 10.2], [13.4, 17.05]]) for (const u of [a + 0.35, a + (b - a) * 0.37, b - 0.35]) { const q = at(u, 449.4); if (!deep(q) || !['glass', 'metal'].includes(q.mat)) bad.push(`${u.toFixed(2)}: ${q?.mat} at ${q?.at.toFixed(2)}`); }
  for (const u of [10.6, 11.8, 13]) { const q = at(u, 449.4), c = at(u, 450.45); if (!(q && Math.abs(q.at - FACE) < 0.1 && q.mat !== 'stone')) bad.push(`porch at ${u}: ${q?.mat} at ${q?.at.toFixed(2)}`); if (!(c && c.at > FACE && c.col[0] > 1.8 * c.col[2])) bad.push(`its cornice at ${u}`); }
  for (const u of [5, 6.2, 17.3, 42.5, 47, 56, 57.2, 64.6, 66.6, 73.8, 75.9, 83, 85]) if (!stone(at(u, 448.6))) bad.push(`no pier at ${u}`); assert.deepEqual(bad, []);
});
test('under the roof: windows over a sill, posters on the piers, a funnel with a flush plate where a rain pipe comes down', () => {
  const bad = []; for (const u of [194, 194.9, 195.8]) { if (!stone(at(u, 448.3))) bad.push(`no sill at ${u}`); if (!deep(at(u, 449.4), 0.3)) bad.push(`no window at ${u}`); } for (const u of [2.2, 2.7, 19.2, 20.9, 26.4, 27.4]) { if (!stone(at(u, 448.5))) bad.push(`no sill at ${u}`); if (at(u, 449.7)?.mat !== 'glass') bad.push(`no window at ${u}`); }
  for (const u of [203.8, 208.55, 178.45, 198.4, 74.8, 150.9, 157.7, 171.85]) { const q = at(u, 449.8); if (!(q?.mat === 'sign' && q.at > FACE - 0.1)) bad.push(`no poster at ${u}: ${q?.mat}`); }
  // two long boards stand out from the wall (one before a closed opening), a big poster fills another opening; where the lockers stand there is none; the machines stand in a recess with a plain back wall
  for (const [u0, u1, y0, y1] of [[149.6, 152.25, 449.05, 450.2], [156.4, 159.05, 449.05, 450.2], [170.75, 172.95, 448.4, 450.75]]) for (const u of [u0, u1]) for (const y of [y0, y1]) if (at(u, y)?.mat !== 'sign') bad.push(`poster ends before ${u}, ${y}: ${at(u, y)?.mat}`);
  for (const u of [164.6, 169.4]) if (!stone(at(u, 449.8))) bad.push(`a poster behind the lockers at ${u}`); for (const u of [67.2, 70.2, 73.2]) for (const y of [448.2, 450.4]) { const q = at(u, y); if (!(q?.mat === 'stone' && q.at < FACE - 1.1)) bad.push(`no recess at ${u}, ${y}: ${q?.mat} at ${q?.at.toFixed(2)}`); }
  for (const u of [17.5, 47.64, 56.54, 173.55, 179.65, 192, 197.67]) { const q = at(u, 451.1), p = at(u + 0.1, 448.4); if (!(q?.mat === 'metal' && q.at > FACE + 0.2)) bad.push(`no funnel at ${u}`); if (!(p?.mat === 'metal' && p.at < FACE + 0.03)) bad.push(`no plate at ${u}: ${p?.mat} at ${p?.at.toFixed(2)}`); } assert.deepEqual(bad, []);
});
test('under the roof, from far: the same openings as dark panes on the wall', () => {
  const bad = []; for (const u of [8, 15, 23.35, 33, 44.5, 51.6, 61, 70, 79, 101.4, 112.7, 148.5, 176.3, 185.8, 194.9, 201.6, 206.2, 210.8]) { const q = at(u, 449.6, 'far'); if (!(q && (q.mat === 'glass' || light(q.col) < 0.06))) bad.push(`${u}: ${q?.mat}`); } for (const u of [5, 18, 42, 47, 56.5, 65.6, 74.8, 84, 174, 179, 192.5, 198, 204, 208.5]) if (!stone(at(u, 449.6, 'far'))) bad.push(`no pier at ${u}`); assert.deepEqual(bad, []);
});
test('platform side: no face of the wall is seen from its back', () => {
  const B = new Builder(), T0 = southTasks({ B, D, env, near: true, G, mouths: mouths(D) }); for (const t of T0) t();
  for (const [m, p] of Object.entries(B.parts)) if (p.ni) assert.match(turned({ position: p.pos.subarray(0, 3 * p.n), normal: p.nrm.subarray(0, 3 * p.n), index: p.idx.subarray(0, p.ni) }), /^0 of/, m);
});
