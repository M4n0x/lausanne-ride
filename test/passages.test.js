// Paths against the drawn buildings (tools/ghost-walls.mjs): nobody rides through a drawn wall, nobody is stopped by one
// that is not there, and the openings that pipeline/buildings/passages.py cut are open. Reads public/data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ghostWalls } from '../tools/ghost-walls.mjs';
import { pointInRing } from '../src/physics/collision.js';

const data = (p) => JSON.parse(fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url), 'utf8'));
const found = await ghostWalls();
const key = (q) => `${q.b}/${q.way}`;

// Known places, building / way: why. Take a line out when its place is mended; do not add one for a street people ride.
const GHOSTS = {
  '974/44613019': 'Passerelle du Grand-Pont: a 5 cm wedge of the house at the bend of the deck',
  '893/375289912': 'Rotillon, upper walkway: ends at a door above the passage of Rue Centrale',
};
const INVISIBLE = {
  '1124/414813179': 'steps down into a sunken entrance, its door 1.5 m further in',
  '1124/1330192747': 'steps down into a sunken entrance, its door 1.5 m further in',
  '569/375442725': 'stair over a terrace of the block, which the survey has as a roof',
  '893/375289903': 'Rotillon, upper walkway: on the roof of the ground floor',
  '893/375289912': 'Rotillon, upper walkway: on the roof of the ground floor',
};

test('passages: no way goes through a drawn wall that does not hold the bike', () => {
  assert.ok(found.ways > 5000, `only ${found.ways} ways looked at`);
  const bad = found.ghost.filter((q) => !GHOSTS[key(q)]);
  assert.deepEqual(bad, [], `${bad.length} ghost walls: open the wall or close the path in pipeline/buildings/passages.json`);
  assert.ok(found.ghost.length <= 2, `${found.ghost.length} ghost walls at the known places`);
});

test('passages: no building collider across a way without a drawn wall', () => {
  const bad = found.invisible.filter((q) => !INVISIBLE[key(q)]);
  assert.deepEqual(bad, [], `${bad.length} invisible walls`);
  assert.ok(found.invisible.length <= 10, `${found.invisible.length} invisible walls at the known places`);
});

test('passages: the openings are open, drawn and to ride', () => {
  const { openings } = data('buildings/openings.json');
  const open = openings.filter((o) => o.do !== 'recess' && o.do !== 'portal');
  assert.ok(open.length >= 40, `${open.length} openings`);
  assert.ok(openings.some((o) => o.do === 'portal' && o.way === 23407008), 'the tunnel mouth under the Montbenon terrace');
  for (const list of [found.ghost, found.shut, found.invisible]) for (const q of list) {
    const o = open.find((p) => p.b === q.b && p.way === q.way && inside(p.p, q.x, q.z));
    assert.ok(!o, `a wall in the opening of way ${q.way} through building ${q.b} at (${q.x}, ${q.z})`);
  }
});

/** Inside the ring and 0.3 m or more from its edge. */
function inside(ring, x, z) {
  if (!pointInRing(x, z, ring)) return false;
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length, ex = ring[j] - ring[i], ez = ring[j + 1] - ring[i + 1];
    const t = Math.max(0, Math.min(1, ((x - ring[i]) * ex + (z - ring[i + 1]) * ez) / (ex * ex + ez * ez || 1e-9)));
    if (Math.hypot(ring[i] + ex * t - x, ring[i + 1] + ez * t - z) < 0.3) return false;
  }
  return true;
}
