// The ground right in front of houses (w19, src/world/walls/fronts.js, pipeline/terrain/fronts.py): no teeth of ground over doors, no trench at
// the foot of a wall. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { prepareWallCuts } from '../src/world/walls/cut.js';
import { parseFronts, FRONTS_FILE } from '../src/world/walls/fronts.js';
import { buildChunkArrays } from '../src/world/terrain/geometry.js';
import { loadJSON } from '../src/core/assets.js';

/** A street at 400 m (rows 0-3), garages 1.6 m deep on it (z 7 … 8.6), and a garden at 404 m right behind them (rows 5-8). */
function garages(json) {
  const cols = 9, rows = 9, meta = { cols, rows, res: 2, x0: 0, z0: 0, lakeLevel: 372, min: 400, max: 404 }, h = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) h[j * cols + i] = j < 4 ? 400 : 404;
  const hf = new Heightfield(meta, h);
  return hf.cutWalls(null, prepareWallCuts(meta, [], [], parseFronts(json)));
}
// row 3 (z 6 … 8): its corners C and D (row 4) stand in the garages, on the garden's level: the street side gets 400 m there. 40000 = base
const cells = [];
for (let i = 0, at = 0; i < 8; i++) { const k = 3 * 9 + i; cells.push(k - at, 0b1100, 0, 0); at = k; }

test('fronts: a corner that stands between two levels serves both', () => {
  const plain = garages({ base: 40000, cells: [] }), hf = garages({ base: 40000, cells });
  assert.ok(plain.getHeight(7, 6.9) > 401.5, 'without it the ground crosses the front as a slope');
  for (let x = 1; x < 15; x += 0.7) {
    assert.ok(Math.abs(hf.getHeight(x, 6.9) - 400) < 1e-3, `${hf.getHeight(x, 6.9)} before the garage doors at x ${x}`);
    assert.equal(hf.getHeight(x, 8.7), 404, 'the garden behind them stays');
  }
});

test('fronts: a thin house parts a cell, each side on its own level', () => {
  // the line runs along z = 7 (fz 0.5), first side towards the street (−z): a, b, c = 0, −1, 0.5
  const one = []; for (let i = 0, at = 0; i < 8; i++) { const k = 3 * 9 + i; one.push(k - at, 256 + 0b1100 + (0b0011 << 4), 0, -500, 250, i ? -400 : 0, 0, 400, 0); at = k; }
  const hf = garages({ base: 40000, cells: one });
  for (let x = 1; x < 15; x += 0.7) {
    assert.ok(Math.abs(hf.getHeight(x, 6.8) - 400) < 1e-3 && Math.abs(hf.getHeight(x, 7.2) - 404) < 1e-3, `${hf.getHeight(x, 6.8)} | ${hf.getHeight(x, 7.2)} at x ${x}`);
  }
});

test('fronts: the ground is drawn where the wheels are', () => {
  const hf = garages({ base: 40000, cells }), g = buildChunkArrays(hf, 0, 0, 1, { skirts: false }), P = g.positions;
  let seen = 0;
  for (let q = 0; q < g.indices.length; q += 3) {
    const [a, b, c] = [0, 1, 2].map((v) => g.indices[q + v] * 3), x = (P[a] + P[b] + P[c]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    const area = (P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2]);
    if (Math.abs(area) < 1e-6) continue; // (the step itself, upright, inside the garages)
    assert.ok(Math.abs((P[a + 1] + P[b + 1] + P[c + 1]) / 3 - hf.getHeight(x, z)) < 1e-3, `at (${x.toFixed(1)}, ${z.toFixed(1)})`);
    seen++;
  }
  assert.ok(seen >= 128, `${seen} triangles`);
});

