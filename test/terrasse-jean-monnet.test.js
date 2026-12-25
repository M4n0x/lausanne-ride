// Terrasse Jean-Monnet at Bel-Air (w19): an open square level with the pavement, as the laser points of 2025 show it (pipeline/hero-flon/jean_monnet.py).
// Ridden with the real bicycle among all colliders. Data: public/data (committed). Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { parseTrees } from '../src/world/trees/format.js';
import { Kit, inside } from '../src/world/hero-flon/kit.js';
import { MATS } from '../src/world/hero-flon/layout.js';
import { buildTerrace, terraceHeight, escalator } from '../src/world/hero-flon/terrace.js';

const read = (p) => fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url));
const d = JSON.parse(read('hero-flon/flon.json')).terrace;
let world, hf;
before(async () => { ({ world, heightfield: hf } = await loadWorld()); });

/** Rides along a line of points [x, z], steering at a point 2 m ahead. Returns { left: m to the end, state, ys: heights on the way }. */
function ride(P, seconds = 60) {
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum.at(-1), at = (s) => { let i = 1; while (i < P.length - 1 && cum[i] < s) i++; const f = Math.min(1, (s - cum[i - 1]) / (cum[i] - cum[i - 1])); return [0, 1].map((k) => P[i - 1][k] + f * (P[i][k] - P[i - 1][k])); };
  const a = at(0), b = at(2), st = createBikeState({ x: a[0], z: a[1], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }, world), ys = [];
  let s = 0;
  for (let t = 0; t < seconds && L - s > 1; t += STEP) {
    for (let q = s + 0.5; q > s && q <= L; q += 0.5) { const p = at(q), o = at(s); if (Math.hypot(p[0] - st.x, p[1] - st.z) < Math.hypot(o[0] - st.x, o[1] - st.z)) s = q; else break; }
    const to = at(Math.min(L, s + 2)), want = Math.atan2(to[0] - st.x, -(to[1] - st.z)), e = Math.atan2(Math.sin(want - st.heading), Math.cos(want - st.heading));
    stepBike(st, { throttle: st.speed < 3.5 ? 1 : 0, brake: st.speed > 4.5 ? 1 : 0, steer: Math.max(-1, Math.min(1, 2.5 * e)) }, STEP, world);
    ys.push(st.y);
  }
  return { left: L - s, state: st, ys };
}

// from the pavement of Bel-Air over the open edge, along the south railing to the east end
const ALONG = [[-346, -871], [-341.5, -862], [-346, -856], [-347.5, -838], [-338, -832], [-333.8, -829.2], [-327.7, -825.9], [-316, -819.2], [-312.4, -816], [-300.5, -806.6], [-291.5, -800]];   // (midway between beds and railing)
test('from the pavement of Bel-Air onto the terrace, along it, and back', () => {
  for (const [name, P] of [['on', ALONG], ['back', [...ALONG].reverse()]]) {
    const r = ride(P);
    assert.ok(r.left < 2, `${name}: ${r.left.toFixed(1)} m short of the end, at ${r.state.x.toFixed(1)}, ${r.state.z.toFixed(1)}`);
    assert.ok(Math.max(...r.ys) - Math.min(...r.ys) < 0.4, `${name}: from ${Math.min(...r.ys).toFixed(2)} to ${Math.max(...r.ys).toFixed(2)} m`);
  }
});

test('the pavement before the open edge lies as measured, and level with the paving', () => {
  // laser points of 2025: x, z, height
  for (const [x, z, y] of [[-347, -869, 493.58], [-345, -869, 493.55], [-345, -866.5, 493.57], [-343, -864.8, 493.51], [-341, -862.8, 493.46], [-339, -861, 493.41], [-341, -865, 493.45], [-338, -861, 493.39], [-350, -871.5, 493.62], [-355, -876, 493.67]]) {
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.12, `${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)} instead of ${y}`);
  }
  for (let i = 0; i + 2 < d.edge.length; i++) for (let u = 0.1; u < 0.95; u += 0.1) {   // (clear of the corners; up to the kerb before the railing)
    const [ax, az] = d.edge[i], [bx, bz] = d.edge[i + 1], l = Math.hypot(bx - ax, bz - az), n = [(bz - az) / l, -(bx - ax) / l], p = [ax + (bx - ax) * u, az + (bz - az) * u];
    const out = hf.getHeight(p[0] + n[0] * 0.3, p[1] + n[1] * 0.3), on = terraceHeight(d, p[0] - n[0] * 0.2, p[1] - n[1] * 0.2);
    assert.ok(on !== null && Math.abs(on - out) < 0.15, `step of ${(on - out).toFixed(2)} m at ${p.map((v) => v.toFixed(1))}`);
  }
});

