// The Pont Saint-Martin, the bridge of the métro m2 under the Pont Bessières (2007; report 155): it stood on two stepped piers 2.4 m beside the real
// ones and had a cornered girder. Measured in three street photographs whose cameras are fitted to the arch above it: they agree to 10 cm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { planStructures, buildStatic } from '../src/world/metro/structures.js';
import { addMetroColliders } from '../src/world/metro/colliders.js';

const data = JSON.parse(readFileSync(new URL('../public/data/metro/metro.json', import.meta.url)));
const hf = await Heightfield.load(), plan = planStructures(data, hf);
const tile = () => [0, 0, 1, 1]; tile.wide = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
const mesh = buildStatic(plan, hf, { entrances: [], stairwells: [], tile }).opaque;

/** v = m along the bridge to the south-east, u = m across it to the south-west, from a point near the first fork. */
const O = [188.23, -780.79], T = [0.68134, 0.73197], R = [-0.73197, 0.68134];
const at = (v, u) => [O[0] + v * T[0] + u * R[0], O[1] + v * T[1] + u * R[1]];
/** Rails' bed at v, the underside at the forks, the middle of the bridge. */
const rail = (v) => { const tr = plan.tracks.m2[0], [x, z] = at(v, 1.48), q = tr.project(x, z); return tr.at(q.s, {}).y; };
const MID = -0.69, FORKS = [-2.43, 29.57];

const tris = [];
for (let i = 0; i < mesh.index.length; i += 3) {
  const p = [0, 1, 2].map((k) => { const j = mesh.index[i + k] * 3; const x = mesh.position[j] - O[0], z = mesh.position[j + 2] - O[1]; return [x * T[0] + z * T[1], mesh.position[j + 1], x * R[0] + z * R[1]]; });
  if (p.every((q) => q[0] > -40 && q[0] < 65 && Math.abs(q[2]) < 12)) tris.push(p);
}
/** First triangle a ray meets, from (v, y, u) along d (both sides count): the way to it, or null. */
function ray(o, d, far = 30) {
  let best = null;
  for (const [a, b, c] of tris) {
    const e1 = b.map((q, i) => q - a[i]), e2 = c.map((q, i) => q - a[i]), h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-9) continue;
    const s = o.map((q, i) => q - a[i]), m = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (m < 0 || m > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], n = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (n < 0 || m + n > 1) continue;
    const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (t > 1e-6 && t < far && (best === null || t < best)) best = t;
  }
  return best;
}
const near = (a, b, tol, what) => assert.ok(a !== null && Math.abs(a - b) < tol, `${what}: ${a?.toFixed(2)}, measured ${b}`);

test('two forks of 79 cm carry it, 24 and 56 m from its north-west end, 2.48 m wide at the foot', () => {
  for (const f of FORKS) {
    const y = rail(f) - 6;
    near(f + 8 - ray([f + 8, y, MID + 0.8], [-1, 0, 0]), f + 0.395, 0.08, `front of the fork at ${f}`);
    near(f - 8 + ray([f - 8, y, MID + 0.8], [1, 0, 0]), f - 0.395, 0.08, `back of the fork at ${f}`);
    for (const s of [-1, 1]) near(8 - ray([f, y, MID + 8 * s], [0, 0, -s]), 1.24, 0.06, `half as wide at ${f}, side ${s}`);
  }
});

test('its arms curve out under the girder: as wide as measured at every height', () => {
  for (const f of FORKS) for (const [h, half] of [[0.1, 2.44], [0.5, 2.19], [1, 1.86], [1.5, 1.62], [2, 1.5], [2.8, 1.36], [4.1, 1.24]]) for (const s of [-1, 1])
    near(8 - ray([f, rail(f) - 1.65 - h, MID + 8 * s], [0, 0, -s]), half, 0.07, `${h} m under the girder, side ${s}`);
});

