// The roofs of the houses made by hand have the colours of the aerial photo of 2023 (w28). They had been chosen by eye from the street, nearly all
// of them too red, too beige or far too dark: seen from the hill or in the flight at the start the big houses did not look like themselves.
// A row: the house, a place on its roof (x, z), and the colour it has to store to look like the photo there. How that was measured: pipeline/buildings/README.md, "Roofs".
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heroes, rays } from '../tools/leftovers.mjs';
import { Heightfield } from '../src/core/heightfield.js';
import { rgb } from '../src/world/hero-palud/geom.js';

const SEEN = [
  ['gare', -439.8, -337.2, '#695f5b'], ['gare', -385.8, -310.8, '#6b5e57'],                       // brown tiles, forty years of brake dust on them
  ['rumine', -24.2, -1020.8, '#967a65'], ['rumine', -30, -1040, '#8c705d'],
  ['cathedral', 112, -929.8, '#a47c5f'], ['cathedral', 103, -922.6, '#9e7e66'], ['cathedral', 78, -949, '#7c695f'],
  ['notredame', -238, -1047, '#8a9a92'],                                                           // copper of the aisles, pale green
  ['church', -31.8, -604.2, '#906c51'], ['church', -49.8, -617.8, '#735c4e'],
  ['stmaire', 135.2, -1173.2, '#977055'], ['stlaurent', -224.2, -897.8, '#866854'],
  ['beaurivage', -364.2, 709.8, '#8f97a2'], ['beaurivage', -252.8, 683.2, '#8d959e'],              // zinc: the palace is pale blue from above
  ['navigation', -533.2, 766.8, '#858c94'], ['chateau', -496.8, 838.8, '#8d8f94'],
  ['bcv', 20.8, -495.2, '#8b9685'], ['bcv', 40.8, -531.2, '#85908e'],                              // copper, green all over
  ['poste', -34.2, -548.8, '#7d7e77'], ['poste', -90.2, -558.8, '#7c8476'],
  ['ubs', -148.8, -554.2, '#7d7d7e'], ['ubs', -133.8, -578.8, '#856d5c'],
  ['casino', -715.2, -710.8, '#7d6756'], ['casino', -679.8, -685.2, '#798480'],
  ['arcade', -108.2, -946.8, '#856d61'], ['mercerie', 129.2, -819.8, '#926d59'], ['eveche', 61.2, -865.2, '#a88161'],
  ['parlement', 82.2, -1104.2, '#a5866b'], ['parlement', 97.2, -1123.8, '#ac927c'], ['hdv', -96.8, -839.8, '#8a7061'],
  ['croixouchy', -327.2, 324.8, '#6c5c51'], ['synagogue', 285.8, -219.8, '#817b6a'], ['savoy', -448.6, 298.4, '#85766b'],
  ['tribunal', 752.2, -619.2, '#776d67'], ['tribunal', 833.2, -598.2, '#8e8e8d'],
  ['mcba', -729.2, -444.9, '#85898e'], ['mcba', -667.8, -407.2, '#7e7f83'], ['mcba', -715.7, -438.2, '#a2a4a6'], ['mcba', -684.3, -428.1, '#878c9c'],                      // yard, tiles of the shed, deck, a north light
  ['museum', -1.8, 613.2, '#746459'], ['museum', 27.2, 646.8, '#7b807f'],                          // sedum, red in summer
  ['chuv', 726.8, -1167.2, '#949391'], ['chuv', 780.2, -1169.2, '#7b7a79'], ['chuv', 602.2, -1130.2, '#7f8476'],
  ['enfants', 644.2, -1320.2, '#9a9a9c'], ['enfants', 604.8, -1340.2, '#90949b'], ['maternite', 679.2, -1366.8, '#989590'],
  ['eyeHospital', -869.2, -1148.2, '#6c6356'], ['eyeHospital', -893.2, -1165.8, '#5f6460'],
  ['cinemaModerne', -617.2, -282.2, '#6d6c6b'], ['capitole', 148.8, -451.2, '#a19e9a'], ['edipresse', 53.2, -277.8, '#7f7e7c'],
  ['piscine', 505.8, -594.8, '#6b7181'], ['piscine', 490.2, -639.8, '#7f8389'], ['justice', -562.2, -710.8, '#969ba2'], ['mauborget', -368.2, -956.8, '#868c94'],
  ['flon', -406.8, -866.2, '#707070'], ['flon', -391.8, -886.2, '#797a77'], ['flon', -346.2, -843.2, '#8d7368'],
];
const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], warmth = (c) => (c[0] - c[2]) / light(c);

test('the roofs of the hand-made houses have the colours of the aerial photo (w28)', async () => {
  const { models } = await heroes(await Heightfield.load()), R = Object.fromEntries(models.map((m) => [m.key, rays([m])])), wrong = [];
  for (const [key, x, z, want] of SEEN) {
    const hit = R[key].hit([x, 700, z], [0, -1, 0], 400);
    assert.ok(hit && hit.n[1] ** 2 > 0.1, `${key}: a roof at ${x}, ${z}`);
    const c = models.find((m) => m.key === key).col.slice(3 * hit.i, 3 * hit.i + 3), w = rgb(want), k = light(c) / light(w), d = warmth(c) - warmth(w);
    if (k < 1 / 1.25 || k > 1.25 || Math.abs(d) > 0.2) wrong.push(`${key} ${x}, ${z}: light x ${k.toFixed(2)}, warmth ${d > 0 ? '+' : ''}${d.toFixed(2)}`);
  }
  assert.deepEqual(wrong, []);
});
