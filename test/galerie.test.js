// The Galerie Saint-François (w19): closed all round, its floor where the streets of the laser survey meet it, a way through on the bicycle. Reads public/data. Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { COLLIDERS } from '../src/world/layers.js';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as assets from '../src/core/assets.js';
import { WAY, HALF, LENGTH, COURT, ARCHES, RAILS, at, frame, vault, ceiling } from '../src/world/galerie/plan.js';
import { buildGalerie } from '../src/world/galerie/mesh.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { Builder } from '../src/world/hero-palud/geom.js';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
let world, hf, flight, model;
before(async () => {
  hf = await Heightfield.load(); world = new CollisionWorld(hf);
  for (const c of COLLIDERS) await (await c.load()).registerColliders(world, { assets: assets.assets ?? assets.default ?? assets, heightfield: hf, config: CONFIG });
  flight = hf.pits.flights.find((f) => f.id === WAY); assert.ok(flight, 'the way of the arcade in stairs.json');
  model = buildGalerie(flight);
});
const ground = (s, t = 0) => hf.getHeight(...at(s, t));
/** First face a ray from p = [x, y, z] along d meets: its distance; Infinity: none. Only faces that show their front are seen. */
function hit(kit, p, d) {
  let best = Infinity; const { pos: V, idx: I } = kit;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map((k) => [V[3 * k], V[3 * k + 1], V[3 * k + 2]]), e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], dn = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
    if (dn > -1e-9) continue;
    const h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2], q = p.map((v, k) => v - a[k]), u = (q[0] * h[0] + q[1] * h[1] + q[2] * h[2]) / det;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const r = [q[1] * e[2] - q[2] * e[1], q[2] * e[0] - q[0] * e[2], q[0] * e[1] - q[1] * e[0]], v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const t = (f[0] * r[0] + f[1] * r[1] + f[2] * r[2]) / det; if (t > 1e-6 && t < best) best = t;
  }
  return best;
}

test('galerie: the floor meets the streets of the laser survey and rises by steps between them', () => {
  // (laser 2025, ground in the mouths: 495.42 on the square, 502.2 on the Rue de Bourg)
  for (const [s, y] of [[-0.6, 495.3], [0.1, 495.45], [71.6, 502.2], [72.6, 502.2]]) assert.ok(Math.abs(ground(s) - y) < 0.2, `${s}: ${ground(s).toFixed(2)}, surveyed ${y}`);
  assert.equal(flight.n.reduce((a, b) => a + b, 0), 28);
  for (let s = 0.3; s < LENGTH; s += 0.7) for (const t of [-2.4, 0, 2.4]) {
    const y = ground(s, t); assert.ok(Math.abs(y - flight.height(s)) < 0.02, `the ground at ${s.toFixed(1)}, ${t} is not the floor`);
    if (Object.values(ARCHES).some(([a, b, h]) => s > a - 0.2 && s < b + 0.2 && Math.abs(t) > h)) continue;   // (a pier)
    const [x, z] = at(s, t), d = hit(model.inside, [x, y + 1, z], [0, -1, 0]); assert.ok(Math.abs(d - 1) < 0.2 || (Math.abs(t) < 0.03 && d < 1), `${s.toFixed(1)}, ${t}: drawn floor ${(d - 1).toFixed(2)} m under the ground`);
  }
});

test('galerie: glass, ceilings and walls are closed', () => {
  let rays = 0;
  for (let s = 2; s < LENGTH - 2; s += 3.1) for (const t of [-1.7, 0.4]) {
    const [x, z] = at(s, t), p = [x, flight.height(s) + 1.6, z];
    for (let a = 0; a < 16; a++) for (const up of [-0.5, -0.1, 0.15, 0.5, 1, 2.2, 6]) {
      const w = ((a + 0.37) / 16) * 2 * Math.PI, d = [Math.cos(w), up, Math.sin(w)], m = Math.min(hit(model.inside, p, d), hit(model.outside, p, d)); rays++;   // (the arches of the fronts belong to the outside)
      if (m < Infinity) continue;
      // out of one of the two arches: the ray leaves between its piers
      const o = [0, 1].map((k) => (k ? LENGTH - s : -s)).map((v) => { const q = frame(p[0] + d[0], p[2] + d[2]), ds = q[0] - s; return v / ds; }).filter((v) => v > 0)[0], q = frame(p[0] + d[0] * o, p[2] + d[2] * o), y = p[1] + d[1] * o, A = q[0] < 5 ? ARCHES.south : ARCHES.north;
      assert.ok(Math.abs(q[1]) < A[2] + 0.75 && y < A[4] + 0.6, `one sees out at ${s.toFixed(1)}, ${t} towards ${(w * 57.3).toFixed(0)}°, ${up}`);
    }
  }
  assert.ok(rays > 4000);
  for (const [s, y] of [[25, 506.25], [40, 506.25]]) assert.ok(Math.abs(ceiling(s, 0) + 0.2 - y) < 0.02 && vault(HALF) === 505, 'the vault of the laser survey');
});

test('galerie: no wall, ceiling or roof of the houses stands in it', () => {
  const o = json('buildings/openings.json').openings.filter((q) => q.way === WAY || q.way === 1265001185 || q.way === 1265001184);
  assert.equal(o.length, 1); const P = []; for (let i = 0; i < o[0].p.length; i += 2) P.push(frame(o[0].p[i], o[0].p[i + 1]));
  assert.ok(Math.min(...P.map((p) => Math.abs(p[1]))) > HALF + 0.2, 'its lining lies behind the walls of the arcade'); assert.ok(o[0].y[1] > 507);
  assert.ok(world.walls.filter((w) => w.id === 'galerie').length > 50);
});

