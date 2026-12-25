// Heroes layer (Escaliers du Marché, cathedral details, Fontaine de la Justice). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders, HEROES_FILE } from '../src/world/heroes/colliders.js';
import { buildEscaliers, escaliersCeiling, layout, ROOF } from '../src/world/heroes/escaliers.js';
import { rgb } from '../src/world/heroes/geom.js';
import { buildParapets, buildFountain } from '../src/world/heroes/builders.js';
import { buildCathedral, cathedralSolids, PORTAL } from '../src/world/heroes/cathedral.js';
import { AXIS, toWorld } from '../src/world/heroes/cath-kit.js';
import { seeThrough } from '../tools/see-through.mjs';

const hf = await Heightfield.load();
const data = await assets.loadJSON(HEROES_FILE);
const E = layout(data.escaliers, hf), by = Object.fromEntries(E.flights.map((v) => [v.d.name, v.f]));

test('heroes.json: the covered stairs and their roofs, the fountain', () => {
  assert.deepEqual(data.escaliers.flights.map((f) => f.name), ['lower', 'viret', 'middle', 'upper']);
  for (const { d, f } of E.flights) {
    assert.ok(hf.pits.flights.includes(f) && f.own, `${d.name}: the ground is open along it`);
    assert.deepEqual([f.p, f.w], [d.p, d.w], `${d.name}: drawn where the opening is`);
    for (const [side, a, b] of d.walls) assert.ok(Math.abs(side) === 1 && a >= -0.3 && b > a && b <= f.L, `${d.name}: wall ${side} ${a} ${b}`);
  }
  for (const r of data.escaliers.roofs) assert.ok(r.flight ? E.flights.some((v) => v.d.id === r.flight) && r.rows.length > 2 : r.at.length > 1 && r.rows.length === 2, r.id);
  assert.deepEqual(data.escaliers.retaining.map((w) => w.id), ['marche-pied', 'marche-bas']);   // the curved wall at the foot, the white one over the yard
  assert.ok(data.cathedral.id && !data.cathedral.features, 'the cathedral is modelled in code');
  assert.equal(data.fountains[0].id, 'justice');
});

// Report 10 (w19): "seems like it's floating, also the roof should be flat". The treads were built up from the highest ground beside the
// stairs, 0.3 to 0.8 m too high, and gables stood where the roofs are flat across. Heights from swissSURFACE3D 2025, [x, z, y].
const TREADS = [[-5.66, -885.37, 500.34], [-2.07, -889.5, 502.8], [-0.6, -891.09, 502.96], [0.11, -891.81, 503.02], [3, -894.55, 504.15], [10.74, -901.51, 507.19],
  [16.45, -904.42, 508.97], [18.3, -905.2, 509.08], [28.15, -918.86, 512.39], [42.62, -933.07, 521.1], [44.48, -933.79, 522.12], [20.4, -893.4, 512.78]];
const TILES = [[-8.4, -877, 500.44], [-8, -879, 501.05], [-7.6, -881.2, 501.93], [-6.9, -883.4, 502.84], [-5.9, -885, 503.58], [-4.6, -886.8, 504.32], [-3.2, -888.6, 505.19],
  [3.6, -894.6, 507.15], [5.1, -896.8, 507.91], [6.8, -898.6, 508.63], [9.1, -900.2, 509.51], [11.2, -901.9, 510.39], [13.6, -903.4, 511.35], [15.9, -904.1, 512.06], [17.6, -904, 512.63],
  [20.2, -893.6, 515.72], [20, -894.5, 516.17], [19.7, -895.9, 515.78], [19.2, -897.4, 515], [18.6, -899.5, 513.89], [17.9, -901.5, 512.83],
  [32.4, -922.6, 517.61], [33.6, -923.8, 518.3], [35, -925.2, 519.16], [35.4, -929.5, 520.54], [37.6, -931.9, 522.21], [40.4, -932.9, 523.55], [43.2, -934, 525.02]];
const NO_ROOF = [[-1.6, -892], [25, -914], [28.5, -919.5]];

