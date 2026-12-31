// Fronts with a hole: from a street one must not look through a missing piece of wall into a hollow house (tools/hollow-fronts.mjs lists them,
// pipeline/buildings/see_through.py closes them). The limit is what is left today: porches, open corners, passages, slits. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { looksIn } from '../tools/hollow-fronts.mjs';

const { places, houses } = await looksIn({ every: 5 });
const worst = [...houses].map(([id, q]) => [id, q.length, q[0]]).sort((a, b) => b[1] - a[1]);

test('houses: from the streets one does not look into hollow blocks (w20: 1,049 looks into 133 houses before)', () => {
  assert.ok(places > 9000, `${places} places`);
  const sum = worst.reduce((s, q) => s + q[1], 0);
  // (which places are looked from shifts with every street that changes: 302 and 308 looks into the very same houses in two builds of w20. w20x: 282, as what stands behind a model no longer counts)
  assert.ok(sum <= 310, `${sum} looks into ${worst.length} houses, the worst ${JSON.stringify(worst.slice(0, 5))}`);
});

test('houses: the fronts that were half missing are whole (Rue William-Haldimand, Rue du Maupas and others: 23 to 118 looks each before)', () => {
  for (const id of [399, 464, 512, 604, 705, 840, 1270]) assert.ok((houses.get(id)?.length ?? 0) <= 6, `house ${id}: ${houses.get(id)?.length} looks, e.g. ${houses.get(id)?.[0]}`);
});
