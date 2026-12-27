// Tour Edipresse, Avenue de la Gare 33 (w19, report 124, src/world/hero-palud/edipresse.js): storeys and fields as on the photos, heights as in the 2025 laser, no gap over the ground,
// the ground under the first floor and the drive open, everything else solid. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { panes } from '../src/world/hero-palud/glass.js';
import { flattenFar } from '../src/world/hero-palud/index.js';
import { ED, edFrame, edBand, edTextFits, buildEdipresse } from '../src/world/hero-palud/edipresse.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf), F = edFrame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
for (const m of ['buildings', 'hero-palud', 'walls']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const make = (lod) => { const B = new Builder(); buildEdipresse(B, { lod }); return B; }, near = make('near'), far = make('far');
/** Vertices of a part in the frame of the house, with the normal of their triangle: [u, y, c, nu, nc] */
const verts = (P) => Array.from({ length: P.pos.length / 3 }, (_, i) => { const p = F.inv(P.pos.slice(3 * i, 3 * i + 3)), n = P.nrm.slice(3 * i, 3 * i + 3); return [...p, n[0] * F.t[0] + n[2] * F.t[1], n[0] * F.n[0] + n[2] * F.n[1]]; });

test('eleven storeys of glass, 8 fields on the short fronts and 16 on the long ones, the top row with its crossbar', () => {
  const G = near.parts.glass, V = verts(G), w = panes(G), fronts = { avenue: [(v) => v[4] > 0.9 && v[2] > -0.2, 8, 0], west: [(v) => v[3] > 0.9 && Math.abs(v[0] - ED.W) < 0.2, 16, 2], back: [(v) => v[4] < -0.9 && v[2] < -ED.D + 0.2, 8, 0], east: [(v) => v[3] < -0.9 && Math.abs(v[0]) < 0.2, 16, 2] };
  for (const [name, [on, n, axis]] of Object.entries(fronts)) {
    const rows = new Map();
    V.forEach((v, i) => { if (v[1] < ED.soffit || !on(v)) return; const foot = (v[1] - w.pane[4 * i + 1]).toFixed(2), mid = v[axis]; if (!rows.has(foot)) rows.set(foot, new Set()); rows.get(foot).add(Math.floor((axis ? -mid : mid) / ED.grid + 1e-6)); });
    const feet = [...rows.keys()].map(Number).sort((a, b) => a - b); assert.equal(feet.length, ED.floors + 1, `${name}: rows of panes, the top one in two parts`);
    for (const s of rows.values()) assert.equal(s.size, n, `${name}: fields`);
    for (let k = 0; k < ED.floors; k++) assert.ok(Math.abs(feet[k] - edBand(k) - ED.band) < 0.02);
  }
  assert.ok(Math.abs(ED.W / 8 - ED.grid) < 0.01 && Math.abs(ED.D / 16 - ED.grid) < 0.01);
  // laser 2025: upper edges of the white bands
  for (const [k, y] of [[1, 474.7], [4, 483.9], [7, 493.0], [10, 502.2]]) assert.ok(Math.abs(edBand(k) + ED.band - y) < 0.2, `band ${k}`);
});

test('four columns stand out on each long side and go down past the lobby; the short fronts are flat', () => {
  for (const B of [near, far]) {
    const V = verts(B.parts.stone).filter((v) => v[1] > ED.soffit + 1 && v[1] < 500 || v[1] > ED.top - 0.2 && v[1] < ED.top + 0.1);
    for (const s of [-1, 1]) { const out = V.filter((v) => (s < 0 ? -v[0] : v[0] - ED.W) > 0.4), c = new Set(out.map((v) => Math.round((-v[2] - 2.9) / 5.8))); assert.deepEqual([...c].sort(), [0, 1, 2, 3]); }
    assert.ok(Math.max(...V.map((v) => v[2])) < 0.1 && Math.min(...V.map((v) => v[2])) > -ED.D - 0.1);
  }
  assert.deepEqual(ED.columns.map((c) => Math.round(c / ED.grid)), [2, 6, 10, 14]);
});

test('no gap between house and ground, and the far model has the outline of the near one', () => {
  const low = (B, [a, b, c, d]) => Math.min(...verts(B.parts.stone).filter((v) => v[0] > a && v[0] < b && v[2] > c && v[2] < d).map((v) => v[1]));
  for (const B of [near, far]) for (const [u0, u1, c0, c1] of [[-0.1, 11.7, -3.2, 0.1], [-0.1, 11.7, -23.3, -8.4], [ED.west.r[0] - 0.1, ED.west.r[1] + 0.1, ED.west.r[2] - 0.1, ED.west.r[3] + 0.1], [ED.east.r[0] - 0.1, ED.east.r[1] + 0.1, ED.east.r[2] - 0.1, ED.east.r[3] + 0.1]]) {
    const y = low(B, [u0, u1, c0, c1]); for (let u = u0; u <= u1; u += 1) for (const c of [c0 - 0.4, c1 + 0.4]) { const [x, z] = at(u, c); assert.ok(y < hf.getHeight(x, z) + 0.05, `foot ${y} over the ground ${hf.getHeight(x, z).toFixed(1)} at ${u.toFixed(0)}, ${c}`); }
  }
  const span = (B) => [0, 1, 2].flatMap((k) => { const v = Object.values(B.parts).flatMap(verts).filter((p) => p[1] < 509.7).map((p) => p[k]); return [v.reduce((m, x) => Math.min(m, x)), v.reduce((m, x) => Math.max(m, x))]; }), a = span(near), b = span(far);
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.35, `outline ${i}: ${v} ${b[i]}`));
  assert.ok(near.triangles < 45_000); assert.ok(far.triangles < 4000); assert.ok(edTextFits());
});

