// hero-ouchy: Château d'Ouchy, Place de la Navigation clock-tower building, Beau-Rivage Palace, Hôtel d'Angleterre,
// Maison Panchaud. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders, DATA_FILE } from '../src/world/hero-ouchy/colliders.js';
import { buildBuilding, decodeBuilding, PATTERNS, ROOF } from '../src/world/hero-ouchy/build.js';
import { wallsOf } from '../src/world/hero-ouchy/avenue.js';
import { PLAN, wallOf } from '../src/world/hero-ouchy/port.js';
import { LINK, GABLE, frontFrame } from '../src/world/hero-ouchy/chateau.js';
import { panchaudWalls, at as panchaudAt } from '../src/world/hero-ouchy/panchaud.js';
import { LAKE, DOME, lakeAt, lakeUC } from '../src/world/hero-ouchy/beaurivage.js';
import { SQ, squareAt, squareUC } from '../src/world/hero-ouchy/navigation.js';
import { CLAY, subtractRects } from '../src/world/hero-ouchy/geom.js';
import { patternPixels } from '../src/world/hero-ouchy/materials.js';

const data = await assets.loadJSON(DATA_FILE);
for (const b of data.buildings) decodeBuilding(b);
const byKey = Object.fromEntries(data.buildings.map((b) => [b.key, b]));

test('ouchy.json: every building, ids / parts to hide, features near the real buildings', () => {
  assert.deepEqual(byKey.chateau.ids, [2692]);
  assert.deepEqual(byKey.navigation.ids, [2656]);
  assert.deepEqual(byKey.beaurivage.ids, [2610, 3272]); // with the shelter beside it, which the model draws too
  assert.deepEqual(byKey.panchaud.ids, [2652]);
  assert.deepEqual(byKey.annex.ids, [2659]);
  // Place du Port: the row draws itself (port.js); it hides the corner block and two parts of the hotel's block
  assert.equal(byKey.port.model, 'port');
  assert.equal(byKey.port.ids.length, 1);
  assert.equal(byKey.port.parts.length, 2);
  for (const p of byKey.port.parts) assert.equal(p.id, byKey.angleterre.parts[0].id, 'same block as the Angleterre');
  // the Angleterre is part of the merged block 2667: partial hide with a ring around its centroid only
  const ang = byKey.angleterre;
  assert.deepEqual(ang.ids, []);
  assert.equal(ang.parts.length, 1);
  assert.equal(ang.parts[0].id, 2667);
  assert.ok(Math.hypot(ang.center[0] + 449, ang.center[1] - 761) < 10, 'Angleterre centre');
  assert.ok(ang.windows.length > 40 && ang.dormers.length > 6 && ang.balconies.length === 1);
  const br = byKey.beaurivage;
  assert.ok(Math.hypot(br.center[0] + 297, br.center[1] - 697) < 15, 'Beau-Rivage centre');
  assert.ok(br.windows.length > 300 && br.domes.length === 1 && br.dormers.length > 20);
  assert.ok(br.planes.some((p) => p.kind === 'slate'), 'slate mansards');
  const c = byKey.chateau;
  assert.ok(Math.hypot(c.center[0] + 515, c.center[1] - 824) < 15, 'château centre');
  assert.ok(c.windows.length > 80 && c.dormers.length > 10 && c.turrets.length === 3 && c.ivy.length >= 1);
  assert.ok(byKey.navigation.spire && byKey.navigation.spire.pts.length === 4, 'clock tower spire');
  for (const b of data.buildings) {
    for (const w of b.windows) assert.ok(w[0] >= 0 && w[0] < b.facets.length, 'window facet');
    for (const d of b.dormers) assert.ok(d[5] >= 0 && d[5] < b.planes.length, 'dormer plane');
    // facet normals are stored precisely enough for ~1 km coordinates (rounding moved windows off their holes)
    for (const f of b.facets) assert.ok(Math.abs(Math.hypot(f.n[0], f.n[1]) - 1) < 1e-5);
  }
});

