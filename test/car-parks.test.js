// The mouths of eleven public car parks (w20): Bellefontaine, Hôpitaux, Chauderon, Rôtillon, Centre (both ramps), Borde, Navigation, Valentin, Saint-François, Métropole. Each stood shut: a retaining wall, a garage door, shop windows, a ramp that ran up into the square.
// Heights and places were read from the laser survey of 2025 and from photos of the city once and written down here. Reads public/data and pipeline/*.json only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { PARKS, HOLES, parkFrame, within, wallBodies, inMouth, goneShops } from '../src/world/hero-palud/car-parks-plan.js';
import { buildPark, parkCeiling } from '../src/world/hero-palud/car-parks.js';
import { parseWalls } from '../src/world/walls/format.js';
import { withOpenings } from '../src/world/subways/openings.js';
import { parseNetwork } from '../src/world/traffic/format.js';
import { parseSigns, hiddenSigns } from '../src/world/signs/format.js';
import { isHiddenAt, partsById } from '../src/world/buildings/hide.js';
import { canWrite } from '../src/world/hero-palud/capitole-text.js';

const { world, heightfield: hf } = await loadWorld(), read = (p) => fs.readFileSync(new URL(p, import.meta.url)), KEYS = Object.keys(PARKS);
const frames = Object.fromEntries(KEYS.map((k) => [k, parkFrame(k)])), at = (k, u, c) => { const p = frames[k](u, 0, c); return [p[0], p[2]]; }, uc = (k, x, z) => { const q = frames[k].inv([x, 0, z]); return [q[0], q[2]]; };
const make = (k, lod) => { const B = new Builder(); buildPark(B, k, { lod }); return B; }, near = Object.fromEntries(KEYS.map((k) => [k, make(k, 'near')])), far = Object.fromEntries(KEYS.map((k) => [k, make(k, 'far')]));
const tris = (B) => Object.values(B.parts).flatMap(({ pos: P, col }) => Array.from({ length: P.length / 9 }, (_, i) => ({ v: [0, 3, 6].map((q) => [P[9 * i + q], P[9 * i + q + 1], P[9 * i + q + 2]]), col: col.slice(9 * i, 9 * i + 3) })));
const cut = (x, z, y) => HOLES.some(([x0, z0, x1, z1, w, t, low]) => { const L = Math.hypot(x1 - x0, z1 - z0), a = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / L, b = ((z - z0) * (x1 - x0) - (x - x0) * (z1 - z0)) / L; return a >= 0 && a <= L && Math.abs(b) <= w && y < t && y > low; });

test('the fronts stand where the laser saw them, as high as there', () => {
  // a point of the front, height of its upper edge, of the street before it
  const seen = { parkBellefontaine: [[376.2, -285.7], 13.25, 486.3, 482.1], parkHopitaux: [[870.55, -1204.2], 6.9, 585.35, 579.9], parkChauderon: [null, 0, 490.2, 482.88], parkRotillon: [[109.25, -739.6], 0.95, 490.2, 487.45], parkCentre: [[-585.1, -870.9], 4.6, 480.3, 477.3],
    parkBorde: [[-53.2, -1413.6], 7, 525.6, 516.2], parkNavigation: [[-846.5, 669.2], 8.7, 376.6, 372.5], parkValentin: [[-170.5, -1072.6], 17.4, 512.95, 509.2], parkCentreOuest: [[-647.7, -852], 4.5, 480.1, 477.1], parkSaintFrancois: [[-257.8, -655.9], 3.35, 497.4, 494.4], parkMetropole: [[-462.9, -875.6], 29.3, 484.5, 479.45] };
  assert.deepEqual(KEYS.sort(), Object.keys(seen).sort());
  for (const [k, [p, u, top, street]] of Object.entries(seen)) {
    const P = PARKS[k]; if (p) { const q = at(k, u, 0); assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.4, `${k}: ${q}`); }
    assert.ok(Math.abs(P.top - top) < 0.1, `${k}: top ${P.top}`); assert.ok(Math.abs(P.floor(u, 0) - street) < 0.2, `${k}: floor ${P.floor(u, 0)}`); assert.ok(P.ceil - P.floor(...P.way.at(-1)) > 1.9, `${k}: too low inside`);
  }
});

