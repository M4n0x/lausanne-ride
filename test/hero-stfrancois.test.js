// hero-stfrancois: Église Saint-François, Hôtel des Postes, BCV, UBS (Place St-François 16). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { buildChapel } from '../src/world/hero-stfrancois/chapel.js';
import { registerColliders, DATA_FILE, HIDDEN_IDS } from '../src/world/hero-stfrancois/colliders.js';
import { registerColliders as registerHouses } from '../src/world/buildings/colliders.js';
import { buildStFrancois, wallGaps } from '../src/world/hero-stfrancois/build.js';
import { cutWall } from '../src/world/hero-stfrancois/wall.js';

const data = await assets.loadJSON(DATA_FILE);
const byKey = Object.fromEntries(data.buildings.map((b) => [b.key, b]));

test('stfrancois.json: four buildings, the ids to hide, facets and roofs near the square', () => {
  assert.deepEqual(Object.keys(byKey).sort(), ['bcv', 'church', 'poste', 'ubs']);
  assert.deepEqual([...data.buildings.flatMap((b) => b.ids), ...data.chapel.ids].sort(), [...HIDDEN_IDS].sort());
  for (const b of data.buildings) {
    if (b.key === 'church') { assert.equal(b.facets.length + b.roofs.tris.length, 0, 'the church is drawn from its own plan: nothing of the surveyed blocks'); continue; }
    assert.ok(b.facets.length > 20, `${b.key} facets`);
    assert.ok(b.facets.filter((f) => f.style).length > 5, `${b.key} styled facets`);
    assert.equal(b.roofs.tris.length / 9, b.roofs.kind.length);
    for (const f of b.facets) {
      assert.ok(Math.abs(Math.hypot(f.n[0], f.n[1]) - 1) < 1e-3, `${b.key} facet normal`);
      // every facet sits within ~180 m of the square centre (-40, -575)
      assert.ok(Math.hypot(f.mid[0] + 40, f.mid[1] + 575) < 180, `${b.key} facet position`);
    }
  }
  // the church tower carries the copper spire; its corner turrets belong to the model (test/church-stfrancois.test.js)
  const ex = byKey.church.extras;
  assert.equal(ex.filter((e) => e.kind === 'spire').length, 1);
});

test('geometry: near ≤ 250k and far ≤ 40k triangles in total, ≤ 6 materials (draw calls), finite buffers', () => {
  const t0 = performance.now();
  const near = buildStFrancois(data, { lod: 'near' }), far = buildStFrancois(data, { lod: 'far' });
  const ms = performance.now() - t0;
  const nt = near.builder.triangles, ft = far.builder.triangles;
  assert.ok(nt > 80000 && nt <= 250000, `near ${nt}`);
  assert.ok(ft > 8000 && ft <= 40000, `far ${ft}`);
  for (const B of [near.builder, far.builder]) {
    assert.ok(Object.keys(B.parts).length <= 6, 'materials');
    for (const p of Object.values(B.parts)) {
      const pos = p.pos.array, nrm = p.nrm.array, uv = p.uv.array, col = p.col.array;
      assert.equal(pos.length / 3, uv.length / 2);
      assert.equal(pos.length, col.length);
      assert.equal(pos.length, nrm.length);
      assert.equal(pos.length % 9, 0);
      for (const a of [pos, nrm, uv, col]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) assert.fail('non-finite');
    }
  }
  for (const k of Object.keys(byKey)) assert.ok(near.stats[k] > far.stats[k], `${k} near > far`);
  assert.ok(ms < 4000, `build ${ms} ms`);
});

test('wall cutting keeps the wall area minus the openings', () => {
  // 10 × 6 m wall (two triangles), two 1 × 2 m openings
  const tris = [[0, 0, 10, 0, 10, 6], [0, 0, 10, 6, 0, 6]];
  let area = 0;
  cutWall(tris.flat(), [{ s0: 2, s1: 3, y0: 1, y1: 3 }, { s0: 6, s1: 7, y0: 2, y1: 4 }], (poly) => {
    let a = 0;
    for (let i = 0; i < poly.length; i++) { const q = poly[(i + 1) % poly.length]; a += poly[i][0] * q[1] - q[0] * poly[i][1]; }
    area += Math.abs(a) / 2;
  });
  assert.ok(Math.abs(area - 56) < 1e-6, `area ${area}`);
});

