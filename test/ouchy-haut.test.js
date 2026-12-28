// The upper Avenue d'Ouchy, Le Closelet and the Chemin du Treyblanc (w19, reports 103 to 107): shop under the deck, terrace on the gym, Migros under the gable, ground and walls round the
// yard of the signal box. Heights read once from the laser survey of 2025 and written down here; reads public/data and pipeline sources only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { buildRasude, rsFrame, rsFrontFrame, rsFront, rsGround, RS } from '../src/world/hero-palud/rasude.js';
import { buildOuchy3, o3Fronts, o3Rest, O3 } from '../src/world/hero-palud/ouchy3.js';
import { buildTreyblanc } from '../src/world/hero-palud/treyblanc.js';
import { clSides } from '../src/world/hero-palud/closelet.js';
import { parseProps } from '../src/world/props/format.js';
import { parseVenues } from '../src/world/venues/format.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url)), json = (p) => JSON.parse(read(p));
const walls = JSON.parse(zlib.gunzipSync(read('public/data/walls/walls.json.gz'))).walls, venues = json('pipeline/signs/places.json').places, venue = (id) => venues.find((v) => v.id === id);
const tris = (build, lod = 'near') => { const B = new Builder(); build(B, { lod }); return Object.values(B.parts).flatMap((p) => Array.from({ length: p.pos.length / 9 }, (_, i) => [0, 3, 6].map((k) => p.pos.slice(9 * i + k, 9 * i + k + 3)))); };
const wallAt = (id) => { const w = walls.find((q) => q.id === id); assert.ok(w, `no wall ${id}`); return { ...w, q: Array.from({ length: w.p.length / 4 }, (_, i) => w.p.slice(4 * i, 4 * i + 4)) }; };
const hf = await Heightfield.load(), world = new CollisionWorld(hf); await (await import('../src/world/hero-palud/colliders.js')).registerColliders(world, { assets });

