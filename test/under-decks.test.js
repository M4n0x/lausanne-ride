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
