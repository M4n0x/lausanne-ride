// Heroes layer (Escaliers du Marché, cathedral details, Fontaine de la Justice). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders, stairLayout, HEROES_FILE } from '../src/world/heroes/colliders.js';
import { stairStations, stairTreads, RISE } from '../src/world/heroes/profile.js';
import { buildEscaliers, buildCathedral, buildFountain } from '../src/world/heroes/builders.js';

const hf = await Heightfield.load();
const data = await assets.loadJSON(HEROES_FILE);
const pieces = data.escaliers.pieces;

test('heroes.json: stair pieces, cathedral features, fountain', () => {
  assert.equal(pieces.length, 3);
  for (const p of pieces) {
    assert.equal(p.seg.length, p.pts.length / 2 - 1, p.id);
    assert.ok(p.seg.every((s) => /^[SF]R?$/.test(s)), p.id);
  }
  const f = data.cathedral.features;
  for (const t of ['rose', 'portal']) assert.equal(f.filter((q) => q.t === t).length, 1, t);
  assert.ok(f.filter((q) => q.t === 'lancet').length >= 25);
  assert.ok(f.filter((q) => q.t === 'buttress').length >= 6);
  // details hug the cathedral (OSM outline x 64..162, z −959..−908)
  for (const q of f) {
    const [x, , z] = q.o ?? q.a;
    assert.ok(x > 55 && x < 170 && z > -965 && z < -900, `${q.t} at ${x},${z}`);
  }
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

test('render budget: all heroes ≤ 150k triangles', () => {
  const e = buildEscaliers(pieces, hf, data.escaliers.clear).builder.triangles;
  const c = buildCathedral(data.cathedral.features).builder.triangles;
  const f = data.fountains.reduce((s, q) => s + buildFountain(q, hf).builder.triangles, 0);
  assert.ok(e + c + f <= 150000, `triangles ${e} + ${c} + ${f}`);
  assert.ok(e > 2000 && c > 2000 && f > 200);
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

test('Escaliers roof: straight sections clear the stairs; ≤ 12 materials in total (draw calls)', async () => {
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
  const e = buildEscaliers(pieces, hf, data.escaliers.clear).builder, c = buildCathedral(data.cathedral.features).builder;
  const near = new Set([...Object.keys(e.parts), ...data.fountains.flatMap((q) => Object.keys(buildFountain(q, hf).builder.parts))]);
  assert.ok(near.size + Object.keys(c.parts).length <= 12, `draw calls ${near.size} + ${Object.keys(c.parts).length}`);
});

test('cathedral roofs: LOD2 pitched roofs redrawn in weathered tiles, below the tower caps, finite and bounded', () => {
  const R = data.cathedral.roofs;
  assert.ok(R.length % 9 === 0 && R.length / 9 > 300 && R.length / 9 < 3000, `roof tris ${R.length / 9}`);
  for (let i = 1; i < R.length; i += 3) assert.ok(R[i] / 100 > 525 && R[i] / 100 < 570, `roof y ${R[i] / 100}`);
  const { builder: B, counts } = buildCathedral(data.cathedral.features, [], R);
  assert.equal(counts.roofTris, R.length / 9);
  assert.ok(B.parts.tiles && B.parts.tiles.pos.length / 9 >= R.length / 9, 'tiles material');
  for (const v of [...B.parts.tiles.pos, ...B.parts.tiles.uv, ...B.parts.tiles.col]) assert.ok(Number.isFinite(v));
});