/** Highest point of the triangles of a part over (x, z), or null. */
function over(part, x, z) {
  let top = null;
  for (let i = 0, P = part.pos; i < P.length; i += 9) {
    const ax = P[i], az = P[i + 2], ux = P[i + 3] - ax, uz = P[i + 5] - az, vx = P[i + 6] - ax, vz = P[i + 8] - az, det = ux * vz - uz * vx;
    if (Math.abs(det) < 1e-9) continue;
    const u = ((x - ax) * vz - (z - az) * vx) / det, v = (ux * (z - az) - uz * (x - ax)) / det;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    const y = P[i + 1] + (P[i + 4] - P[i + 1]) * u + (P[i + 7] - P[i + 1]) * v;
    if (top === null || y > top) top = y;
  }
  return top;
}
const esc = buildEscaliers(data.escaliers, hf);

test('Escaliers du Marché: treads and tiles lie where the laser saw them, no roof over the landing (report 10)', () => {
  const bad = [];
  for (const [x, z, y] of TREADS) { const g = hf.getHeight(x, z); if (Math.abs(g - y) > 0.17) bad.push(`tread at ${x}, ${z}: ${g.toFixed(2)}, measured ${y}`); }
  for (const [x, z, y] of TILES) { const t = over(esc.builder.parts.tiles, x, z); if (t === null || Math.abs(t - y) > 0.25) bad.push(`tiles at ${x}, ${z}: ${t?.toFixed(2)}, measured ${y}`); }
  for (const [x, z] of NO_ROOF) if (over(esc.builder.parts.tiles, x, z) !== null) bad.push(`a roof over ${x}, ${z}`);
  assert.deepEqual(bad, []);
});

test('Escaliers du Marché: roofs are flat across, only the porch at the Rue Pierre-Viret has a ridge, across the stairs (report 10)', () => {
  for (const r of data.escaliers.roofs) {
    const top = r.rows.map((q) => q[4]), k = top.indexOf(Math.max(...top));
    if (r.id === 'V') { assert.ok(k === 1, 'the ridge near the street'); for (let i = 2; i < top.length; i++) assert.ok(top[i] < top[i - 1], 'down with the stairs'); }
    else for (let i = 1; i < top.length; i++) assert.ok(top[i] > top[i - 1], `${r.id}: up with the stairs`);
    for (const [ax, az, bx, bz, y] of r.rows.slice(1, -1)) for (const u of [0.15, 0.5, 0.85]) {
      const x = ax + (bx - ax) * u, z = az + (bz - az) * u, t = Math.min(...E.roofs.filter((q) => q.d.id === r.id).map((q) => q.at(x, z)));
      assert.ok(Math.abs(t - y) < 0.12, `${r.id} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${t.toFixed(2)}, the row lies at ${y}`);
    }
  }
});

