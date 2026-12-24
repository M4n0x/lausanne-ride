// Heroes layer (Escaliers du Marché, cathedral details, Fontaine de la Justice). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders, stairLayout, HEROES_FILE } from '../src/world/heroes/colliders.js';
import { stairStations, stairTreads, RISE } from '../src/world/heroes/profile.js';
import { buildEscaliers, buildParapets, buildFountain } from '../src/world/heroes/builders.js';
import { buildCathedral, cathedralSolids, PORTAL } from '../src/world/heroes/cathedral.js';
import { toWorld } from '../src/world/heroes/cath-kit.js';
import { seeThrough } from '../tools/see-through.mjs';

const hf = await Heightfield.load();
const data = await assets.loadJSON(HEROES_FILE);
const pieces = data.escaliers.pieces;

test('heroes.json: stair pieces, fountain', () => {
  assert.equal(pieces.length, 3);
  for (const p of pieces) {
    assert.equal(p.seg.length, p.pts.length / 2 - 1, p.id);
    assert.ok(p.seg.every((s) => /^[SF]R?$/.test(s)), p.id);
  }
  assert.ok(data.cathedral.id && !data.cathedral.features, 'the cathedral is modelled in code');
  assert.equal(data.fountains[0].id, 'justice');
});

test('stair profile: monotone climb, deck on every nosing, treads never under the ground', () => {
  for (const p of pieces) {
    const st = stairStations(p, hf);
    const order = st.up > 0 ? [...Array(st.n).keys()] : [...Array(st.n).keys()].reverse();
    for (let k = 1; k < order.length; k++) assert.ok(st.prof[order[k]] >= st.prof[order[k - 1]] - 1e-9, `${p.id} monotone`);
    for (let i = 0; i < st.n; i++) assert.ok(st.prof[i] >= st.ground[i] - 1e-9, `${p.id} prof ≥ ground`);
    const treads = stairTreads(st);
    assert.ok(treads.length >= 8, `${p.id}: ${treads.length} treads`);
    for (const t of treads) {
      // the uphill end station carries the next riser
      const lo = st.up > 0 ? t.i0 : t.i1;
      for (let i = t.i0; i <= t.i1; i++) if (i !== (st.up > 0 ? t.i1 : t.i0)) assert.ok(t.top >= st.prof[i] - 1e-6, `${p.id} tread above the profile`);
      assert.ok(Math.abs(t.top - st.deck[lo]) < RISE + 1e-6, `${p.id} nosing near the deck`);
    }
  }
});

test('colliders: a smooth stairs deck from the bottom to the top, posts outside the walking corridor', async () => {
  const world = new CollisionWorld(hf);
  const counts = await registerColliders(world, { assets, heightfield: hf });
  assert.ok(counts.decks >= 3);
  assert.ok(counts.posts > 30, `posts ${counts.posts}`);
  for (const { piece, st, posts } of stairLayout(pieces, hf, data.escaliers.clear)) {
    // walk the deck: groundAt returns the deck, a stair-steep ramp (≤ 80 %) but no step
    let prev = null;
    for (let i = 0; i < st.n; i += 2) {
      const g = world.groundAt(st.x[i], st.z[i], (prev ?? st.deck[i]) + 0.05);
      assert.ok(g.onDeck && g.deckKind === 'stairs', `${piece.id} on deck at ${st.x[i].toFixed(1)},${st.z[i].toFixed(1)}`);
      if (prev !== null) assert.ok(Math.abs(g.y - prev) < 0.4, `${piece.id} smooth at s=${st.s[i].toFixed(1)}: ${prev.toFixed(2)} → ${g.y.toFixed(2)}`);
      prev = g.y;
      // the rider (r 0.45) fits between the posts
      assert.equal(world.collide(st.x[i], st.z[i], 0.45, g.y).hit && world.collide(st.x[i], st.z[i], 0.45, g.y).kind === 'prop'
        && String(world.collide(st.x[i], st.z[i], 0.45, g.y).id).startsWith('escaliers'), false, `${piece.id}: post in the way at s=${st.s[i].toFixed(1)}`);
    }
    for (const p of posts) assert.ok(Math.hypot(p.x - st.x[p.i], p.z - st.z[p.i]) > piece.width / 2, 'posts at the side');
  }
});

test('render budget: escaliers, fountain and parapets ≤ 60k triangles', () => {
  const e = buildEscaliers(pieces, hf, data.escaliers.clear).builder.triangles;
  const p = buildParapets(data.parapets).builder.triangles;
  const f = data.fountains.reduce((s, q) => s + buildFountain(q, hf).builder.triangles, 0);
  assert.ok(e + p + f <= 60000, `triangles ${e} + ${p} + ${f}`);
  assert.ok(e > 2000 && f > 200 && p > 100);
});