test('one looks through between the arms, and under the opening a web lies 27 cm behind their faces down to the ground', () => {
  for (const f of FORKS) {
    const top = rail(f) - 1.65, through = (u, h) => ray([f + 3, top - h, MID + u], [-1, 0, 0], 6);
    for (const [u, h] of [[0, 0.3], [0, 1.2], [0.7, 0.8], [-0.7, 0.8], [1.1, 0.3], [-1.1, 0.3]]) assert.equal(through(u, h), null, `open at ${u}, ${h} m under the girder`);
    const face = through(0.8, 6);
    for (const [u, h] of [[1.6, 0.5], [-1.6, 0.5], [1.1, 1.5], [-1.1, 1.5], [0.6, 5], [-0.6, 5]]) near(through(u, h), face, 0.01, `arm at ${u}, ${h} m under the girder`);
    for (const [u, h] of [[0, 1.5], [0.4, 1.4], [-0.4, 1.4], [0, 3], [0.2, 5], [-0.2, 5]]) near(through(u, h) - face, 0.27, 0.02, `web at ${u}, ${h} m under the girder`);
  }
});

test('the girder is a smooth trough: 1.65 m deep over the forks, 1.2 m between them, its sides slope up to a thin edge', () => {
  for (const f of FORKS) for (const [d, deep] of [[0.6, 1.63], [3, 1.49], [5, 1.37], [10, 1.22], [16, 1.2]]) for (const s of f < 0 ? [1] : [-1]) {
    const v = f + s * d, y = rail(v) - 6;
    for (const u of [MID, MID - 1.8, MID + 1.8]) near(y + ray([v, y, u], [0, 1, 0]) - rail(v), -deep, 0.06, `underside ${d} m from the fork, ${u}`);
    for (const [u, w] of [[3.4, 4], [-4.7, -5.3]]) near(y + ray([v, y, u], [0, 1, 0]) - rail(v), -0.35 - 0.605 * Math.abs(w - u), 0.07, `slope ${d} m from the fork, ${u}`);
  }
});

test('its edges: 1.05 m high, 4.0 m to the south-west and 5.3 m to the north-east; on them a mesh with a handrail 1.22 m up', () => {
  for (const v of [-12.3, 5.2, 14.1, 40.4]) for (const [u, s] of [[4, 1], [-5.3, -1]]) {
    const y = rail(v), out = (h) => { const t = ray([v, y + h, u + 6 * s], [0, 0, -s], 6.6); return t === null ? null : u + (6 - t) * s; };
    for (const h of [-0.3, 0, 0.3, 0.65]) near(out(h), u, 0.08, `edge at ${v}, ${h} m over the rails' bed`);
    assert.equal(ray([v, y + 1.65, u + 6 * s], [0, 0, -s], 6.6), null, `between mesh and handrail at ${v}`);
    const rails = tris.flat().filter((p) => Math.abs(p[2] - u) < 0.4 && Math.abs(p[0] - v) < 3 && p[1] > y + 0.75).map((p) => p[1] - rail(p[0]));
    near(Math.max(...rails), 0.7 + 1.22 + 0.02, 0.04, `handrail at ${v}`);
  }
});

test('nobody rides through a fork, and beside it the car park is free', () => {
  const world = new CollisionWorld(hf); addMetroColliders(world, data, hf);
  for (const f of FORKS) {
    for (const [v, u] of [[f + 0.55, -1], [f + 0.55, 0], [f + 0.55, 1], [f - 0.55, 0], [f, 1.4], [f, -1.4]]) { const [x, z] = at(v, MID + u), hit = world.collide(x, z, 0.3, hf.getHeight(x, z), {}); assert.ok(hit?.hit, `stopped at ${v.toFixed(1)}, ${u}`); }
    for (const [v, u] of [[f + 1.2, 0], [f - 1.2, 0], [f, 2], [f, -2]]) { const [x, z] = at(v, MID + u), hit = world.collide(x, z, 0.3, hf.getHeight(x, z), {}); assert.ok(!hit?.hit, `free at ${v.toFixed(1)}, ${u}: ${hit?.id}`); }
  }
});
