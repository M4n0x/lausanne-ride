// The fountain of the Olympic Museum on the Quai d'Ouchy (w19, report 108): src/world/shore/olympic.js, olympic-plan.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { pointInRing } from '../src/physics/collision.js';
import { OF, footprint, path } from '../src/world/shore/olympic-plan.js';
import { grooveTexture, letters, spouts } from '../src/world/shore/olympic.js';
import { OLYMPIC, buildAll } from '../src/world/shore/geometry.js';
import { splashes } from '../src/world/shore/layout.js';
import { parseTrees } from '../src/world/trees/format.js';

const file = (f) => readFileSync(new URL(`../public/data/${f}`, import.meta.url)), data = JSON.parse(file('shore/shore.json'));
const { world, heightfield: hf } = await loadWorld(), ground = (x, z) => hf.getHeight(x, z);
const groups = new Map([...buildAll(data, ground)].filter((g) => g?.kit).map((g) => [g.name, g])), near = groups.get('fountain-olympic'), far = groups.get('fountain-olympic-far');
/** Highest surface of a kit over (x, z). */
function top(kit, x, z) {
  let y = -Infinity;
  for (const { pos: P } of Object.values(kit.parts)) for (let i = 0; i < P.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = P.slice(i, i + 9), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
    if (u >= 0 && v >= 0 && u + v <= 1) y = Math.max(y, u * ay + v * by + (1 - u - v) * cy);
  }
  return y;
}

test('fountain of the Olympic Museum: four basins one above the other as in the laser survey', () => {
  const LASER = [[-38, 761.05, 374.93], [-23.2, 761.2, 374.93], [-15, 767.2, 374.92], [-31, 759, 375.5], [-27, 757.95, 375.52], [-21.6, 763, 375.51], [-30, 757.4, 376.5], [-25, 756.55, 376.43], [-17, 763.65, 376.5],
    [-37.7, 758.1, 377.9], [-28, 755.4, 377.92], [-22.5, 755.1, 377.91], [-24, 752.8, 377.97], [-18.5, 753.75, 378.0], [-26, 758.7, 374.73], [-20.3, 762.3, 375.39], [-18.2, 761, 376.43]];   // rims, then water; 2025
  for (const g of [near, far]) for (const [x, z, y] of LASER) assert.ok(Math.abs(top(g.kit, x, z) - y) < 0.15, `${g.name} at ${x}, ${z}: ${top(g.kit, x, z).toFixed(2)}, measured ${y}`);
});

test('fountain of the Olympic Museum: within its budget, a light one from afar, drawn once', () => {
  assert.ok(near.kit.triangles <= 12000 && far.kit.triangles < near.kit.triangles / 3, `${near.kit.triangles}, ${far.kit.triangles}`);
  for (const g of [near, far]) for (const [name, p] of Object.entries(g.kit.parts)) assert.ok([...p.pos, ...p.nrm, ...p.uv].every(Number.isFinite), `${g.name} ${name}`);
  assert.equal(near.reach, far.from); assert.equal(far.from, OLYMPIC.far); assert.deepEqual(near.at, far.at);
  assert.ok(!groups.has(`fountain-${OF.osm}`));
  assert.equal(spouts().length + OF.jets.length, 37);
  assert.ok(far.kit.jets.length === OF.jets.length && near.kit.jets.length > 40 && letters);
  for (const s of spouts()) assert.ok(s.y > s.water + 0.4 && s.y < s.water + 1.1 && pointInRing(s.x + s.nx * 0.7, s.z + s.nz * 0.7, footprint().flat()), `spout at ${s.x}, ${s.z}`);
  // the water runs down the wall: its texture is stone with streaks, the same at both edges
  const t = grooveTexture(true, 64), mean = t.map.reduce((a, v, i) => a + (i % 4 < 3 ? v : 0), 0) / (64 * 64 * 3);
  assert.ok(mean > 170 && mean < 250, `${mean}`);
});

test('fountain of the Olympic Museum: no ground and no tree in its basins, the paving before it level', () => {
  const ring = footprint().flat(), inside = [];
  for (let x = -47; x < -10; x += 0.9) for (let z = 751; z < 769; z += 0.9) if (pointInRing(x, z, ring)) inside.push([x, z]);
  assert.ok(inside.length > 300, `${inside.length}`);
  for (const [x, z] of inside) assert.ok(ground(x, z) < OF.water[0] - 0.05, `ground at ${x.toFixed(1)}, ${z.toFixed(1)}: ${ground(x, z).toFixed(2)}`);
  for (const p of path(OF.low, 1)) { const x = p.x + p.nx * 0.8, z = p.z + p.nz * 0.8, y = ground(x, z); if (p.x > -43 && p.x < -13) assert.ok(y > 374.1 && y < 374.85, `paving at ${x.toFixed(1)}, ${z.toFixed(1)}: ${y.toFixed(2)}`); }   // laser: 374.3 to 374.75
  const b = gunzipSync(file('trees/trees.bin.gz'));
  assert.deepEqual(parseTrees(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)).filter((t) => pointInRing(t.x, t.z, ring)).map((t) => [t.x, t.z]), []);
});

test('fountain of the Olympic Museum: its rim, walls and masts stop the rider, the quay before it is free, it sounds once', () => {
  for (const p of path(OF.low, 1.5)) assert.ok(world.collide(p.x + p.nx * 0.3, p.z + p.nz * 0.3, 0.35, ground(p.x + p.nx * 0.6, p.z + p.nz * 0.6)).hit, `rim at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  for (const p of path(OF.back, 1.5).slice(1, -1)) { const x = p.x + p.nx * 0.4, z = p.z + p.nz * 0.4; assert.ok(world.collide(x, z, 0.35, ground(x, z)).hit, `from the lawn at ${x.toFixed(1)}, ${z.toFixed(1)}`); }
  for (const [x, z] of OF.flags) assert.ok(world.collide(x + 0.2, z, 0.3, ground(x, z)).hit, `mast at ${x}`);
  for (const [x, z] of [[-42, 768], [-37, 766.5], [-30, 764], [-20, 770]]) assert.ok(!world.collide(x, z, 0.35, ground(x, z)).hit, `on the quay at ${x}, ${z}`);
  const S = splashes(data).filter((s) => pointInRing(s.x, s.z, footprint(1).flat()));
  assert.deepEqual(S.map((s) => s.style), [1]);
  // the slope's wall ends at the fountain (NOT_WALLS in pipeline/walls/build.py)
  const inner = path(OF.two, 1.5).filter((p) => p.x > -30 && p.x < -15.5).map((p) => [p.x, p.z]);
  for (const w of JSON.parse(gunzipSync(file('walls/walls.json.gz'))).walls) for (let i = 0; i + 1 < w.p.length; i += 4) for (const [x, z] of inner) assert.ok(Math.hypot(w.p[i] - x, w.p[i + 1] - z) > 1, `wall ${w.id} in the basins at ${w.p[i]}, ${w.p[i + 1]}`);
});