/** Rides along [[u, c], …] of a mouth, steering for the next point. */
function ride(k, W, y0) {
  const [x, z] = at(k, ...W[0]), [x1, z1] = at(k, ...W[1]), s = createBikeState({ x, z, y: world.groundAt(x, z, y0).y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world); let i = 1, deep = Infinity;
  for (let n = 0; n < 120 * 60 && i < W.length; n++) {
    const [tx, tz] = at(k, ...W[i]); if (Math.hypot(tx - s.x, tz - s.z) < 0.9) { i++; continue; }
    let e = Math.atan2(tx - s.x, -(tz - s.z)) - s.heading; e = Math.atan2(Math.sin(e), Math.cos(e)); stepBike(s, { throttle: s.speed > 3 ? 0 : 0.6, steer: Math.max(-1, Math.min(1, 2.5 * e)), brake: 0, boost: false }, 1 / 120, world); deep = Math.min(deep, uc(k, s.x, s.z)[1]);
  }
  return { ok: i === W.length, s, deep, where: `${uc(k, s.x, s.z).map((v) => v.toFixed(1))} by ${s.lastHit?.id}` };
}
for (const k of KEYS) test(`${k}: one rides in, at least 5 m, and out again`, () => {
  const P = PARKS[k], W = P.way, a = ride(k, W, hf.getHeight(...at(k, ...W[0])) + 0.3); assert.ok(a.ok, `in: stopped at ${a.where}`); assert.ok(a.deep < -5, `only to ${a.deep}`); assert.ok(within(P.ring, ...uc(k, a.s.x, a.s.z)), 'not in the hall');
  assert.ok(Math.abs(a.s.y - P.floor(...W.at(-1))) < 0.25, `at ${a.s.y}, floor ${P.floor(...W.at(-1))}`);
  const b = ride(k, [...W].reverse(), P.floor(...W.at(-1)) + 0.3); assert.ok(b.ok, `out: stopped at ${b.where}`); assert.ok(Math.abs(b.s.y - hf.getHeight(b.s.x, b.s.z)) < 0.25, 'not on the street');
});

test('pillars, back and side walls and closed arms are solid', () => {
  for (const k of KEYS) {
    const P = PARKS[k], hit = (u, c) => world.collide(...at(k, u, c), 0.3, P.floor(u, c)).hit;
    for (const [u, c, r] of P.pillars) assert.ok(hit(u + r, c), `${k}: pillar ${u}, ${c}`);
    for (const i of P.shut) { const a = P.ring[i], b = P.ring[(i + 1) % P.ring.length]; for (const f of [0.15, 0.5, 0.85]) assert.ok(hit(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f), `${k}: wall ${i} at ${f}`); }
    if (P.arms) for (const [a, b] of P.arms.slice(1)) assert.ok(hit((a + b) / 2, P.arms[0]), `${k}: arm`);
  }
  // the parapets of the ramp to the Parking du Centre
  for (const c of [1, 4, 8, 11.5]) for (const u of [0.42, 4.45]) assert.ok(world.collide(...at('parkCentre', u, c), 0.3, PARKS.parkCentre.floor(u, c)).hit, `parapet at ${u}, ${c}`);
});

test('one rides through under the roof of the filling station; pumps, pay point and posts are solid', () => {
  const k = 'parkSaintFrancois', S = PARKS[k].station, [a, b] = S.roof, w = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / w, (b[1] - a[1]) / w], on = (u, c) => [a[0] + t[0] * u - t[1] * c, a[1] + t[1] * u + t[0] * c];
  const hit = (u, c) => world.collide(...at(k, ...on(u, c)), 0.45, S.ground).hit;
  for (const u of [1, 2.65, 4.3]) assert.ok(hit(u, -1.2), `pump or pay point at ${u}`);
  for (const u of [0.35, w - 0.35]) for (const c of [-0.4, -3.4]) assert.ok(hit(u, c), `post ${u}, ${c}`);
  assert.ok(hit(2.7, -4.1), 'the house behind it'); for (const u of [1.2, 2.7, 4.2]) assert.equal(hit(u, -0.35), false, `clear way at ${u}`);
  const s = ride(k, [on(-1.6, 1.4), on(1.2, -0.35), on(4.2, -0.35), on(w + 1.4, 1.4)], S.ground + 0.3); assert.ok(s.ok, `under the roof: stopped at ${s.where}`);
  const [x, z] = at(k, ...on(2.7, -0.6)), y = parkCeiling()(x, z); assert.ok(y > S.ground + 2.2 && y < S.y, `camera under the roof: ${y}`);
});