test('the four houses of the Navigation block are told apart by where their walls stand, not by numbers that move with every build (report 74)', () => {
  const b = byKey.navigation, { at, off } = wallsOf(b), n = Object.values(at);
  assert.equal(new Set(n).size, n.length, 'a wall of its own for each');
  assert.ok(off < 2.5, `the worst of them is ${off.toFixed(1)} m off`);
  // the Aulac's front ends where the White Horse begins: no cornice over the lower house
  const f = b.facets[at.front], h = b.facets[at.horse];
  assert.ok(f.y[1] > 394 && f.u[1] - f.u[0] < 50 && Math.abs(f.n[0] - 1) < 0.01 && h.n[0] > 0.99, 'front on the avenue');
  const shuffled = { ...b, facets: [...b.facets].reverse() }, again = wallsOf(shuffled).at;
  for (const k of Object.keys(at)) assert.equal(shuffled.facets[again[k]], b.facets[at[k]], k);
});

test('geometry: budgets per building (near 3k–150k, far ≤ 20k triangles, ≤ 4 materials), whole layer near ≤ 345k', () => {
  let total = 0;
  for (const b of data.buildings) {
    const t0 = performance.now();
    const near = buildBuilding(b, 'near'), far = buildBuilding(b, 'far');
    const ms = performance.now() - t0;
    assert.ok(near.triangles > 3000 && near.triangles <= 150000, `${b.key} near ${near.triangles}`);
    assert.ok(far.triangles <= 20000 && far.triangles < near.triangles / 4, `${b.key} far ${far.triangles}`);
    total += near.triangles;
    assert.ok(Object.keys(near.parts).length <= 4 && Object.keys(far.parts).length <= 4);
    for (const B of [near, far]) for (const p of Object.values(B.parts)) {
      assert.equal(p.pos.length / 3, p.uv.length / 2);
      assert.equal(p.pos.length, p.col.length);
      assert.ok(p.pos.every(Number.isFinite) && p.nrm.every(Number.isFinite) && p.uv.every(Number.isFinite), `${b.key} finite`);
    }
    assert.ok(ms < 1500, `${b.key} build ${ms} ms`);
  }
  assert.ok(total <= 345000, `layer near ${total}`);
});

test('data: compact and small', async () => {
  const fs = await import('node:fs');
  const bytes = fs.statSync(new URL('../public/data/hero-ouchy/ouchy.json', import.meta.url)).size;
  assert.ok(bytes < 440 * 1024, `ouchy.json ${bytes} B`);
  for (const b of data.buildings) assert.ok(b.pos instanceof Int16Array && b.pos.length === b.tri.length * 3, `${b.key} pos`);
});

test('window cutting: polygon minus rectangles keeps the right area', () => {
  const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
  const tri = [[0, 0], [10, 0], [10, 10]];
  const pieces = subtractRects(tri, [[2, 4, 3, 6], [6, 8, 1, 2]]);
  assert.ok(Math.abs(pieces.reduce((s, p) => s + area(p), 0) - 47.5) < 1e-9);
  // openings that share an edge, or end on a corner of the wall, lose nothing (a corner on the cut went missing: a slit in the wall, w19)
  const wall = [[0, 0], [8, 0], [8, 9], [0, 9]], openings = [[0.35, 3.85, 1.35, 3.35], [0.775, 1.625, 4.05, 5.25], [0.35, 1.2, 6, 7], [0, 0.35, 6, 7], [7.65, 8, 8, 9]];
  const left = subtractRects(wall, openings).reduce((s, p) => s + area(p), 0), want = 72 - openings.reduce((s, r) => s + (r[1] - r[0]) * (r[3] - r[2]), 0);
  assert.ok(Math.abs(left - want) < 1e-9, `${left} of ${want} m2`);
  const cut = subtractRects([[0, 0], [2, 2], [4, 0], [2, -2]], [[2, 5, -3, 3]]).reduce((s, p) => s + Math.abs(area(p)), 0);
  assert.ok(Math.abs(cut - 4) < 1e-9, `half a diamond: ${cut} of 4 m2`);
});