// swissBUILDINGS3D building 722: cathedral axes, spire 597.1, belfry spire 590.3, ridge 553.4 m
test('cathedral: triangle budgets, finite geometry, survey silhouette in both details', () => {
  for (const near of [true, false]) {
    const K = buildCathedral({ near });
    assert.ok(K.triangles <= (near ? 120000 : 12000), `${near ? 'near' : 'far'}: ${K.triangles} triangles`);
    assert.ok(Object.keys(K.parts).length <= 6, 'one draw call per material (stone, carved, tiles, glass, paint, porch glass)');
    let top = -Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, spire = 0, bell = 0;
    const [bx, bz] = toWorld(-59, 10.2), [sx, sz] = toWorld(0, 0);
    for (const p of Object.values(K.parts)) {
      for (let i = 0; i < p.n; i++) {
        const x = p.pos[3 * i], y = p.pos[3 * i + 1], z = p.pos[3 * i + 2];
        assert.ok(Number.isFinite(x + y + z + p.uv[2 * i] + p.uv[2 * i + 1]));
        top = Math.max(top, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        if (Math.hypot(x - sx, z - sz) < 0.5) spire = Math.max(spire, y);
        if (Math.hypot(x - bx, z - bz) < 0.5) bell = Math.max(bell, y);
      }
      for (let i = 0; i < p.ni; i++) assert.ok(p.idx[i] < p.n);
    }
    assert.ok(Math.abs(spire - 604.4) < 0.5, `spire with its vane ${spire} (79.6 m over the floor)`);
    assert.ok(Math.abs(bell - 594) < 1, `belfry ${bell}`);
    assert.ok(x0 > 60 && x1 < 164 && z0 > -965 && z1 < -904, `extent ${x0} ${x1} ${z0} ${z1}`);
  }
});

// (w17) one saw through the church beside its west doors and beside the north transept: walls that ended short of each other
test('cathedral: no line of sight from outside gets between two walls', () => {
  for (const near of [true, false]) {
    const slits = seeThrough(buildCathedral({ near }).parts, { width: near ? 0.015 : 0.15 }); // the far model is seen from 100 m and more
    assert.equal(slits.length, 0, `${near ? 'near' : 'far'}: ${slits.slice(0, 5).map((s) => `${(s.width * 100).toFixed(0)} cm at u ${s.u}, v ${s.v}, ${s.y} m`).join('; ')}`);
  }
});

test('cathedral colliders: buttresses and portal piers are solid, the portal recess is open', async () => {
  const world = new CollisionWorld(hf);
  const counts = await registerColliders(world, { assets, heightfield: hf });
  assert.equal(counts.cathedral, cathedralSolids().length);
  const at = (u, v) => { const [x, z] = toWorld(u, v), y = hf.getHeight(x, z); return world.insideSolid(x, z, y) || world.collide(x, z, 0.45, y).hit; };
  const L = PORTAL;
  assert.ok(at(L.front + 1, L.v + L.half + 1) && at(L.front + 1, L.v - L.half - 1), 'Montfalcon buttresses');
  assert.ok(!at(L.front + 1.6, L.v), 'a rider can stand in the portal recess');
  assert.ok(at(-64.2, 19), 'south buttress of the belfry');
  assert.ok(!at(-20.4, 21.6), 'the foot of the porch steps is free');
});

test('camera ceiling: under the Escaliers roof only, at the eave-beam underside', async () => {
  const { makeCeiling } = await import('../src/world/heroes/index.js');
  const esc = buildEscaliers(pieces, hf, data.escaliers.clear);
  const f = makeCeiling(esc.ceiling, esc.ceilingHalf);
  const st = stairStations(pieces[0], hf);
  const i = Math.floor(st.n / 2);
  const y = f(st.x[i], st.z[i]);
  assert.ok(y !== null && y > st.deck[i] + 2.3 && y < st.deck[i] + 3.3, `ceiling ${y} over deck ${st.deck[i]}`);
  assert.equal(f(st.x[i] + st.nx[i] * 4, st.z[i] + st.nz[i] * 4), null);
  assert.equal(f(0, 0), null);
});

test('Escaliers roof: straight sections clear the stairs; ≤ 9 materials in total (draw calls)', async () => {
  const { eaveAt } = await import('../src/world/heroes/roof.js');
  const { ROOF_CLEAR } = await import('../src/world/heroes/layout.js');
  for (const { piece, st, sections } of stairLayout(pieces, hf, data.escaliers.clear)) {
    assert.ok(sections.length >= 1, piece.id);
    for (let i = 0; i < st.n; i++) {
      if (!st.roof[i]) continue;
      const own = sections.filter((s) => i >= s.i0 && i <= s.i1);
      assert.ok(own.length >= 1, `${piece.id}: station ${i} under a section`);
      for (const s of own) assert.ok(eaveAt(s, st.x[i], st.z[i]) >= st.deck[i] + ROOF_CLEAR - 1e-6, `${piece.id}: eave clear at ${i}`);
    }
  }
  const e = buildEscaliers(pieces, hf, data.escaliers.clear).builder, c = buildParapets(data.parapets).builder;
  const near = new Set([...Object.keys(e.parts), ...data.fountains.flatMap((q) => Object.keys(buildFountain(q, hf).builder.parts))]);
  assert.ok(near.size + Object.keys(c.parts).length <= 9, `draw calls ${near.size} + ${Object.keys(c.parts).length}`);
});