test('no wall of the terrace is drawn in an open front', () => {
  const all = parseWalls(JSON.parse(gunzipSync(read('../public/data/walls/walls.json.gz')))), left = withOpenings(all, wallBodies()), across = (list, k) => { const P = PARKS[k]; let n = 0;
    for (const w of list) for (let i = 0; i + 1 < w.pts.length; i++) { const a = w.pts[i], b = w.pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), m = Math.max(1, Math.ceil(L / 0.25)); if (Math.hypot(a.x - P.o[0], a.z - P.o[1]) > 60) continue;
      for (let j = 0; j <= m; j++) { const f = j / m, [u, c] = uc(k, a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f), y0 = a.yb + (b.yb - a.yb) * f, y1 = a.yt + (b.yt - a.yt) * f; for (const [p, q] of P.open) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], s = (u - p[0]) * t[0] + (c - p[1]) * t[1], d = (c - p[1]) * t[0] - (u - p[0]) * t[1]; if (s > 0.4 && s < l - 0.4 && d < 0.95 && d > -Math.max(0.95, (P.deep ?? 0) - 0.2) && y0 < P.soffit - 0.3 && y1 > P.floor(u, c) + 0.3) n++; } } }
    return n; };
  for (const k of ['parkBellefontaine', 'parkHopitaux', 'parkChauderon', 'parkBorde', 'parkNavigation', 'parkCentreOuest', 'parkSaintFrancois']) { assert.ok(across(all, k) > (k === 'parkHopitaux' || k === 'parkBorde' ? 3 : 10), `${k}: no wall to open`); assert.equal(across(left, k), 0, k); }
});

test('no hill and no paving stands in the halls; the park on the roof stays', () => {
  for (const k of KEYS) { const P = PARKS[k], us = P.ring.map((p) => p[0]), cs = P.ring.map((p) => p[1]); let n = 0;
    for (let u = Math.min(...us) + 0.15; u < Math.max(...us); u += 0.4) for (let c = Math.min(...cs) + 0.15; c < Math.max(...cs); c += 0.4) { if (!within(P.ring, u, c) || !within(P.ring, u + 0.15, c + 0.15)) continue; const [x, z] = at(k, u, c), y = hf.getHeight(x, z); n++;
      assert.ok(y > P.ceil - 0.05 || y < P.floor(u, c) + 0.2 || cut(x, z, y), `${k}: ground at ${u.toFixed(1)}, ${c.toFixed(1)}: ${y.toFixed(1)}`); assert.ok(!cut(x, z, P.top + 0.3), `${k}: hole in the roof`); }
    assert.ok(n > 50); }
  const tri = (u, c, y) => [[u - 0.3, c - 0.3], [u + 0.3, c - 0.3], [u, c + 0.3]].flatMap(([a, b]) => { const [x, z] = at('parkCentre', a, b); return [x, y, z]; });
  assert.ok(inMouth(tri(2.5, -2, 478), 0, 3, 6)); assert.ok(!inMouth(tri(2.5, -2, 479.6), 0, 3, 6), 'the square over it'); assert.ok(!inMouth(tri(2.5, 5, 478.2), 0, 3, 6), 'the ramp before it');
});

test('from the street to the floor without a step', () => {
  for (const k of KEYS) { const P = PARKS[k], [a, b] = [P.way[0], P.way.at(-1)], y = []; for (let i = 0; i + 1 < P.way.length; i++) for (let f = 0; f < 1; f += 0.05) { const u = P.way[i][0] + (P.way[i + 1][0] - P.way[i][0]) * f, c = P.way[i][1] + (P.way[i + 1][1] - P.way[i][1]) * f, h = y.at(-1) ?? hf.getHeight(...at(k, ...a)); y.push(world.groundAt(...at(k, u, c), h + 0.3).y); }
    for (let i = 1; i < y.length; i++) assert.ok(Math.abs(y[i] - y[i - 1]) < 0.17, `${k}: step of ${(y[i] - y[i - 1]).toFixed(2)} at ${i}`); assert.ok(Math.abs(y.at(-1) - P.floor(...b)) < 0.15, k); }
});