test('galerie: small from near and far', () => {
  assert.ok(model.inside.triangles + model.outside.triangles + 2 * model.letters.length < 12000); assert.ok(model.far.triangles < 600);
  for (const k of [model.inside, model.outside, model.far]) assert.ok(![...k.pos, ...k.col, ...k.mat].some((v) => !Number.isFinite(v)));
});

test('galerie: a bicycle comes through in both directions, on either side of the handrails', () => {
  for (const dir of [1, -1]) for (const side of [-1.2, 1.2]) {
    const S = Array.from({ length: 153 }, (_, i) => -2 + i * 0.5).map((s) => ({ s, p: at(s, side) })); if (dir < 0) S.reverse();
    const [a, b] = [S[0].p, S[3].p], st = createBikeState({ x: a[0], z: a[1], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }, world), end = S.at(-1).p; let i = 0, t = 0;
    for (; t < 150 && Math.hypot(st.x - end[0], st.z - end[1]) > 1; t += STEP) {
      while (i < S.length - 1 && Math.hypot(S[i].p[0] - st.x, S[i].p[1] - st.z) < 1.4) i++;
      let e = Math.atan2(S[i].p[0] - st.x, -(S[i].p[1] - st.z)) - st.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
      stepBike(st, { throttle: st.speed < 3 ? 1 : 0, brake: st.speed > 4 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, e * 2.5)) }, STEP, world);
    }
    const [s, q] = frame(st.x, st.z); assert.ok(t < 150, `stuck at ${s.toFixed(1)}, ${q.toFixed(1)} (direction ${dir}, side ${side})`);
  }
  assert.ok(RAILS.length === 3 && COURT[1] < LENGTH);
});

test('galerie: both fronts begin where the arches end: no gap, no second wall, every plate on a wall', () => {
  for (const [key, dir] of [['galerieSud', -1], ['galerieNord', 1]]) for (const lod of ['near', 'far']) {
    const B = new Builder(); KNOWN[key].build(B, { lod }); const pos = Object.values(B.parts).flatMap((p) => [...p.pos]), front = { pos, idx: pos.map((_, i) => i).slice(0, pos.length / 3) }, F = KNOWN[key].frame(), A = dir < 0 ? ARCHES.south : ARCHES.north;
    const from = (t, y) => { const [x, z] = at(dir < 0 ? -9 : 81, t); return [x, y, z]; }, d = at(-dir, 0).map((v, i) => v - at(0, 0)[i]), D = [d[0], 0, d[1]];
    // straight at the front, all over the lower floors: the front or, inside the arch, the arcade; never past both
    let through = 0, n = 0; for (let t = -9; t <= 8.2; t += 0.23) for (let y = dir < 0 ? 496.2 : 503; y < (dir < 0 ? 505 : 508.6); y += 0.23) {
      const p = from(t, y), a = hit(front, p, D); n++; if (a < 11) continue; through++; assert.ok(Math.abs(t) < A[2] + 0.45 && y < A[4] + 0.5, `${key} ${lod}: a gap at ${t.toFixed(2)}, ${y.toFixed(2)}`);
      if (lod === 'near') assert.ok(Math.min(hit(model.inside, p, D), hit(model.outside, p, D)) < Infinity, `${key}: one sees past the arcade at ${t.toFixed(2)}, ${y.toFixed(2)}`);
    }
    assert.ok(through > 200 && through < n / 3, `${key} ${lod}: ${through} of ${n} rays go into the arch`); if (lod === 'far') continue;
    // the arcade draws no wall of its own in the plane of the front, only the inside of the arch up to it
    const V = model.outside.pos, I = model.outside.idx, o = F(0, 0, 0), k = F(0, 0, 1).map((v, i) => v - o[i]), c = (i) => (V[3 * i] - o[0]) * k[0] + (V[3 * i + 2] - o[2]) * k[2]; let edge = 0;
    for (let i = 0; i < I.length; i += 3) { const q = [c(I[i]), c(I[i + 1]), c(I[i + 2])], h = [0, 1, 2].map((j) => V[3 * I[i + j] + 1]); if (Math.max(...h) - Math.min(...h) < 0.05) continue; /* (the threshold) */ assert.ok(Math.max(...q) < 0.03, `${key}: the arcade stands before its front`); assert.ok(Math.min(...q) < -0.5 || Math.max(...q) < -0.5, `${key}: a second wall in the front`); if (Math.max(...q) > -0.01) edge++; }
    assert.ok(edge >= 14, `${key}: the arch ends short of the front`);
    for (const l of model.letters.filter((q) => q.n[0] === dir && (dir < 0 ? q.P[0][0] < 0.5 : q.P[0][0] > 71))) for (const e of [0.03, 0.97]) { const at_ = (i) => l.P[0][i] + (l.P[1][i] - l.P[0][i]) * e, [x, z] = at(at_(0) + dir * 3, at_(1)), a = hit(front, [x, (l.P[0][2] + l.P[2][2]) / 2, z], D); assert.ok(a - 3 > 0 && a - 3 < 0.09, `${l.text}: ${(a - 3).toFixed(2)} m before the wall`); }
  }
});