test('colliders: UBS portico columns and the BCV avant-corps are solid, the pavement in front of the portico stays free', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld();
  const r = await registerColliders(world, { assets, heightfield: hf });
  assert.equal(r.circles, 7);
  assert.ok(r.polys >= 5, 'facade-gap strips');
  // the BCV avant-corps stands ~1.5 m proud of the cadastral line: solid through a strip or (w19) the house's outline as measured
  const houses = new CollisionWorld();
  await registerHouses(houses, { assets });
  assert.ok(world.insideSolid(25.5, -552.9, 495.5) || houses.insideSolid(25.5, -552.9, 495.5), 'BCV avant-corps solid');
  const c = data.colliders.filter((q) => q.kind === 'circle')[3], y = hf.getHeight(c.x, c.z);
  // riding south at the middle column hits it; riding along the pavement 2 m in front of the portico is free
  const hit = world.raycast(c.x, c.z - 3, 0, 1, 4, y);
  assert.ok(hit && hit.kind === 'prop' && Math.abs(hit.dist - (3 - c.r)) < 0.6, `column hit ${JSON.stringify(hit)}`);
  const along = world.raycast(c.x - 8, c.z - 2.2, 1, 0, 16, y);
  assert.ok(!along || along.kind !== 'prop', 'pavement in front of the portico free of portico colliders');
});

test('Chapelle de Guillaume Tell (Montbenon): footprint frame, LOD2 heights, small finite model, steps and fountain colliders', async () => {
  const c = data.chapel;
  assert.equal(c.key, 'tell');
  // on Montbenon, ~7 m square, porch to the south-south-west, eave ~3.5 m above the ground, apex ~500 m
  assert.ok(Math.hypot(c.o[0] + 661.5, c.o[1] + 757.6) < 1.5, `origin ${c.o}`);
  assert.ok(c.h > 3 && c.h < 4.2, `half size ${c.h}`);
  assert.ok(c.n[1] > 0.9 && c.n[0] < 0, `front normal ${c.n}`);
  assert.ok(c.eave - c.ground > 3 && c.eave - c.ground < 4.5 && c.apex > 498 && c.apex < 502);
  const { builder: B, triangles } = buildChapel(c);
  assert.ok(triangles > 600 && triangles < 4000, `triangles ${triangles}`);
  for (const p of Object.values(B.parts)) for (const a of [p.pos, p.nrm, p.col, p.uv]) for (const v of a.array) assert.ok(Number.isFinite(v));
  assert.ok(Object.keys(B.parts).every((k) => ['stone', 'molasse', 'tiles', 'slate', 'paint', 'glass'].includes(k)));
  const world = new CollisionWorld();
  await registerColliders(world, { assets });
  const [sx, sz] = [c.o[0] + c.n[0] * (c.h + c.p + 0.5), c.o[1] + c.n[1] * (c.h + c.p + 0.5)];
  assert.ok(world.insideSolid(sx, sz, c.ground + 0.2), 'porch steps solid');
  assert.ok(!world.insideSolid(c.o[0] + c.n[0] * (c.h + 3), c.o[1] + c.n[1] * (c.h + 3), c.ground + 0.5), 'gravel in front free');
});