test('from far the grid is drawn by the shader: one quad for ten storeys of a front', () => {
  const B = flattenFar(make('far')), P = B.parts.stone; let n = 0; for (let i = 0; i < P.pat.length; i += 3) if (P.pat[i] === 18) n++;
  assert.equal(n, 4 * 2 * 2); assert.deepEqual(Object.keys(B.parts).filter((k) => B.parts[k].pos.length), ['stone']);
});

test('the forecourt goes on under the first floor, the drive passes under the lobby, nobody rides through the walls', () => {
  const free = (u, c, y) => { const [x, z] = at(u, c); return !world.collide(x, z, 0.35, y).hit && !world.insideSolid(x, z, y); };
  for (const u of [2, 5.8, 9.6]) { const [x, z] = at(u, -1.2); assert.ok(Math.abs(world.groundAt(x, z, 463.3).y - ED.lobby.floor) < 0.06, `floor at ${u}`); assert.ok(free(u, -1.2, 463), `under the first floor at ${u}`); }
  for (let u = -1.5; u <= 13; u += 0.5) { const [x, z] = at(u, -5.8), y = world.groundAt(x, z, 459).y; assert.ok(Math.abs(y - ED.drive.y) < 0.25, `drive at ${u}: ${y}`); assert.ok(free(u, -5.8, y), `drive at ${u}`); }
  const solid = (u, c, y) => { const [x, z] = at(u, c); return world.insideSolid(x, z, y); };
  for (const [u, c, y] of [[5.8, -5, 463.2], [5.8, -15, 463.2], [20, -12, 460], [-5, -14, 460], [5.8, -1.5, 460], [5.8, -12, 459], [ED.pillar.u, ED.pillar.c, 462.6]]) assert.ok(solid(u, c, y), `solid at ${u}, ${c}, ${y}`);
  for (const c of ED.columns.slice(0, 2)) for (const u of [-0.2, ED.W + 0.2]) assert.ok(solid(u, -c, 462.6), `column at ${u}, ${-c}`);
});

test('the forecourt is a level deck with a plinth before the entrance (laser 2025: 462.5 and 463.0), open to the east, with a railing to the avenue', () => {
  const y = (u, c) => { const [x, z] = at(u, c); return world.groundAt(x, z, 463.4).y; }, C = ED.court, [p, q] = C.edge;
  for (const [u, c] of [[1, 5], [4, 4.5], [8, 3.2], [12.5, 0], [13.5, -1.5]]) assert.ok(Math.abs(y(u, c) - 462.5) < 0.12, `deck at ${u}, ${c}: ${y(u, c)}`);
  for (const [u, c] of [[-3, 1.2], [2, 1.2], [7, 1.2]]) assert.ok(Math.abs(y(u, c) - 463) < 0.12, `plinth at ${u}, ${c}: ${y(u, c)}`);
  for (const k of [0.1, 0.5, 0.9]) assert.ok(world.collide(...at(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k), 0.35, C.y).hit, `railing at ${k}`);
  for (let u = -8; u <= 2; u += 0.5) assert.ok(!world.collide(...at(u, 5.2), 0.35, y(u, 5.2)).hit, `way on to the deck at ${u}`);
});
