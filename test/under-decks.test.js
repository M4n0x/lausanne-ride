// Ground under low bridges (pipeline/terrain/under_decks.json, w19): what the laser of 2025 saw from the side, past the edges of the deck, is ground and
// no fill. Dug out, it left a trench up to 4 m deep under footbridges along a slope, which came and went from rebuild to rebuild.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';

const { seen } = JSON.parse(fs.readFileSync(new URL('../pipeline/terrain/under_decks.json', import.meta.url)));

test('ground the laser saw under a low deck is there in the game (w19)', async () => {
  const hf = await Heightfield.load('terrain/', { cuts: false });
  const off = seen.map(([x, z, y]) => [x, z, hf.getHeight(x, z) - y]).filter(([, , d]) => d < -1);
  assert.ok(seen.length > 100);
  assert.ok(off.length <= 0.05 * seen.length, `${off.length} of ${seen.length} lie more than 1 m too low: ${off.slice(0, 5).map(([x, z, d]) => `(${x}, ${z}) ${d.toFixed(1)} m`).join('; ')}`);
});

test('no trench under the footbridge of the Chemin de la Vuachère and the bridge at (541, -1393) (w19)', async () => {
  const hf = await Heightfield.load('terrain/', { cuts: false });
  for (const [x, z, y] of [[345, 419, 415.0], [355, 421, 416.1], [361, 421, 416.9], [541, -1393, 576.3]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.7, `ground at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(1)}, the survey has ${y}`);
});

test('the bank under the south end of the bridge of the Chemin du Château-Sec stays, up to the joint (w20x: with the measured edges of the deck it was dug out, 8 m deep, and the hole grew from rebuild to rebuild)', async () => {
  const hf = await Heightfield.load('terrain/', { cuts: false });
  // the laser of 2025 saw it from the side; the last corner lies under the solid end, the deck is at 443.0 there
  // (971, 267): right behind the joint, where the face of the abutment needs some room
  const off = [[971, 263, 439.8], [969, 265, 441.7], [971, 265, 441.3], [973, 265, 440.6], [971, 267, 442.0, 1.5], [973, 267, 441.7], [975, 267, 441.8], [971, 269, 442.7]].filter(([x, z, y, d = 0.8]) => Math.abs(hf.getHeight(x, z) - y) > d);
  assert.deepEqual(off.map(([x, z, y]) => `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(1)}, not ${y}`), []);
});

// The map lets some bridges end where their railing or girder ends, metres behind the joint. The laser of 2025 has the street as ground up to the joint and as a
// bridge from there on (pipeline/terrain/joints.py, SOLID). Under the whole mapped deck the ground lay dug out, but for a ridge along its edges at the level of
// the street: one walked in under the deck and stood before a drop of 7 m.
//   middle of the deck's mapped end, into the deck, its edges to the left and right of that, m to the joint, height of the deck there
const ENDS = [
  ['Avenue Juste-Olivier, south', [140.7, 89.6], [0.3666, -0.9304], [-9.65, 9.0], 7.45, 450.6],
  ['Chemin du Trabandan, north', [859.2, 155.7], [0.1432, 0.9897], [-2.9, 4.35], 3.9, 432.0],
  ['Chemin du Trabandan, south', [860.7, 180.7], [-0.0257, -0.9997], [-4.2, 2.75], 3.9, 432.0],
];
test('the end of a deck lies on solid ground up to the joint, right behind it the ground is open from edge to edge (w20)', async () => {
  const hf = await Heightfield.load('terrain/'), bad = [];
  for (const [name, c, t, [l, r], joint, y] of ENDS) {
    const ground = (al, u) => hf.getHeight(c[0] + t[0] * al - t[1] * u, c[1] + t[1] * al + t[0] * u);
    for (let u = l + 0.6; u < r - 0.5; u += 0.7) for (const al of [0.6, joint / 2, joint - 0.4]) if (ground(al, u) < y - 0.75) bad.push(`${name}: a hole ${(y - ground(al, u)).toFixed(1)} m deep ${al.toFixed(1)} m into the deck, ${u.toFixed(1)} m across`);
    for (let u = l + 1.4; u < r - 1.3; u += 0.7) if (ground(joint + 2.3, u) > y - 1.4) bad.push(`${name}: ground ${(y - ground(joint + 2.3, u)).toFixed(1)} m under the deck behind the joint, ${u.toFixed(1)} m across`);
  }
  assert.deepEqual(bad, []);
});
