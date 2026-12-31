// The start of the Passerelle du Grand-Pont beside the shop on the bridge (w20, report 156): the walkway leaves the pavement of the Grand-Pont level with it and
// runs in the open between the shop's wall and a parapet. The survey has the house right across it. Model: src/world/hero-palud/grandpont1.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { drawnTriangles } from '../tools/ghost-walls.mjs';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { GP, deckAt as deck, gpFrame, buildGrandpont1 } from '../src/world/hero-palud/grandpont1.js';
import assets from '../src/core/assets.js';
import * as R from '../src/world/roads/build.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url), 'utf8'));
const { world, heightfield: hf } = await loadWorld(), house = await drawnTriangles(GP.house), F = gpFrame(), B = new Builder(); buildGrandpont1(B);
const own = Object.values(B.parts).flatMap(({ pos }) => { const T = []; for (let i = 0; i < pos.length; i += 9) T.push(pos.slice(i, i + 9)); return T; });
const at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; }, uv = (x, z) => { const q = F.inv([x, 0, z]); return [q[0], q[2]]; };

/** m from `a` in the direction `d` to the first of the triangles, or Infinity */
function ray(a, d, list) {
  let best = Infinity;
  for (const T of list) {
    const e = [T[3] - T[0], T[4] - T[1], T[5] - T[2]], f = [T[6] - T[0], T[7] - T[1], T[8] - T[2]], h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]];
    const det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(det) < 1e-9) continue;
    const s = [a[0] - T[0], a[1] - T[1], a[2] - T[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < -1e-6 || u > 1 + 1e-6) continue;
    const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const t = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det; if (t > 1e-4 && t < best) best = t;
  }
  return best;
}
const north = [F.n[0], 0, F.n[1]], south = north.map((v) => -v), along = [F.t[0], 0, F.t[1]];

test('the walkway beside the shop is open to the sky, and nothing of the house stands in it or before it', () => {
  for (let u = 0; u <= 12.5; u += 0.5) for (const v of [-3.6, -2.4, -1.4]) {
    const [x, z] = at(u, v);
    assert.ok(ray([x, deck(u) + 0.1, z], [0, 1, 0], house) === Infinity, `a roof of the house over the walkway at ${u}, ${v}`);
    assert.ok(ray([x, deck(u) + 1.7, z], north, house) > 12, `a wall of the house beside the walkway at ${u}, ${v}: ${ray([x, deck(u) + 1.7, z], north, house).toFixed(1)} m`);
  }
  // from the pavement of the Grand-Pont one looks along it
  for (const v of [-3.4, -2.4, -1.4]) { const [x, z] = at(-1.5, v), d = ray([x, 494.2, z], along, [...house, ...own]); assert.ok(d > 15, `${d.toFixed(1)} m of sight at ${v}`); }
});

test('the shop has a wall and a roof on that side: no look into the hollow house', () => {
  for (let u = 0.25; u <= 12.8; u += 0.4) for (const h of [0.15, 0.9, 1.8, 2.3]) {
    const [x, z] = at(u, -2.4), d = ray([x, deck(u) + h, z], south, own);
    assert.ok(d > 1.6 && d < 2.3, `${h} m over the walkway at ${u.toFixed(1)}: the wall ${d.toFixed(2)} m away`);
  }
  for (let k = 0.01; k < 1; k += 0.033) for (const y of [493, 494, 495, 495.6]) {        // the front to the street, from the pavement
    const u = -3.0 + 3.05 * k, v = -22.7 + 18.28 * k, [x, z] = at(u - 1.6, v), d = ray([x, y, z], along, own); assert.ok(d < 2, `the front to the street at ${v.toFixed(1)}, ${y}: ${d.toFixed(2)} m away`);
  }
  for (const [u, v] of [[0.5, -3.9], [6, -3.9], [12, -3.9], [-1.5, -8], [-3, -14], [-4.5, -22]]) {        // eaves, from below
    const [x, z] = at(u, v), d = ray([x, 494, z], [0, 1, 0], [...own, ...house]); assert.ok(d > 0.9 && d < 1.9, `eaves over ${u}, ${v}: ${d.toFixed(2)}`);
  }
});

test('the pavement of the Grand-Pont goes on level into the walkway: no edge of its slab over it, no gap', async () => {
  const [roads, render, bridges, packed, area] = await Promise.all([assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/markings.json.gz'), assets.loadBinary('roads/areas.bin.gz')]);
  const built = await R.buildRoads({ roads, render, bridges, areaData: R.decodeAreas(area), hf, markings: JSON.parse(new TextDecoder().decode(packed)) }), T = [];
  for (const g of ['asphalt', 'sidewalk', 'slabs', 'pavers', 'structure']) { const { position: P, index: I } = built.geos[g].arrays(); for (let k = 0; k < I.length; k += 3) { const t = [0, 1, 2].flatMap((q) => [P[3 * I[k + q]], P[3 * I[k + q] + 1], P[3 * I[k + q] + 2]]); if (Math.hypot(t[0] - F.o[0], t[2] - F.o[1]) < 40) T.push(t); } }
  for (let u = -2.6; u <= 13; u += 0.4) for (const c of [-3.7, -2.4, -1.1]) {
    const [x, z] = at(u, c), y = deck(u) + 1.5 - ray([x, deck(u) + 1.5, z], [0, -1, 0], T);
    assert.ok(Math.abs(y - deck(u)) < 0.07, `at ${u.toFixed(1)}, ${c}: the ground drawn at ${y.toFixed(2)}, the laser ${deck(u).toFixed(2)}`);
  }
});

test('one rides from the pavement along the shop without a step; the parapet and the wall hold one', () => {
  const go = (from, to, t, throttle = 0.5) => {
    const [x, z] = at(...from), [x1, z1] = at(...to), b = createBikeState({ x, z, y: world.groundAt(x, z, 493).y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world), out = [];
    for (let i = 0; i < t * 120; i++) { stepBike(b, { throttle, steer: 0, brake: 0, boost: false }, 1 / 120, world); out.push([...uv(b.x, b.z), b.y]); }
    return out;
  };
  const P = go([-2, -2.4], [12, -2.4], 8), end = P.at(-1);
  assert.ok(end[0] > 11, `came as far as ${end[0].toFixed(1)}`);
  for (let i = 1; i < P.length; i++) assert.ok(Math.abs(P[i][2] - P[i - 1][2]) < 0.04, `a step at ${P[i][0].toFixed(1)}`);
  for (const u of [3, 6, 9, 12]) {
    assert.ok(Math.max(...go([u, -2.4], [u, 3], 3).map((p) => p[1])) < GP.parapet.c[0], `through the parapet at ${u}`);
    const near = Math.min(...go([u, -2.4], [u, -8], 3).map((p) => p[1])); assert.ok(near > GP.wall && near < GP.wall + 0.9, `the shop's wall at ${u} stops one at ${near.toFixed(2)}, it stands at ${GP.wall}`);
  }
});

test('no lettering hangs in the opening', () => {
  const near = read('signs/shopfronts.json'), list = near.shopfronts ?? near.fronts ?? near.items ?? Object.values(near).find(Array.isArray);
  assert.deepEqual(list.filter((s) => { const [u, c] = uv((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); return s.building === GP.house && u < 14 && c > -4.3; }).map((s) => s.name), []);
});