test('Escaliers du Marché: nothing floats: posts stand on a wall or the ground and reach the beams, walls reach into the ground', () => {
  assert.ok(E.posts.length > 28, `${E.posts.length} posts`);
  const bad = [], q = {};
  for (const p of E.posts) {
    const on = Math.max(p.wall ?? -Infinity, hf.getHeight(p.x, p.z));
    if (p.foot > on + 0.01) bad.push(`foot of a post ${(p.foot - on).toFixed(2)} m in the air at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    const roof = Math.min(...E.roofs.map((r) => r.at(p.x, p.z)).filter((y) => y > p.foot));
    if (!(Math.abs(p.top - (roof - ROOF)) < 0.02)) bad.push(`no roof on the post at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    if (p.top - p.foot < 0.4 || p.top - p.foot > 3.6) bad.push(`post of ${(p.top - p.foot).toFixed(2)} m at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  }
  for (const w of E.walls) for (const o of w.at) {
    w.f.at(o.s, w.side * (w.f.half + w.thick + 0.25), q);
    if (o.out > hf.getHeight(q.x, q.z) - 0.05) bad.push(`${w.f.id}: the wall ends over the ground at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
    if (o.top < o.y + 0.1) bad.push(`${w.f.id}: wall lower than the treads at ${o.s.toFixed(1)} m`);
  }
  assert.deepEqual(bad, []);
});

test('colliders: a rider goes up and down between walls and posts, and off at the ways to the side', async () => {
  const world = new CollisionWorld(hf), counts = await registerColliders(world, { assets, heightfield: hf });
  assert.ok(counts.posts > 28 && counts.walls > 20, JSON.stringify(counts));
  const q = {}, bad = [];
  for (const { d, f } of E.flights) for (const t of [-0.5, 0, 0.5]) for (let s = 0.2, prev = null; s < f.L; s += 0.2) {
    f.at(s, t, q);
    const g = world.groundAt(q.x, q.z, (prev ?? f.height(s)) + 0.05), c = world.collide(q.x, q.z, 0.45, g.y);
    if (g.onDeck || Math.abs(g.y - f.height(s)) > 0.1) bad.push(`${d.name} at ${s.toFixed(1)} m: ground ${g.y.toFixed(2)}, treads ${f.height(s).toFixed(2)}`);
    if (prev !== null && Math.abs(g.y - prev) > 0.3) bad.push(`${d.name} at ${s.toFixed(1)} m: a step of ${(g.y - prev).toFixed(2)} m`);
    if (c.hit) bad.push(`${d.name} at ${s.toFixed(1)} m, ${t} m off the middle: ${c.id}`);
    prev = g.y;
  }
  // no wall and no post in the ways that join the stairs from the side
  for (const w of data.escaliers.clear) for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const l = Math.hypot(w.pts[i + 2] - w.pts[i], w.pts[i + 3] - w.pts[i + 1]), n = Math.ceil(l / 0.3);
    for (let k = 0; k <= n; k++) {
      const x = w.pts[i] + (w.pts[i + 2] - w.pts[i]) * k / n, z = w.pts[i + 1] + (w.pts[i + 3] - w.pts[i + 1]) * k / n, c = world.collide(x, z, 0.35, hf.getHeight(x, z));
      if (c.hit && String(c.id).startsWith('escaliers')) bad.push(`way ${w.id} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${c.id}`);
    }
  }
  // the wall over the yard holds: nobody falls 6 m
  by.lower.at(12, by.lower.half, q);
  if (!world.collide(q.x, q.z, 0.45, by.lower.height(12)).hit) bad.push('no wall over the yard');
  assert.deepEqual(bad, []);
});

test('render budget: escaliers, fountain and parapets ≤ 60k triangles', () => {
  const e = esc.builder.triangles;
  const p = buildParapets(data.parapets).builder.triangles;
  const f = data.fountains.reduce((s, q) => s + buildFountain(q, hf).builder.triangles, 0);
  assert.ok(e + p + f <= 60000, `triangles ${e} + ${p} + ${f}`);
  assert.ok(e > 2000 && f > 200 && p > 100);
  // a wall whose last stations have no roof over them had no top: one corner was not a number, and the whole parapet mesh had no bounds (w19)
  for (const [name, b] of [['stairs', esc.builder], ['house walls', esc.masonry], ['parapets', buildParapets(data.parapets).builder]]) for (const [m, part] of Object.entries(b.parts)) {
    const bad = (part.pos.array ?? part.pos).findIndex((v) => !Number.isFinite(v));
    assert.equal(bad, -1, `${name} ${m}: corner ${Math.floor(bad / 3)}`);
  }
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

// (w19) laser scan: the buttresses of the belfry keep their depth up to the gallery floor at 556 m; the model stepped back 1 to 2.5 m too early
test('cathedral: the buttresses of the belfry stand out as far as measured', () => {
  const S = [ // face, along from-to, outermost coordinate at 533, 547, 553 m (u west of the crossing negative, v south positive)
    ['W', 14.3, 16.5, [70.4, 70.2, 69.7]], ['S', -65.3, -63.1, [20.7, 20.7, 20.2]], ['S', -54.8, -52.7, [18.8, 18.8, 18.8]], ['E', 14.2, 16.2, [-50.2, -50.2, -50.2]], ['W', 4.6, 6.5, [null, 70.0, 69.2]],
  ];
  for (const near of [true, false]) {
    const parts = Object.values(buildCathedral({ near }).parts);
    for (const [d, a0, a1, want] of S) [533, 547, 553].forEach((y, n) => {
      if (want[n] === null) return;
      let out = -Infinity;
      for (const p of parts) for (let i = 0; i < p.ni; i += 3) {
        const v = [0, 1, 2].map((j) => { const k = 3 * p.idx[i + j], x = p.pos[k] - AXIS.x, z = p.pos[k + 2] - AXIS.z; return [x * AXIS.c + z * AXIS.s, -x * AXIS.s + z * AXIS.c, p.pos[k + 1]]; });
        for (let j = 0; j < 3; j++) { // where the level cuts the edges
          const A = v[j], B = v[(j + 1) % 3];
          if ((A[2] - y) * (B[2] - y) >= 0) continue;
          const t = (y - A[2]) / (B[2] - A[2]), u = A[0] + t * (B[0] - A[0]), w = A[1] + t * (B[1] - A[1]);
          const along = d === 'S' ? u : w, o = d === 'S' ? w : d === 'E' ? u : -u;
          if (along > a0 - 0.3 && along < a1 + 0.3 && o < want[n] + 4) out = Math.max(out, o);
        }
      }
      assert.ok(Math.abs(out - want[n]) < 0.35, `${near ? 'near' : 'far'}: ${d} ${a0} at ${y} m stands at ${out.toFixed(2)}, measured ${want[n]}`);
    });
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

test('camera ceiling: under the roofs of the Escaliers only, at the underside of the beams', () => {
  const f = escaliersCeiling(data.escaliers, hf), q = {};
  for (const [name, s] of [['lower', 8], ['lower', 28], ['viret', 5], ['middle', 3], ['upper', 6]]) {
    by[name].at(s, 0, q);
    const y = f(q.x, q.z), over = y - by[name].height(s);
    assert.ok(y !== null && over > 2 && over < 3.4, `${name} at ${s} m: ${over} m over the treads`);
  }
  by.lower.at(8, 4, q); assert.equal(f(q.x, q.z), null);
  assert.equal(f(-1.6, -892), null); assert.equal(f(0, 0), null);
});

test('near group: at most 9 materials in total (draw calls)', () => {
  const near = new Set([...Object.keys(esc.builder.parts), ...data.fountains.flatMap((q) => Object.keys(buildFountain(q, hf).builder.parts))]), c = buildParapets(data.parapets).builder;
  assert.ok(near.size + Object.keys(c.parts).length <= 9, `draw calls ${near.size} + ${Object.keys(c.parts).length}`);
});

test('Fontaine de la Justice: a figure of life size on a column of 1.9 m, looking west to the town hall, one skin without corners (report 71)', () => {
  const f = data.fountains[0], { builder: b, y } = buildFountain(f, hf), { pos, nrm, col } = b.parts.paint;
  let top = -Infinity, sharp = 0, faces = 0; const blind = [], gown = [];
  const veil = rgb('#eeebe4'), blue = rgb('#2f74be'), is = (i, q) => Math.hypot(col[i] - q[0], col[i + 1] - q[1], col[i + 2] - q[2]) < 1e-6;
  for (let i = 0; i < pos.length; i += 3) {
    if (pos[i + 1] < y + 4.1) continue;                                 // the figure
    top = Math.max(top, pos[i + 1]);
    if (is(i, veil) && pos[i + 1] > y + 5.55) blind.push([pos[i] - f.x, pos[i + 2] - f.z]);
    if (is(i, blue)) gown.push(Math.hypot(pos[i] - f.x, pos[i + 2] - f.z));
    if (i % 9 === 0) { faces++; const n = (k) => [nrm[k], nrm[k + 1], nrm[k + 2]], [p, q, r] = [n(i), n(i + 3), n(i + 6)]; if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-9 && Math.hypot(p[0] - r[0], p[1] - r[1], p[2] - r[2]) < 1e-9) sharp++; }
  }
  assert.ok(top - y > 5.7 && top - y < 6.05, `top ${(top - y).toFixed(2)} m over the platform (photo: 5.8 to the head, the tip of the sword above it; it was 8.2)`);
  assert.ok(faces > 4000 && sharp < 0.05 * faces, `${sharp} of ${faces} faces are flat`);
  assert.ok(blind.length > 100, 'she wears a blindfold');
  // from behind to before her eyes: the nose stands out over the band in the west
  const nose = []; for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] > y + 5.6 && pos[i + 1] < y + 5.68 && is(i, rgb('#cfa288'))) nose.push(pos[i] - f.x);
  assert.ok(Math.min(...nose) < -0.085 && Math.max(...nose) < 0.09, `face from ${Math.min(...nose).toFixed(3)} to ${Math.max(...nose).toFixed(3)} m east of the axis`);
  assert.ok(Math.max(...gown) > 0.3, 'the skirt falls wide behind');
  assert.ok(b.triangles < 21_500, `${b.triangles}`);
});
