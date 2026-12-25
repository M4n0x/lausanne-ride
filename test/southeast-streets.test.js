// Streets, squares and walls in the south-east (w19): what a picture of every street had shown there, one test for each cause.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Heightfield } from '../src/core/heightfield.js';
import { parseCover, classAt, KIND } from '../src/world/terrain/cover.js';
import { parseHedges } from '../src/world/grass/format.js';
import { runs, sides, stepped } from '../src/world/stairs/mesh.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url)), gz = (p) => zlib.gunzipSync(read(p)), json = (p) => JSON.parse(read(p));
const hf = await Heightfield.load();

test('handrails end where the steps end, they do not run on into the street (Chemin du Trabandan and 168 other ends)', () => {
  const synthetic = { h: 3, y: [0, 104, 8, 104, 14, 101, 20, 101], isFree: () => false }, P = [0, 4, 8, 10, 12, 14, 17, 20].map((s) => ({ s, y: 0, lo: 0, g: 0, top: 0 }));
  assert.deepEqual(stepped(synthetic), [8, 14]);
  const hand = runs(synthetic, 1, P).find((r) => r.kind === 'hand');
  assert.deepEqual([P[hand.a].s, P[hand.b].s], [8, 14]);
  let ends = 0;
  for (const f of hf.pits.flights) for (const side of [-1, 1]) {
    const Q = sides(f, side, hf), [a, b] = stepped(f);
    for (const r of runs(f, side, Q)) if (r.kind === 'hand') { ends++; assert.ok(Q[r.a].s > a - 0.5 && Q[r.b].s < b + 0.5, `flight ${f.id}: rail from ${Q[r.a].s} to ${Q[r.b].s}, steps from ${a} to ${b}`); }
  }
  assert.ok(ends > 100, `${ends} handrails`);
});

test('no quay wall on a natural bank, and the ground there goes down to the water (Sentier des Rives du Lac)', () => {
  const b = gz('public/data/water/quays.bin.gz'), q = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const LAKE = json('public/data/terrain/meta.json').lakeLevel;
  // gravel, rocks and trees on the photo; the laser of 2025 shows the ground 0.2 to 2 m over the lake there
  for (const [x, z, top] of [[918, 960, 372.9], [920, 958, 374.2], [922, 958, 373.6], [890, 986, 373.2]]) {
    for (let k = 0; k < q.length; k += 5) assert.ok(Math.hypot((q[k] + q[k + 2]) / 40 - x, (q[k + 1] + q[k + 3]) / 40 - z) > 4, `quay wall at (${x}, ${z})`);
    assert.ok(hf.getHeight(x, z) < Math.max(top, LAKE) + 0.7, `ground at (${x}, ${z}): ${hf.getHeight(x, z).toFixed(1)}, in reality ${top}`);
  }
});

test('the Chemin de la Source goes on to its yard: asphalt, no lawn and no hedge across it', () => {
  const cover = parseCover(gz('public/data/terrain/cover.bin.gz'));
  for (let x = 1017; x <= 1032; x += 1) for (const z of [422.5, 424.5, 426.5]) assert.equal(classAt(cover, x, z), KIND.asphalt, `(${x}, ${z})`);
  for (const h of parseHedges(gz('public/data/grass/hedges.bin.gz'))) {
    const x = (h.x0 + h.x1) / 2, z = (h.z0 + h.z1) / 2;
    assert.ok(!(x > 1016 && x < 1034 && z > 421.1 && z < 427), `hedge across the street at (${x}, ${z})`);
  }
});

test('walls traced on the laser in the south-east stand on their face, with both levels beside it', () => {
  const faces = json('pipeline/walls/south_faces.json'); let all = 0, off = 0;
  for (const p of Object.values(faces)) for (let k = 0; k + 1 < p.length; k++) {
    const [ax, az, al, ah] = p[k], [bx, bz, bl, bh] = p[k + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let s = 0.5; s < L; s += 1) {
      const f = s / L, at = (d) => hf.getHeight(ax + ux * s - uz * d, az + uz * s + ux * d);
      all++;
      if (Math.abs(at(0.9) - (al + (bl - al) * f)) > 0.6 || Math.abs(at(-0.9) - (ah + (bh - ah) * f)) > 0.6) off++;
    }
  }
  assert.ok(all > 300 && off < 0.2 * all, `${off} of ${all} m of them have the ground on one side more than 0.6 m off`);
});

test('kerbs in the south-east as on the photo: at a bridge, a jog, a turning circle, the mouth of a side street and a square', () => {
  const ways = new Map(json('public/data/roads/roads.json').ways.map((w) => [w.id, w.e]));
  // way, m along it, side (1 left, 2 right; 3 and 4 the pavement there), least and most in m
  for (const [id, s, col, lo, hi] of [
    [24812211, 0.1, 1, 2.05, 2.25],                                  // Avenue des Deux-Ponts: joins the kerb on the bridge (was 0.6 m inside the red lane)
    [24813747, 13.2, 2, 3.3, 3.8], [24813747, 15.5, 2, 4.9, 5.5],    // Chemin des Faverges: the pavement comes forward right before the crossing
    [32342228, 217, 1, 4.2, 4.6], [32342228, 220, 2, 2.7, 3.2],      // Chemin Antoine-de-Chandieu: straight into the turning circle
    [44962510, 157, 3, 0, 0],                                        // Chemin du Trabandan: no kerb across the mouth of the side street
    [29992434, 29.8, 2, 1.3, 1.8], [29992434, 33, 2, 3.0, 3.6],      // Avenue de Florimont: the square before the Synagogue reaches out
  ]) {
    const e = ways.get(id); let i = 0;
    while (i < e.length - 10 && e[i + 5] / 10 < s) i += 5;
    const v = (e[i + col] + (e[i + 5 + col] - e[i + col]) * (s - e[i] / 10) / ((e[i + 5] - e[i]) / 10)) / 100;
    assert.ok(v >= lo - 1e-6 && v <= hi + 1e-6, `way ${id} at ${s} m, column ${col}: ${v.toFixed(2)} m, on the photo ${lo} to ${hi}`);
  }
});