test('Rue de la Grotte passage under the BCV annex: no partition across the street, closed facade above the mouth, a ceiling', () => {
  const bcv = byKey.bcv;
  const world = (f) => { const [nx, nz] = f.n; const pts = []; for (let i = 0; i < f.tris.length; i += 2) { const s = f.tris[i] / 100; pts.push([nx * f.d + nz * s, f.tris[i + 1] / 100, nz * f.d - nx * s]); } return pts; };
  // no wall facet stands across the passage (x 11.5–28, z −526 → −520) below its head (490 m)
  for (const f of bcv.facets) {
    if (Math.abs(f.n[0]) < 0.9) continue;
    const pts = world(f);
    const across = pts.some(([x, y, z]) => x > 11.5 && x < 28 && z > -526 && z < -520 && y < 489);
    assert.ok(!across, `facet hd ${f.hd} at ${f.mid} crosses the passage`);
  }
  // both facades cover the points above the mouth: the former sky triangles
  const covers = (f, x, y, z) => {
    const s = x * f.n[1] - z * f.n[0], t = f.tris.map((v) => v / 100);
    for (let i = 0; i < t.length; i += 6) {
      const [ax, ay, bx, by, cx, cy] = t.slice(i, i + 6), d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      const l1 = ((s - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d, l2 = ((bx - ax) * (y - ay) - (s - ax) * (by - ay)) / d;
      if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) return true;
    }
    return false;
  };
  const west = bcv.facets.find((f) => Math.abs(f.hd - 274) < 9 && Math.hypot(f.mid[0] - 11.2, f.mid[1] + 524.6) < 1.5);
  const east = bcv.facets.find((f) => Math.abs(f.hd - 94) < 9 && Math.hypot(f.mid[0] - 28.7, f.mid[1] + 523.2) < 1.5);
  assert.ok(west && east, 'mouth facets');
  assert.ok(covers(west, 11.1, 495, -524.6), 'facade above the west mouth is closed');
  for (const y of [492, 497, 501]) assert.ok(covers(east, 28.7, y, -522.5), `facade above the east mouth is closed at ${y}`);
  const soffit = bcv.extras.find((e) => e.kind === 'soffit' && e.pts.every(([, y]) => y > 489.5 && y < 492));
  assert.ok(soffit, 'passage ceiling');
  // its edge lies over the lintel (490.2), not under it, and nothing stands out in front of the west facade (x·n = d)
  assert.ok(Math.min(...soffit.pts.map(([, y]) => y)) > 490.2, 'no slit of sky over the lintel');
  for (const e of bcv.extras.filter((q) => q.kind === 'soffit')) for (const [x, , z] of e.pts) assert.ok(x * west.n[0] + z * west.n[1] < west.d + 0.02, `${x}, ${z} stands in front of the facade`);
});

test('roof skirts: the roof of the mansard block 992 above Grand-Pont is as low as measured, and every step in it is closed', () => {
  const sk = data.skirts.find((s) => s.id === 992);
  assert.ok(sk && sk.quads.length >= 4 && sk.quads.length < 40, `quads ${sk?.quads.length}`);
  // laser 2025: 522.0 m at the edges to 523.7 m in the middle; the slab at 524.3 m that floated over it (a surface of the older survey) is gone
  for (const q of sk.quads) {
    assert.ok(Math.max(q[0][1], q[1][1]) < 523.9, `a skirt at ${Math.max(q[0][1], q[1][1])} m`);
    assert.ok(q[0][1] - q[3][1] > 0.25, `skirt depth ${q[0][1] - q[3][1]}`);
  }
  const { builder: B, stats } = buildStFrancois(data, { lod: 'far', only: ['skirts'] });
  assert.equal(stats.skirt992, sk.quads.length * 4);
  for (const p of Object.values(B.parts)) for (const v of p.pos.array) assert.ok(Number.isFinite(v));
  assert.ok(!data.buildings.some((b) => b.ids.includes(992)) && !HIDDEN_IDS.includes(992), 'the generic building 992 stays');
});

test('no slit between walls: every gap up to 60 cm is closed over the height both walls share', () => {
  // (the church, where they showed first, has walls of its own by now: test/church-stfrancois.test.js)
  const gaps = wallGaps(byKey.poste.facets);
  assert.ok(gaps.length > 5 && gaps.length < 600, `Poste gaps ${gaps.length}`);
  for (const { a, b, y0, y1 } of gaps) assert.ok(y1 - y0 > 1 && Math.hypot(a[0] - b[0], a[1] - b[1]) <= 0.6);
  // two walls meeting at a corner 10 cm apart, one of them lower
  const f = (n, d, s, y) => ({ n, d, s, y, tris: [s[0], y[0], s[1], y[0], s[1], y[1], s[0], y[0], s[1], y[1], s[0], y[1]].map((v) => v * 100) });
  const [g] = wallGaps([f([0, 1], 0, [0, 5], [0, 10]), f([1, 0], 5.1, [0, 4], [0, 6])]);
  assert.ok(g && g.y0 === 0 && g.y1 === 6, JSON.stringify(g));
  // a wall that ends 15 cm in front of another wall's face
  const h = wallGaps([f([0, 1], 0, [0, 9], [0, 10]), f([1, 0], 5, [-4, -0.15], [0, 8])]);
  assert.ok(h.some((q) => q.y1 === 8 && Math.abs(Math.hypot(q.a[0] - q.b[0], q.a[1] - q.b[1]) - 0.15) < 1e-6), JSON.stringify(h));
});

// (w19, find 36) The wall over the arch of the Rue de la Grotte: a triangle set by hand no longer met the one beside it, and the sky showed
// through a slit across the front.
test('BCV: no slit in the walls over the two mouths of the Rue de la Grotte', () => {
  const holds = (f, s, y) => {
    for (let i = 0; i < f.tris.length; i += 6) {
      const [a, b, c, d, e, g] = f.tris.slice(i, i + 6).map((v) => v / 100), D = (c - a) * (g - b) - (e - a) * (d - b);
      const u = ((s - a) * (g - b) - (e - a) * (y - b)) / D, v = ((c - a) * (y - b) - (s - a) * (d - b)) / D;
      if (u > -1e-3 && v > -1e-3 && u + v < 1.001) return true;
    }
    return false;
  };
  for (const [x, z, name] of [[11.2, -524.6, 'west'], [28.7, -523.2, 'east']]) {
    const f = byKey.bcv.facets.find((q) => Math.hypot(q.mid[0] - x, q.mid[1] - z) < 1.5 && Math.abs(q.n[0]) > 0.9 && q.y[1] > 501);
    assert.ok(f, name);
    const open = [];
    for (let s = f.s[0] + 0.1; s < f.s[1] - 0.1; s += 0.1) for (let y = 491.7; y < f.y[1] - 0.1; y += 0.1) if (!holds(f, s, y)) open.push([s, y]);
    assert.equal(open.length, 0, `${name}: ${(open.length / 100).toFixed(2)} m² open, first at s, y ${open[0]?.map((v) => v.toFixed(1))}`);
  }
});
