// Towers and fronts of the churches (w19, src/world/hero-palud/churches.js) against the numbers of the laser scan. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder, makeFrame } from '../src/world/hero-palud/geom.js';
import { buildChurch, chFrame, towerRing, lancet, CH } from '../src/world/hero-palud/churches.js';
import { buildStLaurent, SL_PLAN } from '../src/world/hero-palud/landmarks.js';
import { buildStFrancois } from '../src/world/hero-stfrancois/build.js';
import { registerColliders } from '../src/world/hero-palud/colliders.js';
import { inRing } from '../src/world/buildings/hide.js';
import { lod2ById } from '../pipeline/hero-flon/lod2.mjs';

const data = await assets.loadJSON('hero-palud/palud.json');
const build = (key, lod = 'near') => { const B = new Builder(); buildChurch(B, key, data[key], { lod }); return B; };
const points = (B, part) => { const out = []; for (const [k, p] of Object.entries(B.parts)) if (!part || k === part) for (let i = 0; i < p.pos.length; i += 3) out.push(p.pos.slice(i, i + 3)); return out; };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(2)}, measured ${b}`);

test('churches: every tower and cross ends where the laser found its top, nothing is broken or heavy', () => {
  for (const [key, top] of Object.entries({ croixouchy: 438.6, villamont: 514.7, saintpaul: 550.8, terreaux: 524.5, apostolique: 539.2, redempteur: 508.5, valentin: 532.6 })) {
    const B = build(key), p = points(B);
    assert.ok(p.every((q) => q.every(Number.isFinite)), `${key}: finite`);
    near(Math.max(...p.map((q) => q[1])), top, 0.15, `${key}: top`);
  }
  for (const key of Object.keys(CH)) { const n = build(key).triangles, f = build(key, 'far').triangles; assert.ok(n > 0 && n <= 6000 && f <= 1000 && f <= n, `${key}: ${n} near, ${f} far`); }
});

test("Croix-d'Ouchy: a slim bell tower stands in place of the wide volume of the survey", async () => {
  const F = chFrame('croixouchy'), B = build('croixouchy'), half = (y0, y1) => Math.max(...points(B, 'stone').map((q) => F.inv(q)).filter((q) => q[1] > y0 && q[1] < y1).map((q) => Math.abs(q[0])));
  near(half(431.5, 434.3), 1.72, 0.08, 'half width of the bell storey');
  near(Math.max(...points(B, 'roof').map((q) => Math.abs(F.inv(q)[0]))), 2.75, 0.05, 'half width of the eaves');
  // nothing of the surveyed tower is left beside it, and the nave's walls stay
  const T = (await lod2ById([data.croixouchy.block])).get(data.croixouchy.block), ring = towerRing(), hidden = (t) => inRing((t.v[0][0] + t.v[1][0] + t.v[2][0]) / 3, (t.v[0][2] + t.v[1][2] + t.v[2][2]) / 3, ring);
  const high = T.filter((t) => Math.max(...t.v.map((v) => v[1])) > 425.5);
  assert.ok(high.length > 8, `${high.length} triangles of the old tower`);
  assert.equal(high.filter((t) => !hidden(t)).length, 0, 'parts of the old tower stay');
  assert.equal(T.filter((t) => hidden(t) && Math.min(...t.v.map((v) => v[1])) < 420).length, 0, 'walls of the church go');
});

test('churches: bell storeys have louvred openings on every side, under the eaves of the survey', () => {
  for (const [key, sides] of [['saintpaul', 8], ['terreaux', 4], ['chamblandes', 6]]) {
    const { ring, y1 } = data[key], O = CH[key].open;
    assert.equal(ring.length, sides, `${key}: sides`);
    const top = O.pointed ? lancet(0, O.w, O.y0, O.ys).reduce((m, p) => Math.max(m, p[1]), 0) : O.ys + O.w / 2;
    assert.ok(top < y1 - 0.2 && O.y0 > CH[key].ledge, `${key}: openings between ledge and eaves`);
    const p = points(build(key), 'paint').filter((q) => q[1] > O.y0 && q[1] < top);
    ring.forEach((a, i) => { const b = ring[(i + 1) % sides], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; assert.ok(p.some((q) => Math.hypot(q[0] - m[0], q[2] - m[1]) < 0.9), `${key}: side ${i} is blind`); });
  }
});

test('Valentin: the front stands where the laser has it, and stops the bike', async () => {
  const F = chFrame('valentin'), P = CH.valentin, hf = await Heightfield.load(), world = new CollisionWorld(hf); await registerColliders(world, { assets, heightfield: hf, config: {} });
  const at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
  for (const [u, c] of [[-14, P.gable.c], [-8, P.gable.c], [-2, P.tower.c], [3, P.tower.c]]) {
    const [x, z] = at(u, c), y = hf.getHeight(...at(u, c + 1));
    assert.ok(world.collide(x, z, 0.3, y).hit, `u ${u}: open`); assert.equal(world.collide(...at(u, c + 0.8), 0.3, y).hit, false, `u ${u}: blocked before the front`);
    assert.ok(y > P.ground, `the front ends over the ground at u ${u}: ${y.toFixed(2)}`);
  }
});

test('Saint-Laurent: dome, lantern and vane as high as the laser has them, wings before the nave, steps over the ground (w19)', async () => {
  const d = data.stlaurent, F = makeFrame(d.frame.o, d.frame.t, d.frame.n), B = new Builder(), hf = await Heightfield.load(), world = new CollisionWorld(hf); await registerColliders(world, { assets, heightfield: hf, config: {} });
  buildStLaurent(B, F, d, { lod: 'near', hf });
  const p = points(B).map((q) => F.inv(q)), axis = (y0, y1) => Math.max(...p.filter((q) => q[1] > y0 && q[1] < y1 && Math.abs(q[0] - 6.77) < 2.7 && q[2] < 1.6 && q[2] > -3.2).map((q) => Math.hypot(q[0] - 6.77, q[2] + 0.4)));
  near(Math.max(...p.map((q) => q[1])), 530.2, 0.1, 'top of the vane');
  near(axis(520.1, 520.3), 2.5, 0.2, 'dome at 520.2'); near(axis(522.1, 522.3), 1.1, 0.15, 'dome at 522.2'); near(axis(524.9, 525.1), 1.35, 0.1, 'eaves of the lantern');
  const wing = p.filter((q) => q[0] < 1 && q[2] > 1.4 && q[1] < 514), c = wing.reduce((m, q) => Math.max(m, q[1]), 0);
  near(c, 513.4, 0.4, 'top of the wing at its corner');
  const at = (u, v) => { const q = F(u, 0, v); return [q[0], q[2]]; };
  for (const u of [1.5, 12]) assert.ok(world.collide(...at(u, 1.7), 0.3, 500.1).hit, `the wing holds at u ${u}`);
  for (const u of [2, 6.8, 11.5]) for (let v = 2.9; v < 8; v += 0.3) {
    const want = 500.1 - 1.6 * Math.min(1, Math.max(0, (v - SL_PLAN.steps.c0) / (SL_PLAN.steps.c1 - SL_PLAN.steps.c0))), [x, z] = at(u, v), y = world.groundAt(x, z, 500.4).y;
    near(y, want, 0.25, `steps at u ${u}, c ${v.toFixed(1)}`);
    if (v < SL_PLAN.steps.c1 - 0.2) assert.ok(hf.getHeight(x, z) < want, `ground through the steps at u ${u}, c ${v.toFixed(1)}`);
  }
});

test('Saint-François: the spire comes to its point at 548.6 m, the cock stands at 554.6 m (w19)', async () => {
  const sf = await assets.loadJSON('hero-stfrancois/stfrancois.json'), B = buildStFrancois(sf, { lod: 'near', only: ['church'] }).builder, p = [];
  for (const { pos } of Object.values(B.parts)) for (let i = 0; i < pos.n; i += 3) if (Math.hypot(pos.a[i] + 30.55, pos.a[i + 2] + 621.75) < 2.2) p.push([Math.hypot(pos.a[i] + 30.55, pos.a[i + 2] + 621.75), pos.a[i + 1]]);
  near(Math.max(...p.map((q) => q[1])), 554.6, 0.15, 'cock');
  near(Math.max(...p.filter((q) => q[1] > 549.7 && q[1] < 550.7).map((q) => q[0])), 0.34, 0.05, 'ball');
  // straight lines from foot to point: 1.77 m from the axis at 532 (laser), 8 sides
  const foot = Math.max(...p.filter((q) => q[1] > 531 && q[1] < 531.6).map((q) => q[0])), tip = 548.6;
  near(foot * (tip - 532) / (tip - 531.3), 1.85, 0.12, 'half width at 532');
});
