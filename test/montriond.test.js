// The painted stage on the hill of Montriond (w19, report 112): the shell stands as in the 2025 laser survey, the survey's own roof is gone, one can ride up its steps onto the stage and not through the shell.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { buildMontriond, dmFrame, face, DM } from '../src/world/hero-palud/montriond.js';

const F = dmFrame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
const make = (lod) => { const B = new Builder(); buildMontriond(B, { lod }); return B; };
const top = (B, u, c) => { let best = -Infinity; for (const { pos: P } of Object.values(B.parts)) for (let i = 0; i < P.length; i += 9) { const q = [0, 3, 6].map((k) => F.inv([P[i + k], P[i + k + 1], P[i + k + 2]])), [a, b, d] = q.map((v) => [v[0] - u, v[2] - c]), x = b[0] * d[1] - d[0] * b[1], y = d[0] * a[1] - a[0] * d[1], z = a[0] * b[1] - b[0] * a[1]; if (Math.abs(x + y + z) < 1e-9 || !((x >= 0 && y >= 0 && z >= 0) || (x <= 0 && y <= 0 && z <= 0))) continue; best = Math.max(best, (x * q[0][1] + y * q[1][1] + z * q[2][1]) / (x + y + z)); } return best; };
// [u, c, height] of the shell, read from the survey once
const LASER = [[-1, -1.5, 453.14], [-1, -3.5, 452.66], [-1, -4.6, 451.73], [-1, 0.5, 453.26], [-1, 1.7, 453.56], [-4, -1.5, 452.45], [2, -1.5, 452.59], [-5.2, -1.5, 451.44], [3, -1.5, 451.88], [-4, -3.2, 452.05], [2, -3.2, 452.08], [-3.6, 0.8, 452.91], [1.6, 0.8, 452.91], [-1, -5.2, 450.88]];

test('the shell follows the laser survey, near and far, within its budget', () => {
  for (const [lod, max] of [['near', 8000], ['far', 600]]) {
    const B = make(lod); assert.ok(B.triangles <= max, `${lod} ${B.triangles}`); for (const p of Object.values(B.parts)) assert.ok(p.pos.every(Number.isFinite) && p.nrm.every(Number.isFinite));
    const e = LASER.map(([u, c, y]) => [Math.abs(top(B, u, c) - y), u, c]).sort((a, b) => a[0] - b[0]); assert.ok(e[7][0] < 0.2, `${lod}: median ${e[7]}`); assert.ok(e.at(-1)[0] < 0.5, `${lod}: worst ${e.at(-1)}`);
  }
  assert.ok(face(DM.mid, DM.stage + 1) < -5 && face(DM.mid + 5.6, DM.stage + 3) === null);
});

test('stage: up the steps on both sides, the block and the shell stop the rider, the survey roof is taken away', async () => {
  const data = await assets.loadJSON('hero-palud/palud.json'); assert.equal(data.montriond.hide.length, 1);
  const hf = await Heightfield.load(), world = new CollisionWorld(hf); await (await import('../src/world/hero-palud/colliders.js')).registerColliders(world, { assets, heightfield: hf, config: {} });
  for (const u of [-5.2, 3.3]) { let y = hf.getHeight(...at(u, 2.6)), last = y; for (let c = 2.4; c > -2; c -= 0.1) { const [x, z] = at(u, c), g = world.groundAt(x, z, y + 0.4).y; assert.ok(Math.abs(g - last) < 0.2, `step of ${(g - last).toFixed(2)} at ${u}, ${c.toFixed(1)}`); assert.equal(world.collide(x, z, 0.3, g).hit, false, `blocked at ${u}, ${c.toFixed(1)}`); y = last = g; } assert.ok(Math.abs(y - DM.stage) < 0.05, `stage ${y}`); }
  for (const [u, c] of [[-1, -5.8], [-6.5, -1.5], [4.5, -1.5], [-1, 1.1]]) assert.ok(world.collide(...at(u, c), 0.3, hf.getHeight(...at(u, c))).hit, `open at ${u}, ${c}`);
});
