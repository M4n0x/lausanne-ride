// Places where the drawn ground was 1.5 to 9 m off the laser of 2025 keep the level they were mended to (w19). Found with tools/ground-off-laser.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';

const hf = await Heightfield.load();
const read = (rel) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url))));

// [place, x, z, height of the laser's ground points there]
const LEVELS = [
  ['maupas-garages-n', -777.5, -1277.5, 511.9],
  ['messidor', 546.5, -59.5, 481.2],
  ['langallerie', 293.5, -708.5, 522.0],
  ['marterey', 361.5, -753.5, 525.4],
  ['douane', 417.5, -794.5, 530.1],
  ['treyblanc', -47.5, -138.5, 445.2],
  ['pichard', -267.5, -851.5, 497.0],
  ['montchoisi-n', 212.5, 317.5, 427.7],
  ['lapin-vert', 155.5, -1065.5, 536.9],
  ['beau-rivage', -409.5, 652.5, 386.2],
  ['france', -954.5, -1350.5, 515.8],
  ['france-e', -935.5, -1333.5, 515.8],
  ['saint-jean', -257.5, -836.5, 500.1],
  ['montagibert', 755.5, -1130.5, 576.4],
  ['tribunal', 808.5, -598.5, 534.2],
  ['florimont', 344.5, -140.5, 482.0],
  ['ansermet', -670.5, -679.5, 488.7],
  ['montchoisi-s', 94.5, 229.5, 427.5],
  ['belle-fontaine', 387.5, -302.5, 485.7],
  ['fantaisie', 909.5, 330.5, 444.4],
  ['corbaz', -276.5, -1041.5, 508.3],
  ['falaises-bord', 554.5, -1434.5, 592.0],
  ['falaises-bord', 553.5, -1436.5, 592.0],
  ['falaises-bord', 555.8, -1436.2, 592.0],
  ['belle-fontaine, corner', 388.5, -298.5, 485.7],
  ['Flon, path over the steps', -287.5, -730.5, 479.9],
  ['Pont Chauderon', -795.5, -866.5, 479.6],
  ['Pont Chauderon', -779.5, -898.5, 479.3],
  ['Pont Chauderon', -755.5, -918.5, 479.8],
  ['Pont Chauderon', -753.5, -948.5, 479.9],
  ['Pont Chauderon', -771.5, -913.5, 479.9],
  ['Pont Chauderon', -786.5, -855.5, 479.5],
];

test('mended places lie on the level of the laser', () => {
  const off = LEVELS.map(([name, x, z, y]) => [name, x, z, y, +hf.getHeight(x, z).toFixed(2)]).filter(([, , , y, h]) => Math.abs(h - y) > 0.5);
  assert.deepEqual(off, []);
});

test('under the Pont Chauderon the yard is level up to the wall on its west side', () => {
  for (const [x, z] of [[-754, -930], [-772, -896], [-790, -862]]) assert.ok(Math.abs(hf.getHeight(x, z) - 479.5) < 0.7, `${x}, ${z}: ${hf.getHeight(x, z)}`);
  for (const [x, z] of [[-770, -936], [-788, -900], [-806, -866]]) assert.ok(Math.abs(hf.getHeight(x, z) - 470.3) < 0.7, `${x}, ${z}: ${hf.getHeight(x, z)}`);
});

test('Chemin des Falaises: no way runs over the wall of the roof garden', () => {   // the mapped stair goes down behind it (w19)
  const on = read('public/data/roads/roads.json').ways.filter((w) => [1178132384, 1178134691].includes(w.id));
  assert.deepEqual(on.map((w) => w.id), []);
});

test('every place left out of the comparison has an outline and a reason', () => {
  for (const p of read('pipeline/terrain/off_laser.json').places) {
    assert.ok(p.why?.length > 20, JSON.stringify(p));
    assert.ok(p.poly ? p.poly.length > 2 : p.at?.length === 2 && p.r > 0 && p.r < 40, JSON.stringify(p));
  }
});