// [report (0: none), x, z a metre before a front, the ground both half-metre surveys have there]. The ground between it and the front was more than a metre off before, at 33 of these 44 points as well
const PLACES = [
  [7, -412.0, -1075.0, 508.9], [8, -444.2, -1273.3, 511.9], [10, -1125.1, -657.0, 468.5], [21, -804.7, -693.0, 477.3],
  [22, -955.8, -729.0, 485.2], [30, 540.3, -1484.2, 577.8], [34, 830.4, -1420.4, 587.0], [45, 660.7, -1433.3, 586.7],
  [56, 823.8, -1185.2, 580.4], [67, -256.5, -560.6, 490.2], [68, -332.8, -463.0, 467.6], [69, -360.4, -429.1, 456.3],
  [90, 696.5, 528.7, 419.2], [94, 771.2, 540.8, 418.3], [116, 795.5, -373.2, 507.4], [120, 1234.8, 84.9, 442.7],
  // (569.8, -60.9): the laser of 2025 saw the bottom of a building pit there (459.4), which is left out (ground25.SITES); garden at 479.1 in the survey of 2021 and on the photo of 2023
  [0, 569.8, -60.9, 479.1], [0, 204.7, -1045.0, 535.1], [0, -990.3, -1044.1, 474.6], [0, 140.6, -772.4, 490.4],
  [0, 630.6, -696.3, 534.3], [0, 59.4, 85.8, 439.6], [0, 888.0, -765.0, 557.4], [0, 278.0, -533.5, 503.3],
  // (-127.3, -1288.7) stands in the light well along that house, 1.5 m wide and 3 m deep (laser of 2025); both older surveys have only the garden beside it, and so did the game before its wall was there (w20)
  [0, 1092.5, -136.0, 474.7], [0, -127.3, -1288.7, 533.4], [0, -1094.5, -1348.1, 501.8],
  [0, -767.3, 105.6, 414.6], [0, 299.9, 425.1, 422.4], [0, -168.5, 193.1, 420.0],
  // the terrace and the ground below its wall; (983.1, 803.1), here before with 391.8, lies on the low side of that wall (388.7 in the survey of 2021; the wall is drawn since w19)
  [0, 984.6, 804.6, 391.6], [0, 981.5, 803.1, 388.5],
  [0, 140.7, 778.3, 383.6], [0, -518.1, 569.5, 391.6], [0, -1023.8, -407.1, 436.5], [0, -101.9, -172.0, 446.8],
  // (137.5, -1413.1): 554.0 since the laser of 2025 (median within 0.4 m 553.97; 554.33 in 2021): the step up to 557 m starts half a metre further north
  [0, 1211.4, 465.7, 413.2], [0, 137.5, -1413.1, 554.0], [0, -5.0, -537.0, 486.8], [0, -797.1, -1428.6, 527.7],
  [0, -1231.5, 34.6, 403.3], [0, 551.4, 302.7, 413.9], [0, 721.2, 934.3, 374.2], [0, -384.3, -51.2, 423.3],
  [0, -928.7, 440.9, 380.7],
];

test('fronts: the ground before doors and windows as surveyed, at places all over the town', async () => {
  const hf = await Heightfield.load();
  const off = PLACES.map(([id, x, z, y]) => ({ id, x, z, d: hf.getHeight(x, z) - y })).filter((p) => Math.abs(p.d) > 0.5);
  assert.deepEqual(off.map((p) => `${p.id} (${p.x}, ${p.z}): ${p.d.toFixed(1)} m`), []);
});

// [x, z, the ground the laser of 2025 saw there]: open ground that this very step had moved up to 10 m off, onto the level of another front round the corner or of a garden behind the house
const SEEN = [[-331, -495, 464.6], [301, -917, 518.0], [-9, -1299, 517.5], [34, -903, 513.2], [98.6, -846, 515.0], [98.6, -843.6, 514.4]];
test('fronts: ground that the laser saw stays where it is (w19: a spike of lawn beside a door at the Rue Pierre-Viret, a heap of setts beside the stairs of the Rue Saint-Etienne)', async () => {
  const hf = await Heightfield.load();
  assert.deepEqual(SEEN.map(([x, z, y]) => [x, z, hf.getHeight(x, z) - y]).filter((p) => Math.abs(p[2]) > 0.45).map(([x, z, d]) => `(${x}, ${z}): ${d.toFixed(1)} m`), []);
});