test('no closed gate, no car of the traffic and no tree stands in them', async () => {
  const { gates } = JSON.parse(read('../pipeline/buildings/gates.json')); assert.ok(gates.length > 100);
  const inside = (x, z, m = 0) => KEYS.find((k) => { const P = PARKS[k]; if (Math.hypot(x - P.o[0], z - P.o[1]) > 30) return false; const [u, c] = uc(k, x, z); return within(P.ring, u, c - m) || within(P.ring, u, c); });
  for (const g of gates) { const [a, b, c, d] = g.l; for (const f of [0, 0.5, 1]) assert.equal(inside(a + (c - a) * f, b + (d - b) * f, 0.6), undefined, `gate at ${g.l}`); }
  let n = 0; for (const l of parseNetwork(JSON.parse(read('../public/data/traffic/network.json'))).links) { const p = l.pts ?? l.p ?? l.line; if (!p) continue; for (const q of p.length && typeof p[0] === 'number' ? Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]]) : p) { n++; assert.equal(inside(q[0] ?? q.x, q[1] ?? q.z), undefined, 'a lane'); } } assert.ok(n > 1000, `${n} points of lanes`);
  const planted = JSON.parse(read('../pipeline/trees/planted.json')), [x, z] = at('parkChauderon', 5.1, 0.9); assert.ok(planted.some((t) => t.gone && Math.hypot(t.x - x, t.z - z) < t.gone), 'the tree in the drive of Chauderon');
});

test('boards and letters: near, and the main ones from far', () => {
  const isBlue = (c) => c[2] > 2 * c[0] && c[2] > 1.4 * c[1], isWhite = (c) => Math.min(...c) > 0.6, isRed = (c) => c[0] > 3 * c[1] && c[0] > 3 * c[2] && c[0] > 0.3;
  const count = (B, k, test_, [u0, u1, y0, y1, c0, c1]) => tris(B).filter((t) => test_(t.col) && t.v.every((p) => { const q = frames[k].inv(p); return q[0] > u0 && q[0] < u1 && q[1] > y0 && q[1] < y1 && q[2] > c0 && q[2] < c1; })).length;
  // [what, colour, box in the frame, triangles near, far]
  for (const [k, what, col, box, n, f] of [
    ['parkRotillon', 'blue board', isBlue, [0.2, 9.2, 489.3, 490.2, 0.2, 0.4], 2, 2], ['parkRotillon', 'parking rôtillon', isWhite, [2, 7.4, 489.4, 490.1, 0.34, 0.36], 60, 60],
    ['parkChauderon', 'blue board', isBlue, [0.9, 12.3, 485.5, 486.8, -2, 0.5], 4, 4], ['parkChauderon', 'Parking de Chauderon', isWhite, [1.4, 5, 485.6, 486.7, -2, 0.5], 80, 80],
    ['parkCentre', 'blue board', isBlue, [0.9, 4.4, 481.6, 482.3, 12, 12.5], 2, 2], ['parkCentre', 'PARKING DU CENTRE', isWhite, [1.5, 4.35, 481.72, 482.2, 12.3, 12.4], 60, 60],
    ['parkHopitaux', 'PARKING DES HOPITAUX', (c) => c[2] > 1.8 * c[0] && c[2] > 0.5, [1.6, 6.9, 582, 582.6, 0.2, 0.3], 80, 80],
    ['parkBorde', 'PARKING DE LA BORDE', isBlue, [0.4, 3.4, 519, 520.3, -3, -2.8], 80, 80], ['parkNavigation', 'PARKING …', (c) => c[2] > 1.5 * c[0] && c[2] < 0.2, [3, 8.1, 375.4, 376.5, 0.1, 0.12], 200, 80],
    ['parkValentin', 'PARKING DU VALENTIN', isBlue, [8.5, 12.1, 512.2, 512.9, 2.1, 2.2], 80, 80], ['parkValentin', 'pale blue edge', (c) => c[2] > 2 * c[0] && c[2] > 0.3, [-0.6, 18.1, 512.2, 513, -0.7, 2.15], 4, 4],
    ['parkCentreOuest', 'PARKING DU CENTRE', isWhite, [1.2, 3.5, 479.2, 479.8, -2.8, -2.6], 60, 60], ['parkSaintFrancois', 'St-François', isWhite, [0.5, 3, 497, 497.8, 0.4, 0.42], 60, 60], ['parkMetropole', 'ENTREE PARKING', isWhite, [5, 14, 482, 483.7, -5.2, -4], 60, 60],
  ]) for (const [lod, B, m] of [['near', near[k], n], ['far', far[k], f]]) { const got = count(B, k, col, box); assert.ok(got >= m, `${k} ${lod}: ${what}, ${got} triangles`); }
  for (const k of KEYS) assert.ok(tris(near[k]).filter((t) => isRed(t.col)).length > 20, `${k}: no red and white bar`);
});