// (w28) the clay of every house is its own: colour on the aerial photo, by the rule of pipeline/buildings/README.md, "Roofs"
test('clay tiles: each house has the tone that the aerial photo shows, none the red of a new brick', () => {
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, hex = (h) => [1, 3, 5].map((k) => lin(parseInt(h.slice(k, k + 2), 16)));
  const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], warmth = (c) => (c[0] - c[2]) / light(c);
  const px = patternPixels(), at = PATTERNS.indexOf('terracotta') * 64 * 128 * 4, mean = [0, 0, 0];
  for (let i = at; i < at + 64 * 128 * 4; i += 4) for (let k = 0; k < 3; k++) mean[k] += lin(px[i + k]) / (64 * 128);
  mean.forEach((v, k) => assert.ok(Math.abs(v / CLAY[k] - 1) < 0.03, `the pattern has the mean ${mean.map((q) => q.toFixed(3))}, CLAY says ${CLAY.map((q) => q.toFixed(3))}`));
  const wrong = [];
  for (const [key, x, z, want] of [['angleterre', -446, 765, '#a6775b'], ['angleterre', -449, 756, '#98705a'], ['annex', -429.5, 755, '#8c6a55'], ['panchaud', -395, 743, '#bc9278'], ['panchaud', -400, 749, '#775c4a'],
    ['port', -497, 762, '#8a6c5d'], ['port', -490, 766, '#806656'], ['port', -483, 771, '#4e4140'], ['port', -466, 770, '#967460'], ['navigation', -612, 739, '#b49075'], ['navigation', -528.5, 700, '#a0745c']]) {
    let top = null;
    const P = buildBuilding(byKey[key], 'near').parts.roof;
    for (let t = 0; t < P.pos.length / 9; t++) {
      const y = topOf([P.pos.slice(9 * t, 9 * t + 9)], x, z);
      if (y > (top?.y ?? -Infinity)) top = { y, t };
    }
    assert.ok(top, `${key}: a roof at ${x}, ${z}`);
    assert.deepEqual([P.k[6 * top.t], PATTERNS[P.k[6 * top.t + 1]]], [ROOF.tile, 'terracotta'], `${key} ${x}, ${z}: clay tiles`);
    const c = mean.map((v, k) => v * P.col[9 * top.t + k]), w = hex(want), q = light(c) / light(w), d = warmth(c) - warmth(w);
    if (q < 1 / 1.2 || q > 1.2 || Math.abs(d) > 0.2) wrong.push(`${key} ${x}, ${z}: light x ${q.toFixed(2)}, warmth ${d.toFixed(2)}`);
  }
  assert.deepEqual(wrong, []);
});

test('tile patterns: one texel per tile, every pattern filled', () => {
  const px = patternPixels();
  assert.equal(px.length % (64 * 128 * 4), 0);
  for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) assert.fail('alpha');
});

test('colliders: the entrance of the castle and the Beau-Rivage are solid, the quay, the park and the car park west of the castle stay free', async () => {
  const hf = await Heightfield.load();
  const world = new CollisionWorld();
  const r = await registerColliders(world, { assets, heightfield: hf });
  assert.equal(r.colliders, 5); // with the garden steps of the Maison Panchaud
  // Beau-Rivage (no generic footprint collider): Palace wing, 1861 wing and rotunda are solid; the park south of it,
  // the quay and the Chemin de Beau-Rivage north of it are free
  for (const [x, z] of [[-350, 700], [-260, 682], [-302, 715]]) assert.ok(world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `solid ${x},${z}`);
  for (const [x, z] of [[-300, 760], [-300, 800], [-300, 655]]) assert.ok(!world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `free ${x},${z}`);
  // portal and tubs stand before the surveyed outline; the pavement before them is free (report 121)
  const { F, L } = frontFrame(LINK), at = (u, c) => { const p = F(u, 0, c); return world.insideSolid(p[0], p[2], hf.getHeight(p[0], p[2]) + 0.5); };
  for (const [u, c] of [[0, 0.5], [2.8, 0.7], [-2.8, 0.7], [-5, 0.2], [5, 0.2]]) assert.ok(at(u, c), `solid ${u}, ${c}`);
  for (let u = -LINK.mid; u < L - LINK.mid; u += 0.5) assert.ok(!at(u, 1.3), `free ${u}`);
  // no veranda along the west front: the laser of 2025 has only the ground there (384 of 395 points), photos show parked cars
  assert.equal(byKey.chateau.pavilions.length, 0);
  for (const [x, z] of [[-530.5, 827], [-532, 831], [-528, 822]]) assert.ok(!world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `free ${x},${z}`);
});