test('fronts: no heaps of earth beside houses, where the ground is a small raised bed or a landing without its wall (w20, mounds.py)', async () => {
  const hf = await Heightfield.load();
  for (const [x, z, y] of [[-835.5, 197.5, 408.4], [-681.5, -138.5, 423.5], [-336.5, -379.5, 449.2], [-381.5, -1468.5, 534.1], [244.5, -303.5, 472.5],
    [-1093.5, -778.5, 465.9], [931.5, -1473.5, 593.7], [1003.5, -1415.5, 585.0], [-484.5, 1026.5, 373.9], [-290.5, -929.5, 496.5], [-858.5, -299.5, 431.9],
    [-189.5, -1409.3, 540.9]])          // (w20x: 3 m of ivy between a stair and the front of house 197)
    assert.ok(hf.getHeight(x, z) < y + 0.5, `(${x}, ${z}): the ground stands at ${hf.getHeight(x, z).toFixed(2)}, round it at ${y}`);
});
test('fronts: a bank that rises to a house in reality stays, a court measured and laid by hand too (w20, banks() in mounds.py)', async () => {
  const hf = await Heightfield.load();
  for (const [x, z, y] of [[-63, -699, 493.49], [-963, -833, 473.61], [-47, -199, 448.1], [493, 675, 391.9], [95, -679, 498.7]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.4, `(${x}, ${z}): the ground stands at ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
});
test('fronts: open ground inside the outline of a house is no roof, the ground does not go down under itself there (w20, under_roofs.py)', async () => {
  const hf = await Heightfield.load();
  for (const [x, z, y] of [[302.5, -966.5, 520.26], [-761.5, -466.5, 447.13], [626.5, -1106.5, 563.75], [-695.5, -867.5, 479.31], [-1078.5, -1341.5, 500.51], [-992.5, -981.5, 462.18],
    [-1162.5, 331.5, 379.62], [694.5, -1327.5, 582.55], [725.5, -1326.5, 582.5]])          // the laser of 2025; the last two before the children's hospital
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.4, `(${x}, ${z}): the ground stands at ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
});
test('fronts: a house front under a bridge high above it is a front like any other (w20: two cones of rock stood before the windows under the footbridge north of the Rue Edward-Gibbon)', async () => {
  const hf = await Heightfield.load(), off = [];
  // 0.3 m before the front of that house, from 4 m west of the footbridge to 4 m east of it; the deck is at 494.7, the yard under it at 485.0 to 485.1 (laser of 2025)
  const [ax, az, bx, bz] = [-105.16, -533.46, -94.6, -531.03], L = Math.hypot(bx - ax, bz - az), [tx, tz] = [(bx - ax) / L, (bz - az) / L];
  for (let s = 0.5; s < L; s += 0.5) { const x = ax + tx * s - tz * 0.3, z = az + tz * s + tx * 0.3, y = hf.getHeight(x, z); if (Math.abs(y - 485.05) > 0.4) off.push(`(${x.toFixed(1)}, ${z.toFixed(1)}): ${y.toFixed(1)}`); }
  assert.deepEqual(off, []);
});
test('fronts: the file is small and the game has every cell of it', async () => {
  const [json, hf] = await Promise.all([loadJSON(FRONTS_FILE), Heightfield.load()]), list = parseFronts(json), { cols, rows } = hf;
  assert.ok(list.length > 5000 && list.length < 25000, `${list.length} cells`);
  assert.ok(fs.statSync(new URL('../public/data/walls/fronts.json.gz', import.meta.url)).size < 150000);
  let own = 0;
  for (let q = 0; q < list.length; q++) {
    const { k, sides } = list[q];
    assert.ok(k < cols * (rows - 1) && k % cols < cols - 1 && (!q || k > list[q - 1].k), `cell ${k}`);
    for (const h of sides.flat()) assert.ok(Number.isNaN(h) || (h > 370 && h < 900), `height ${h} in cell ${k}`);
    if (hf.cutIndex[k] > 1) own++;
  }
  assert.equal(own, list.length, 'every one is a cut cell of the game (the index has room for 65,000)');
});
