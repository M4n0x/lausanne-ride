// The lookout on the Crêt de Montriond (w19, user report 136 "fences missing"): 120 m of low wall round its gravel with a railing on it, up to the dome. Before, the gravel ran down the hill.
// The line was read from the laser survey of 2025 once and is written down here every few metres.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders } from '../src/world/props/colliders.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf);
await registerColliders(world, { assets, heightfield: hf, config: {} });
// x, z on the edge; the ground on the slope below it; the gravel above
const EDGE = [[-781.31, -6.21, 446.5, 447.1], [-783.86, 0.74, 446.2, 447.1], [-782.06, 7.98, 446.0, 447.1], [-777.93, 12.29, 446.0, 447.1], [-772.57, 15.08, 446.1, 447.1], [-768.1, 15.63, 446.1, 447.1], [-762.23, 14.5, 446.3, 447.1],
  [-757.3, 11.14, 446.3, 447.1], [-753.32, 4.79, 446.2, 447.1], [-751.19, -3.99, 446.2, 447.1], [-749.06, -12.69, 446.3, 447.2], [-746.87, -21.44, 446.3, 447.3], [-744.9, -31.76, 446.2, 447.3], [-743.49, -37.57, 446.3, 447.3]];
const out = EDGE.map(([x, z], i) => { // away from the gravel: square to the line through the neighbours
  const a = EDGE[Math.max(0, i - 1)], b = EDGE[Math.min(EDGE.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); return [-dz / L, dx / L];
});

test('lookout of Montriond: the ground steps down at the wall where the laser has it', () => {
  const wrong = [];
  EDGE.forEach(([x, z, low, high], i) => {
    const [ox, oz] = out[i], below = hf.getHeight(x + ox * 0.6, z + oz * 0.6), above = hf.getHeight(x - ox * 0.6, z - oz * 0.6);
    if (Math.abs(below - low) > 0.25 || Math.abs(above - high) > 0.15) wrong.push([x, z, +below.toFixed(2), low, +above.toFixed(2), high]);
  });
  assert.deepEqual(wrong, []);
});

test('lookout of Montriond: a railing all along the edge holds the rider, never in the middle of the gravel', () => {
  const open = [], far = [];
  EDGE.forEach(([x, z, , high], i) => {
    const [ox, oz] = out[i], h = world.raycast(x - ox * 1.6, z - oz * 1.6, ox, oz, 2.2, high + 0.05); // from 1.6 m inside the edge outwards
    if (!h) open.push([x, z]); else if (h.dist < 1.1 || h.dist > 1.75) far.push([x, z, +h.dist.toFixed(2), h.kind]);
  });
  assert.deepEqual(open, []); assert.deepEqual(far, []);
});