test('Avenue d\'Ouchy 6: no bare wall along the avenue, the deck is drawn by its model (report 103)', () => {
  const w = wallAt('ouchy-deck'); assert.equal(w.h, 1);
  const T = tris(buildRasude), F = rsFrame(), under = T.filter((t) => t.every((p) => { const [u, y, c] = F.inv(p); return u > 0 && u < 50 && c < -0.2 && c > rsFront(u) + 0.6 && y > rsGround(u) + 1.5 && y < RS.under - 0.1; }));
  assert.ok(T.length < 4000, `${T.length}`); assert.ok(under.every((t) => t.every((p) => RS.columns.some((u) => Math.abs(F.inv(p)[0] - u) < 1) || F.inv(p)[0] < 1)), 'only columns and the entrance stair stand under the deck');
});
test('Avenue d\'Ouchy 6: one rides under the deck between the kerb and the front, and on the deck over it', () => {
  const F = rsFrame();
  for (const u of [15, 20, 35, 50]) for (const c of [-0.2, -2.4, rsFront(u) + 1]) {
    const [x, , z] = F(u, 0, c), y = rsGround(u), g = world.groundAt(x, z, y + 0.1); assert.ok(Math.abs(g.y - y) < 0.15, `floor at ${u}, ${c}: ${g.y} for ${y}`);
    if (c < -2) { assert.equal(world.collide(x, z, 0.3, y).hit, false, `${u}, ${c}`); assert.ok(Math.abs(world.groundAt(x, z, 455.3).y - 455) < 0.4, `deck at ${u}`); }
  }
  const { Q, L } = rsFrontFrame(), [x, , z] = Q(L / 2, 0, 0.1); assert.equal(world.collide(x, z, 0.4, rsGround(RS.u[0] + L / 2)).hit, true, 'the front stops a rider');
});
test('Bächli has its names at the avenue, other firms the tower', () => {
  const b = venue('baechli'); assert.equal(b.signs.length, 3); for (const s of b.signs) assert.ok(s.abs < 456, `${s.abs}`);
  const { shopfronts } = json('public/data/signs/shopfronts.json'); assert.deepEqual(shopfronts.filter((s) => /b(ä|ae)chli/i.test(s.name) && s.building === 1441), []);
  for (const id of ['basler-hofmann', 'gotham']) for (const s of venue(id).signs) assert.ok(s.abs > 456.5);
});
test('NonStop Gym and Pasta e Sfizi: fronts, names and the terrace on the roof (reports 104, 105)', () => {
  const T = tris(buildOuchy3); assert.ok(T.length < 5000, `${T.length}`);
  for (const s of venue('nonstop-gym').signs) assert.ok(o3Fronts().some(({ Q, L }) => { const [u, , c] = Q.inv([s.at[0], 0, s.at[1]]); return u > 0 && u < L && c > 0.1 && c < 0.2; }), `${s.text} hangs on no front`);
  const v = parseVenues(json('public/data/venues/venues.json')), rec = json('public/data/venues/venues.json').venues.find((q) => q.id === 'pasta-e-sfizi'), [a, n] = rec.from.seats, own = v.seats.slice(a, a + n), { Q, L } = o3Rest();
  assert.ok(n >= 16, `${n} tables`); for (const s of own) { const [u, , c] = Q.inv([s.x, 0, s.z]); assert.ok(u > 0 && u < L && c > 0.8 && c < 14.5, `table at ${u.toFixed(1)}, ${c.toFixed(1)}`); assert.ok(Math.abs(s.y - O3.floor) < 0.01); }
});
test('no garden wall stands on the pavement before the windows of the gym', () => {
  const all = parseProps(json('public/data/props/props.json')).walls, near = [], fronts = o3Fronts(); assert.ok(all.length > 100);
  for (const { pts } of all) for (let i = 0; i + 1 < pts.length; i++) for (const { Q, L } of fronts) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, [u, , c] = Q.inv([x, 0, z]); if (u > 0 && u < L && c > -2 && c < 2.5) near.push([x, z]);
  }
  assert.deepEqual(near, []);
});
test('no table of a café stands without the front of its house within 5 m', () => {
  const P = json('public/data/props/props.json').tables, { shopfronts } = json('public/data/signs/shopfronts.json');
  const off = (x, z, s) => { const dx = s.x1 - s.x0, dz = s.z1 - s.z0, t = Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - s.x0 - t * dx, z - s.z0 - t * dz); };
  const food = shopfronts.filter((s) => /cafe|restaurant|bar/.test(s.kind)), lone = []; for (let i = 0; i < P.length; i += 4) { const x = P[i] / 10, z = P[i + 1] / 10; if (!food.some((s) => off(x, z, s) <= 5.2)) lone.push([x, z]); }
  assert.ok(P.length > 200); assert.deepEqual(lone, []);
});
test('Le Closelet: Migros and Denner on the short front under the gable, no shop on the long side (report 107)', () => {
  const { Q, L } = clSides()[0]; for (const id of ['migros-closelet', 'denner-closelet']) for (const s of venue(id).signs) { const [u, , c] = Q.inv([s.at[0], 0, s.at[1]]); assert.ok(u > 0.5 && u < L - 0.5 && Math.abs(c) < 0.3, `${id}: ${u}, ${c}`); }
  const { shopfronts } = json('public/data/signs/shopfronts.json'); assert.deepEqual(shopfronts.filter((s) => s.building === 1711 && s.x0 > -88 && s.z0 > -84.3 && s.z0 < -30).map((s) => s.name), []);
});
test('Chemin du Treyblanc: strip along the street, yard and car park on their levels, walls with even tops between them (report 106)', () => {
  for (const [x, z, y] of [[39, -65, 450.95], [39, -63, 451], [41, -65, 450.9], [39, -67, 450.7], [37, -67, 450.55], [35, -61, 446.9], [35, -59, 446.9], [37, -63, 446.9], [43, -63, 453.7], [39, -59, 453.7], [35, -55, 453.7], [33, -51, 453.75], [33, -53, 453.7]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.4, `ground at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)} for ${y}`);
  for (const [id, len] of [['treyblanc-parking', 18], ['treyblanc-cour', 7]]) { const { q } = wallAt(id); assert.ok(q.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) : 0), 0) > len, id); const t = q.map((p) => p[3]); assert.ok(Math.max(...t) - Math.min(...t) < 0.6, `${id}: ${t}`); assert.ok(q.every((p) => p[2] < 451 && p[3] > 450.4)); }
  assert.ok(tris(buildTreyblanc).length < 900);
});
test('Avenue d\'Ouchy 3: the light court before the basement windows is closed all round, its floor flat 1.8 m under the lawn (report 104)', () => {
  const w = wallAt('ouchy3-cour'), a = w.q[0], b = w.q[w.q.length - 1];
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.2, 'closed'); const long = w.q.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - w.q[i - 1][0], p[1] - w.q[i - 1][1]) : 0), 0), up = [...(Array.isArray(w.r) ? w.r : [[0, long]]), ...(w.t ?? []).filter((v) => v[2] >= 0.9)].reduce((s, [p, q]) => s + q - p, 0); assert.ok(w.r && up > long - 0.3, `a railing or a parapet all round it (${up.toFixed(1)} of ${long.toFixed(1)} m)`);
  for (const [x, z] of [[-25, -239], [-23, -239], [-25, -237], [-23, -237], [-21, -237], [-21, -235], [-19, -235], [-17, -235]]) assert.ok(Math.abs(hf.getHeight(x, z) - 451.1) < 0.1, `floor at ${x},${z}: ${hf.getHeight(x, z)}`);
});

test('below the terrace of the Treyblanc the wall of the yard runs on to the terrace, no gap to look under the ground', () => {
  const { p } = walls.find((q) => q.id === 'sud-79_-159'), end = Math.min(...p.filter((_, i) => i % 4 === 1));
  assert.ok(end < -170, `the wall ends at z ${end}, the terrace begins at -170.3`);
  for (const z of [-165, -167, -168.5]) {      // (the last cell before the terrace lies between two walls, the 2 m grid can follow only one: the yard sinks there on 1 m2)
    const up = hf.getHeight(-78.6, z), low = hf.getHeight(-76.4, z);
    assert.ok(Math.abs(up - 448.3) < 0.15, `${up.toFixed(2)} in the yard at z ${z}, laser 448.3`); assert.ok(Math.abs(low - 442.05) < 0.3, `${low.toFixed(2)} on the street side at z ${z}, laser 442.05`);
  }
});

test('the floor under the deck of La Rasude ends in a closed step at its south end, not over the open sky', () => {
  const F = rsFrame(), U0 = RS.u[0], end = tris(buildRasude).filter((t) => t.every((p) => Math.abs(F.inv(p)[0] - U0) < 0.02 && p[1] < 444)).map((t) => t.map((p) => F.inv(p)));
  const covered = (c, y) => end.some((t) => { const s = t.map(([, y0, c0], i) => { const [, y1, c1] = t[(i + 1) % 3]; return Math.sign((c1 - c0) * (y - y0) - (y1 - y0) * (c - c0)); }); return !(s.includes(1) && s.includes(-1)); });
  for (let c = rsFront(U0) + 0.1; c < 1.6; c += 0.2) for (const y of [441.9, 442.1]) assert.ok(covered(c, y), `open at ${c.toFixed(1)}, ${y}`);
});