test('closed by its railing everywhere else', () => {
  for (const r of d.rails) for (let i = 0; i + 1 < r.p.length; i++) for (const u of [0.1, 0.5, 0.9]) {
    const [a, b] = [r.p[i], r.p[i + 1]], x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u;
    assert.ok(world.collide(x, z, 0.4, d.y).hit, `open at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  // every piece of the outline is railing or open edge
  const on = (p, q) => d.rails.some((r) => r.p.some((a) => Math.hypot(a[0] - p[0], a[1] - p[1]) < 0.05) && r.p.some((a) => Math.hypot(a[0] - q[0], a[1] - q[1]) < 0.05));
  const open = d.outline.filter((p, i) => !on(p, d.outline[(i + 1) % d.outline.length])).length;
  assert.equal(open, d.edge.length - 1 + 2);   // the edge towards Bel-Air, the head of the escalators and the piece beside it
});

test('five beds with decks, seven trees clipped flat, the lift, within the budget', () => {
  const near = new Kit(MATS), far = new Kit(MATS), info = buildTerrace(near, far, d, (x, z) => hf.getHeight(x, z));
  assert.equal(info.beds, 5); assert.ok(info.plants > 800);
  assert.ok(d.beds.every((b) => b.decks.length >= 1));
  assert.ok(near.triangles < 12000 && far.triangles < 2000, `${near.triangles} near, ${far.triangles} far`);
  const trees = parseTrees(new Uint8Array(gunzipSync(read('trees/trees.bin.gz'))).buffer).filter((t) => inside(d.outline, t.x, t.z));
  assert.equal(trees.length, 7);
  for (const t of trees) {
    assert.ok(d.beds.some((b) => inside(b.ring, t.x, t.z)), `tree at ${t.x}, ${t.z} outside the beds`);
    const foot = hf.getHeight(t.x, t.z) - t.sunk;
    assert.ok(Math.abs(foot - 0.2 + t.height - 497.05) < 0.3, `its top at ${(foot - 0.2 + t.height).toFixed(2)}`);
    assert.ok(foot > d.y && foot < d.bedY, `its foot at ${foot.toFixed(2)}`);
  }
});

test('nobody rides through a bed, a tree or the lift', () => {
  for (const b of d.beds) { const c = [0, 1].map((k) => b.ring.reduce((s, p) => s + p[k], 0) / 4); assert.ok(world.insideSolid(...c, d.y), `bed at ${c}`); }
  assert.ok(world.insideSolid(-354.2, -841.7, d.y));
  assert.ok(!world.collide(-352.5, -846, 0.45, d.y).hit);   // under the canopy one can
});

test('the escalators: down to the court and up again, open to the sky, the court level below', () => {
  const E = escalator(d), lane = (s) => { const p = E.at(s, E.half / 2); return [p[0], p[2]]; };
  const P = [[-345, -861.5], lane(E.L + 1.2), lane(E.L), lane(5), lane(0), lane(-3)];
  for (const [name, Q] of [['down', P], ['up', [...P].reverse()]]) {
    const r = ride(Q);
    assert.ok(r.left < 2, `${name}: ${r.left.toFixed(1)} m short of the end, at ${r.state.x.toFixed(1)}, ${r.state.z.toFixed(1)}`);
    assert.ok(Math.abs(r.state.y - (name === 'up' ? 493.55 : 488.97)) < 0.25, `${name}: ends at ${r.state.y.toFixed(2)}`);
  }
  for (const [x, z] of [[-362, -870], [-358, -867], [-353, -864.5], [-364, -875]]) assert.ok(Math.abs(hf.getHeight(x, z) - 488.97) < 0.12, `court at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}`);
});