// ---- the row at the Place du Port (w19, report 61: "building seems half cut")
const portTris = (lod) => Object.values(buildBuilding(byKey.port, lod).parts).flatMap(({ pos: P }) => Array.from({ length: P.length / 9 }, (_, i) => P.slice(9 * i, 9 * i + 9)));
function topOf(T, x, z) {
  let best = -Infinity;
  for (const P of T) {
    const x1 = P[0] - x, z1 = P[2] - z, x2 = P[3] - x, z2 = P[5] - z, x3 = P[6] - x, z3 = P[8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    best = Math.max(best, (a * P[1] + b * P[4] + c * P[7]) / (a + b + c));
  }
  return best;
}
test('Place du Port: roofs of the seven houses and the veranda lie on the laser of 2025 (0.3 m)', () => {
  const laser = [[-503.4, 761.5, 382.98], [-501, 761, 384.48], [-493.5, 761.5, 384.95], [-497.5, 771.5, 385.39], [-500.2, 774.5, 382.63], [-491.5, 774.8, 388.91], [-491.5, 768.5, 387.85], [-487, 775.5, 383.25],
    [-487.2, 770.2, 383.91], [-483.5, 772.5, 388.0], [-479, 770.5, 390.76], [-477.8, 777.2, 389.02], [-485, 762.5, 388.23], [-481, 763, 388.28], [-472, 770.9, 387.03], [-471.6, 775.2, 386.46], [-466.9, 772.6, 386.49],
    [-463.5, 772.4, 384.46], [-474, 765.5, 386.32], [-466, 776.5, 377.47], [-470.5, 779, 377.47]];
  const T = portTris('near');
  for (const [x, z, y] of laser) assert.ok(Math.abs(topOf(T, x, z) - y) < 0.3, `(${x}, ${z}): ${topOf(T, x, z).toFixed(2)}, laser ${y}`);
});
test('Place du Port: every front stands on the pavement, no wall ends in the air', async () => {
  const hf = await Heightfield.load();
  for (const lod of ['near', 'far']) {
    const T = portTris(lod);
    for (const k of ['avenue', 'corner', 'a', 'b', 'c', 'hotel', 'hotelW', 'hotelN', 'resto', 'crepe']) {
      const w = wallOf(...PLAN[k]);
      for (let u = 0.1; u < w.L; u += 0.25) { // some piece of the front reaches below the ground here
        const [x, , z] = w.P(u, 0, 0), y = hf.getHeight(...((p) => [p[0], p[2]])(w.P(u, 0, 0.5)));
        const low = Math.min(...T.map((P) => { const f = [0, 3, 6].map((i) => [(P[i] - x) * w.nx + (P[i + 2] - z) * w.nz, (P[i] - x) * w.tx + (P[i + 2] - z) * w.tz, P[i + 1]]); return f.every((q) => Math.abs(q[0]) < 0.4) && Math.min(...f.map((q) => q[1])) < 0.02 && Math.max(...f.map((q) => q[1])) > -0.02 ? Math.min(...f.map((q) => q[2])) : Infinity; }));
        assert.ok(low < y + 0.02, `${lod} ${k} at ${u.toFixed(1)}: ${(low - y).toFixed(2)} m over the ground`);
      }
    }
  }
});
test('Place du Port: the veranda and the outside stair are solid, the pavement before them is free', async () => {
  const hf = await Heightfield.load(), world = new CollisionWorld();
  await registerColliders(world, { assets, heightfield: hf });
  for (const [x, z] of [[-468, 778.5], [-461, 776.5], [-500.4, 774.5]]) assert.ok(world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `solid ${x}, ${z}`);
  for (const [x, z] of [[-468, 782.5], [-461, 781], [-502.5, 774.5], [-478, 781]]) assert.ok(!world.insideSolid(x, z, hf.getHeight(x, z) + 0.5), `free ${x}, ${z}`);
});

// ---- the street side of the Château d'Ouchy (w19, report 121: "model is not accurate")
const castle = Object.fromEntries(['near', 'far'].map((l) => [l, buildBuilding(byKey.chateau, l).parts]));
/** Everything a ray meets that looks at a front from the street: [[distance before the front, part], …], the nearest first. */
function hits(parts, { F, N }, a, y) {
  const o = F(a, y, 30), out = [];
  for (const [m, { pos: P }] of Object.entries(parts)) for (let i = 0; i < P.length; i += 9) {
    const e = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]], f = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]], d = [-N[0], 0, -N[2]];
    const h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(det) < 1e-9) continue;
    const s = [o[0] - P[i], o[1] - P[i + 1], o[2] - P[i + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
    const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
    out.push([30 - (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det, m]);
  }
  return out.filter(([c]) => c < 30).sort((p, q) => q[0] - p[0]);
}
test('Château d’Ouchy: the portal stands in the link and its arch is open to the glass doors', () => {
  const W = frontFrame(LINK), G = LINK.ground;
  for (const lod of ['near', 'far']) {
    for (const a of [-1.2, -0.3, 0.9]) { const [c, m] = hits(castle[lod], W, a, G + 1.3)[0]; assert.equal(m, 'glass', `${lod} at ${a}: ${m}`); assert.ok(LINK.front - c > 0.5, `${lod}: the glass lies ${(LINK.front - c).toFixed(2)} m deep`); }
    for (const a of [-2.2, 2.2]) { const [c, m] = hits(castle[lod], W, a, G + 2.5)[0]; assert.equal(m, 'stone'); assert.ok(Math.abs(c - LINK.front) < 0.06, `${lod} jamb at ${c.toFixed(2)}`); }
    const top = topOf(Object.values(castle[lod]).flatMap(({ pos: P }) => Array.from({ length: P.length / 9 }, (_, i) => P.slice(9 * i, 9 * i + 9))), ...((p) => [p[0], p[2]])(W.F(-1.95, 0, 0.4)));
    assert.ok(Math.abs(top - 379.5) < 0.15, `end post ${top.toFixed(2)}, laser 379.5`);
  }
  for (const a of [-3.69, 3.69]) assert.equal(hits(castle.near, W, a + 0.12, G + 1.8)[0][1], 'glass', 'triple window');
  for (const a of [-5.8, 5.88]) assert.equal(hits(castle.near, W, a + 0.1, G + 1.2)[0][1], 'paint', 'small door');
});
test('Château d’Ouchy: the north-west house has one gable on the street, as high as the laser has it, and nothing hangs in front of it', () => {
  const c = byKey.chateau, W = frontFrame(GABLE), front = c.facets.map((f, i) => [f, i]).filter(([f]) => f.n[0] * W.N[0] + f.n[1] * W.N[2] > 0.99 && Math.abs(GABLE.a[0] * f.n[0] + GABLE.a[1] * f.n[1] - f.d) < 0.3).map(([, i]) => i);
  assert.ok(front.length >= 1); assert.equal(c.dormers.filter((d) => front.includes(d[0])).length, 0, 'no dormers beside it');
  assert.ok(Math.abs(GABLE.tip - 385.35) < 0.15);
  for (const lod of ['near', 'far']) for (const [a, y] of [[0, 384.4], [-1.3, 382.6], [1.3, 382.6], [0, 381.7], [1.2, 381.8]]) { const [o, m] = hits(castle[lod], W, GABLE.u + a, y)[0]; assert.equal(m, 'stone', `${lod} ${a} ${y}`); assert.ok(o < 0.2, `${lod} ${a} ${y}: ${o.toFixed(2)}`); }
  for (const a of [-3, 3]) assert.ok(!hits(castle.near, W, GABLE.u + a, 384.4).some(([o]) => o > -0.5), 'roof, no wall, beside it');
});
test('Château d’Ouchy: turrets where the laser of 2025 has them, none at the south-west corner', () => {
  const T = Object.values(castle.near).flatMap(({ pos: P }) => Array.from({ length: P.length / 9 }, (_, i) => P.slice(9 * i, 9 * i + 9)));
  const stair = byKey.chateau.turrets.find((t) => t.sides === 8); assert.ok(stair && Math.hypot(stair.x + 506.9, stair.z - 827.3) < 0.3);
  // height over the stair turret: near its axis, half way out, at the eaves
  for (const [x, z, y] of [[-506.75, 827.75, 398.6], [-508.2, 827.0, 395.2], [-507.2, 825.6, 393.6]]) assert.ok(Math.abs(topOf(T, x, z) - y) < 1.2, `${topOf(T, x, z).toFixed(1)}, laser ${y}`);
  for (const [x, z] of [[-530.3, 836.2], [-530.6, 836.6]]) assert.ok(topOf(T, x, z) < 387.5, `south-west corner ${topOf(T, x, z).toFixed(1)}`);
  assert.ok(topOf(T, -502.6, 845.2) > 391, 'south-east corner');
});

test('Maison Panchaud: two storeys and a mansard, every window of the bow is there, walls and roof on the laser of 2025', () => {
  const W = panchaudWalls(), bow = W.filter((w) => w[0] === 'bow');
  assert.equal(bow.length, 9);
  assert.equal(bow.reduce((n, w) => n + w[4].length, 0), 3, 'three windows in the bow');
  for (let i = 0; i < W.length; i++) assert.ok(Math.hypot(W[i][2][0] - W[(i + 1) % W.length][1][0], W[i][2][1] - W[(i + 1) % W.length][1][1]) < 0.02, 'the outline is closed');
  const B = buildBuilding(byKey.panchaud, 'near'), top = (x, z) => highest(B, x, z);
  // ridge, long slope, flat tops of the dormers east and in the bow, attic on the garden side, hipped end in the south [u, v, y]
  for (const [u, v, y] of [[0.2, 0, 391.5], [2.8, 0, 389.45], [6.4, -6, 387.25], [9.2, 0, 387.2], [-6.5, 0, 388.2], [0, -8, 387.75], [0, 9.2, 387.3]]) {
    const h = top(...panchaudAt(u, v)); assert.ok(Math.abs(h - y) < 0.35, `${u},${v}: ${h.toFixed(2)} instead of ${y}`);
  }
});

test('Beau-Rivage: five parts of the lake front stand on the laser of 2025, with nothing of the shell before them', () => {
  const b = byKey.beaurivage;
  assert.ok(b.lake && b.lakeGone.length > 5);
  for (const f of b.lakeGone) assert.ok(!b.windows.some((w) => w[0] === f), 'no window on a wall that is gone');
  for (let i = 0; i < b.pos.length; i += 9) { // no wall of the shell before the new front
    const p = [0, 3, 6].map((k) => [b.origin[0] + b.pos[i + k] / 100, b.origin[1] + b.pos[i + k + 1] / 100, b.origin[2] + b.pos[i + k + 2] / 100]), q = p.map((v) => lakeUC(v[0], v[2]));
    for (const f of LAKE.parts) assert.ok(!(q.every(([u, c]) => u > f.u[0] && u < f.u[1] && c > f.c + 0.02 && c < 12) && Math.max(...p.map((v) => v[1])) > 389), 'shell before the front');
  }
  const P = LAKE.parts; assert.deepEqual(P.map((p) => p.win.length), [3, 4, 5, 4, 3]);
  for (let i = 1; i < P.length; i++) assert.equal(P[i].u[0], P[i - 1].u[1]);
  for (const p of P) for (const u of p.win) assert.ok(u - 0.9 > p.u[0] && u + 0.9 < p.u[1], 'window inside its part');
  const B = buildBuilding(b, 'near');
  for (const [u, c, y] of [[-10, 8, 387.25], [8, 7.5, 387.7], [23, 8, 387.25], [-0.6, 5.2, 404.9], [36, 5.6, 399.6]]) { const h = highest(B, ...lakeAt(u, c)); assert.ok(Math.abs(h - y) < 0.4, `${u},${c}: ${h.toFixed(2)} instead of ${y}`); }
  for (const [r, y] of [[8.6, 391.9], [6.5, 394.6], [3.7, 398.0]]) { const a = 0.2445 + Math.PI / 2 + Math.PI / 8 + 0.12, h = highest(B, DOME.x + r * Math.cos(a), DOME.z + r * Math.sin(a)); assert.ok(Math.abs(h - y) < 0.5, `dome at ${r}: ${h.toFixed(2)} instead of ${y}`); }
});

test('Place de la Navigation: stone base, veranda and loggia stand on the laser of 2025, round heads only under the eaves, nothing of the shell before the front', () => {
  const b = byKey.navigation, o = b.origin;
  for (let t = 0; t < b.tri.length / 3; t++) {
    const q = [0, 1, 2].map((i) => squareUC(o[0] + b.pos[9 * t + 3 * i] / 100, o[2] + b.pos[9 * t + 3 * i + 2] / 100)), y = [0, 1, 2].map((i) => o[1] + b.pos[9 * t + 3 * i + 1] / 100);
    if (b.tri[3 * t] !== 9 && q.every(([u, c]) => u > -19 && u < 26.6 && c > 2.9)) assert.fail(`shell before the front at ${q[0].map((v) => v.toFixed(1))}, ${y[0].toFixed(1)}`);
  }
  const plan = b.windows.filter((w) => w[5] === 'arch' && !b.facets[w[0]].r); // (the Aulac's front on the avenue has storeys of its own)
  for (const w of plan) assert.ok(w[2] > 390, `round head at ${w[2]}, below the top floor`);
  assert.ok(plan.length > 10, 'round heads on the top floor');
  const low = b.facets.findIndex((f) => f.r === 'riviera' && f.u[1] - f.u[0] > 12); // the low yellow house: its front has three rows of shuttered windows over the shops
  assert.equal(new Set(b.windows.filter((w) => w[0] === low).map((w) => w[2])).size, 4);
  const B = buildBuilding(b, 'near');
  for (const [u, c, y] of [[-4.6, 5.5, 384.2], [13, 5.5, 380.6], [0, 5.0, 394.7]]) { const h = highest(B, ...squareAt(u, c)); assert.ok(Math.abs(h - y) < 0.6, `${u},${c}: ${h.toFixed(2)} instead of ${y}`); }
  for (const u of [...SQ.west, ...SQ.east]) assert.ok(u - 0.8 > SQ.u[0] && u + 0.8 < SQ.u[1], 'axis inside the front');
});

/** Height of the topmost triangle over a point. */
function highest(B, x, z) {
  let best = -1e9;
  for (const { pos: p } of Object.values(B.parts)) for (let i = 0; i < p.length; i += 9) {
    const d = (p[i + 5] - p[i + 8]) * (p[i] - p[i + 6]) + (p[i + 6] - p[i + 3]) * (p[i + 2] - p[i + 8]); if (Math.abs(d) < 1e-9) continue;
    const a = ((p[i + 5] - p[i + 8]) * (x - p[i + 6]) + (p[i + 6] - p[i + 3]) * (z - p[i + 8])) / d, c = ((p[i + 8] - p[i + 2]) * (x - p[i + 6]) + (p[i] - p[i + 6]) * (z - p[i + 8])) / d;
    if (a >= -1e-6 && c >= -1e-6 && a + c <= 1 + 1e-6) best = Math.max(best, a * p[i + 1] + c * p[i + 4] + (1 - a - c) * p[i + 7]);
  }
  return best;
}