test('every word on them can be written: no letter is left out', () => {
  const src = read('../src/world/hero-palud/car-parks.js').toString(), words = [...src.matchAll(/(?:write\(B, \w+, |fit\(|\['?)'([^'\n]+)'/g)].map((m) => m[1]).filter((w) => /[A-Za-z]{2}/.test(w) && !/^(near|far|park[A-Z])/.test(w));
  assert.ok(words.length > 20, `${words.length} words`); for (const w of [...words, 'La Borde', 'St-François']) assert.ok(canWrite(w), w);
});

test('no shop window, sign or garden wall is left in the open fronts', () => {
  const s = parseSigns(gunzipSync(read('../public/data/signs/signs.bin.gz'))), bare = goneShops(), drop = hiddenSigns(s, null, partsById(bare, true), isHiddenAt, null, partsById(bare, true));
  assert.equal(partsById(bare), null, 'the walls of these houses stay'); assert.equal(bare.length, 2);
  for (const k of ['parkMetropole', 'parkValentin']) { const [u1] = PARKS[k].ring[1]; for (let i = 0; i < s.n; i++) { const [u, c] = uc(k, s.x[i], s.z[i]); if (u < 0.3 || u > u1 - 0.3 || Math.abs(c) > 1.5) continue; assert.ok(drop[i], `${k}: sign at ${u.toFixed(1)}`); } }
  assert.ok(drop.reduce((a, b) => a + b, 0) < 12, 'signs of others');
  // a sign in the mouth goes even if it hangs on a front drawn by hand (flag 2), one beside it stays
  const [a, b] = [at('parkMetropole', 15, 0), at('parkMetropole', 33, 0)], h = Math.atan2(-PARKS.parkMetropole.t[1], -PARKS.parkMetropole.t[0]), two = { n: 2, x: [a[0], b[0]], z: [a[1], b[1]], h: [h, h], kind: [0, 0], flags: [2, 2], building: [742, 742] };
  assert.deepEqual([...hiddenSigns(two, null, partsById(bare, true), isHiddenAt, null, partsById(bare, true))], [1, 0]); assert.deepEqual([...hiddenSigns(two, null, partsById(bare, true), isHiddenAt)], [0, 0]);
  const { walls, fences } = JSON.parse(read('../public/data/props/props.json')); let m = 0;
  for (const w of [...walls, ...fences]) for (let i = 1; i + 1 < w.length; i += 2) { m++; const [u, c] = uc('parkCentreOuest', w[i] / 10, w[i + 1] / 10); assert.ok(!(u > 0.15 && u < 4.45 && c > -2 && c < 12), `strip at ${u.toFixed(1)}, ${c.toFixed(1)}`); } assert.ok(m > 1000);
});

test('triangles, numbers, holes and the camera', () => {
  for (const k of KEYS) { assert.ok(near[k].triangles <= 6000 && far[k].triangles <= 500, `${k}: ${near[k].triangles} / ${far[k].triangles}`); for (const B of [near[k], far[k]]) for (const p of Object.values(B.parts)) assert.ok(p.pos.every(Number.isFinite), k); }
  const c = parkCeiling(); for (const k of KEYS) { const y = c(...at(k, ...PARKS[k].way.at(-1))); assert.ok(y > PARKS[k].floor(...PARKS[k].way.at(-1)) + 1.5 && y < PARKS[k].ceil, k); } assert.equal(c(0, 0), null);
});
