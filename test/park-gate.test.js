// The gate of the Parc de Mon-Repos at the corner of the Rue Belle-Fontaine (w20, report 139: "the entry of the port is not great, re-work with real pictures"): four pillars of
// stone, a fence with gilded tips, two leaves that stand open, behind it a court of setts with a pattern of white stones and a fountain in the wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { parseProps } from '../src/world/props/format.js';
import { parkPoint, parkSolids, PARK } from '../src/world/props/parks.js';
import { GATES, MON_REPOS as M } from '../src/world/props/gates.js';
import { buildModel } from '../src/world/props/geometry.js';
import { paintLine } from '../src/world/roads/markings.js';

const file = (f) => fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)), raw = JSON.parse(file('props/props.json')), data = parseProps(raw);
const { world, heightfield: hf } = await loadWorld();
const gate = data.park.find((p) => p.kind === 'gateMonRepos'), basin = data.park.find((p) => p.kind === 'nicheFountain');
const at = (u, v) => parkPoint(gate, u, v), local = (x, z) => { const o = at(0, 0), a = at(1, 0), b = at(0, 1); return [(x - o[0]) * (a[0] - o[0]) + (z - o[1]) * (a[1] - o[1]), (x - o[0]) * (b[0] - o[0]) + (z - o[1]) * (b[1] - o[1])]; };

test('the gate of Mon-Repos: pillars where the laser of 2025 has them, as high as there', () => {
  assert.ok(gate && basin, 'gate and fountain are among the things of the parks');
  // [x, z, top]: middle of the points of each cap (22 to 44 points between 504.7 and 505 m)
  const seen = [[552.56, -520.98, 504.78], [548.69, -523.42, 504.82], [541.4, -527.94, 504.79], [537.64, -530.17, 504.79]], foot = hf.getHeight(gate.x, gate.z);      // (it stands level on the ground under its origin)
  M.pillars.forEach((u, i) => {
    const [x, z] = at(u, 0), d = Math.hypot(x - seen[i][0], z - seen[i][1]);
    assert.ok(d < 0.25, `pillar ${i}: ${d.toFixed(2)} m off`);
    assert.ok(Math.abs(foot + M.high - seen[i][2]) < 0.15, `pillar ${i}: top at ${(foot + M.high).toFixed(2)} for ${seen[i][2]}`);
    for (const v of [-0.6, 0.6]) assert.ok(Math.abs(hf.getHeight(...at(u, v)) - foot) < 0.3, `pillar ${i}: the ground at its foot ${(hf.getHeight(...at(u, v)) - foot).toFixed(2)}`);
  });
});

test('the gate of Mon-Repos: one rides in and out between its leaves, the wings beside it are shut', () => {
  for (const [v0, v1] of [[-7, 7], [7, -6]]) for (const u of [-0.7, 0, 0.7]) {
    const [x, z] = at(u, v0), [x1, z1] = at(u, v1), s = createBikeState({ x, z, y: hf.getHeight(x, z), heading: Math.atan2(x1 - x, -(z1 - z)) }, world);
    let v = v0;
    for (let i = 0; i < 120 * 20 && (v1 > v0 ? v < v1 : v > v1); i++) { stepBike(s, { throttle: 1, steer: 0, brake: 0, boost: false }, 1 / 120, world); v = local(s.x, s.z)[1]; }
    assert.ok(v1 > v0 ? v >= v1 : v <= v1, `from ${v0} m, ${u} m beside the middle: stopped at ${v.toFixed(1)} m by ${s.lastHit?.id}`);
  }
  for (const u of [-7, -5.5, -3, 3, 5.5, 7]) {
    const [x, z] = at(u, -2), [x1, z1] = at(u, 0), y = hf.getHeight(x, z), h = world.raycast(x, z, (x1 - x) / 2, (z1 - z) / 2, 3, y);
    assert.ok(h && Math.abs(h.dist - 2) < 0.6, `${u} m beside the middle: nothing there (${h?.dist})`);
  }
});

test('the gate of Mon-Repos: what the map had there before is gone (its fence, a round basin), no railing on the low walls under the bushes', () => {
  for (const f of raw.fences) for (let i = 1; i + 3 < f.length; i += 2) for (let k = 0; k <= 4; k++) {
    const x = (f[i] + ((f[i + 2] - f[i]) * k) / 4) / 10, z = (f[i + 1] + ((f[i + 3] - f[i + 1]) * k) / 4) / 10, [u, v] = local(x, z);
    assert.ok(!(Math.abs(u) < 14 && Math.abs(v) < 1.4), `a fence of kind ${f[0]} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
  for (let i = 0; i < raw.fountains.length; i += 4) assert.ok(Math.hypot(raw.fountains[i] / 10 - basin.x, raw.fountains[i + 1] / 10 - basin.z) > 4, 'a second basin at the wall');
});

test('the court of Mon-Repos: rows of white stones shorter than 0.3 m are laid too', () => {
  const lines = JSON.parse(gunzipSync(file('roads/markings.json.gz'))).lines.filter((l) => l[4] === 330256800);
  assert.ok(lines.length >= 11, `${lines.length} rows`);
  for (const l of lines) for (let i = 5; i < l.length; i += 2) { const [u, v] = local(l[i], l[i + 1]); assert.ok(Math.abs(u) < 7 && v > 0.5 && v < 13, `a row at ${u.toFixed(1)}, ${v.toFixed(1)}`); }
  let n = 0;
  const geo = new Proxy({}, { get: () => (...a) => { n++; return a.length; }, set: () => true }), flat = { getHeight: () => 0, getNormal: (x, z, o = {}) => Object.assign(o, { x: 0, y: 1, z: 0 }) };
  const count = (dash, gap, mask) => paintLine(geo, flat, [0, 0, 3.2, 0], 0.12, dash, gap, null, 6, null, mask);
  assert.ok(count(0.24, 0.08, { hit: () => false }) >= 10, 'whole short pieces');
  const some = count(0.24, 0.08, { hit: (x) => x > 1 }); assert.ok(some >= 2 && some <= 4, `${some}: those under a zebra or a sign are not`);
  assert.ok(n > 0);
});

test('gates: near and far model within their limits', () => {
  let near = 0, far = 0;
  for (const k of Object.keys(GATES)) { const [h, l] = [true, false].map((hi) => buildModel(k, hi).attributes.position.count / 3); near += h; far += l; assert.ok(l < 0.6 * h, `${k}: ${h}, ${l}`); assert.ok(PARK[k].big, `${k} throws a shadow`); }
  assert.ok(near < 4700 && far < 1600, `${near} triangles, from afar ${far}`);
  assert.ok(parkSolids(gate).length >= 10);
});
