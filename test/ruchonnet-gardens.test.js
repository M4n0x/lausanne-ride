// The gardens before the houses Avenue Louis-Ruchonnet 3 to 9 and the retaining wall that carries them, 5 m over the museums' square (w36). Heights and crowns: laser of April 2025; kinds of trees, creepers,
// fence: free photographs of 22 November 2019, March 2024 and 2025, looked at only. u: metres along the row to the east, c: out from it towards the square (ruchonnet3-plan.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseWalls } from '../src/world/walls/format.js';
import { CONCRETE } from '../src/world/walls/material.js';
import { parseTrees, TREES_FILE, TYPE } from '../src/world/trees/format.js';
import { parseProps } from '../src/world/props/format.js';
import { r3Frame } from '../src/world/hero-palud/ruchonnet3-plan.js';

const read = (p) => fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url)), F = r3Frame(), at = (x, z) => { const [u, , c] = F.inv([x, 0, z]); return [u, c]; };
const row = parseWalls(JSON.parse(gunzipSync(read('walls/walls.json.gz')))).filter((w) => /^plateforme-10-est/.test(w.id));
/** The wall at u: its height there, its material, the tenths under creepers. */
function wallAt(u) {
  for (const w of row) for (let k = 1; k < w.pts.length; k++) {
    const a = w.pts[k - 1], b = w.pts[k], [ua] = at(a.x, a.z), [ub] = at(b.x, b.z), t = (u - ua) / (ub - ua || 1);
    if (t >= 0 && t <= 1 && Math.abs(ub - ua) > 0.5) return { top: a.yt + (b.yt - a.yt) * t, mat: w.mat, green: w.green ?? 0 };
  }
  return null;
}

test('the wall under the gardens is as high as the laser has it: its coping at 452.5, 0.65 m lower before number 3 and under its annex', () => {
  for (const u of [-3, 1, 5, 9, 14, 20, 25, 29, 35, 39, 47, 49, 53, 57, 61, 63]) { const w = wallAt(u); assert.ok(w && w.mat === CONCRETE && Math.abs(w.top - 452.51) < 0.08, `u ${u}: ${w?.top.toFixed(2)}`); }
  for (const [u, y] of [[66, 451.9], [69, 451.9], [71, 451.9], [73, 451.86], [79, 451.74], [84, 451.62]]) { const w = wallAt(u); assert.ok(w && Math.abs(w.top - y) < 0.09, `u ${u}: ${w?.top.toFixed(2)} for ${y}`); }
  // an upright step under the pier, no slope (drawn within one entry of the list it became 1 m long)
  for (const [u, y] of [[64.8, 452.5], [65.2, 451.88]]) assert.ok(Math.abs(wallAt(u).top - y) < 0.05, `beside the step, u ${u}: ${wallAt(u).top.toFixed(2)} for ${y}`);
});

test('creepers hang over it before number 7 and before number 3, bare concrete lies between and under the annex (they hung all along it)', () => {
  for (const u of [-3, 5, 20, 34, 48, 52, 56, 60, 75, 79, 83]) assert.equal(wallAt(u).green, 0, `bare at u ${u}`);
  for (const [u, low, high] of [[39, 3, 5], [43, 3, 5], [64, 4, 7], [68, 4, 7], [72, 4, 7]]) { const { green } = wallAt(u); assert.ok(green >= low && green <= high, `creepers at u ${u}: ${green}`); }
});

const file = gunzipSync(read(TREES_FILE)), trees = parseTrees(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)).map((t) => ({ ...t, at: at(t.x, t.z) })).filter(({ at: [u, c] }) => u > -115 && u < 90 && c > -2 && c < 45);
const nearest = (u, c) => trees.map((t) => [Math.hypot(t.at[0] - u, t.at[1] - c), t]).sort((a, b) => a[0] - b[0])[0];

test('the trees of the gardens: a broad thuja and two spruces that lean over the wall, a yew cut to a ball before number 5; no tree stands twice', () => {
  for (const [name, u, c, h, r, kinds] of [['thuja', 15.3, 9, 14, 4.6, [TYPE.YEW]], ['spruce before number 7', 31.6, 8.9, 8.7, 2.5, [TYPE.SPRUCE]], ['spruce before number 5', 43.2, 7.1, 9.6, 2.6, [TYPE.SPRUCE]], ['ball', 61.7, 3.4, 5.1, 2.2, [TYPE.LIME, TYPE.CYPRESS]]]) {
    const [d, t] = nearest(u, c); assert.ok(d < 0.5 && Math.abs(t.height - h) < 0.4 && Math.abs(t.radius - r) < 0.35 && kinds.includes(t.type), `${name}: ${d.toFixed(1)} m off, ${t.height} m high, radius ${t.radius}, kind ${t.type}`);
  }
  // on the square, before the wall, only the young trees stand: what hung over it from above had been planted there a second time, 15 and 18 m high
  const line = (u) => (u < 64.7 ? 10.33 - (u - 32.4) * 0.1694 : 4.86 - (u - 64.7) * 0.17);
  const low = trees.filter(({ at: [u, c] }) => u > 8 && u < 88 && c > line(u) + 0.2);
  assert.deepEqual(low.map((t) => t.at.map(Math.round).join()).sort(), ['15,17', '26,15', '38,13'], low.map((t) => `${t.at.map((v) => v.toFixed(1))} ${t.height} m`).join('; '));
});

test('the fourteen young trees along the foot of the wall are hornbeams of one age, all of one kind', () => {
  const PLACES = [[-701.5, -470.6], [-691.1, -466.4], [-680.8, -462.3], [-670.6, -458.2], [-660.5, -453.9], [-650.2, -450.6], [-640.2, -446.0], [-629.4, -442.3], [-619.5, -438.1], [-609.4, -434.3], [-599.0, -429.4], [-588.4, -425.2], [-577.6, -421.1], [-566.9, -416.9]];
  for (const p of PLACES) { const [d, t] = nearest(...at(...p)); assert.ok(d < 1.3 && t.type === TYPE.LIME && t.height > 6 && t.height < 7.8 && t.radius > 1.1 && t.radius < 3.1, `(${p}): ${d.toFixed(1)} m off, kind ${t.type}, ${t.height} m high, radius ${t.radius}`); }
});

test('a wire fence 1.9 m high stands on the wall as far as the pier, the pickets behind the pier are part of the model', () => {
  const fences = parseProps(JSON.parse(read('props/props.json'))).fences, over = (u0, u1) => fences.filter((f) => f.pts.some((p, i) => { if (!i) return false; const [a, b] = [f.pts[i - 1], p].map((q) => at(q[0] ?? q.x, q[1] ?? q.z)), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return m[0] > u0 && m[0] < u1 && Math.abs(m[1] - (10.04 - (m[0] - 32.39) * 0.17)) < 0.8; }));
  const wire = over(34, 63); assert.ok(wire.length && wire.every((f) => f.chainlink && Math.abs(f.height - 1.9) < 0.06), wire.map((f) => JSON.stringify({ ...f, pts: f.pts.length })).join());
  assert.deepEqual(over(66, 73).map((f) => f.height), []);
});
