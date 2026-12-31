// Bus shelters (w20z): the roofs the laser of April 2025 has, where they are, as long, as deep and turned as there. They were small ones of one size, 4 to 8 m off, thirty missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld, pointInRing } from '../src/physics/collision.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { CITY, across, shelterAt, shelterFloor, shelterLocal, shelterParts, shelterSolids } from '../src/world/props/shelter-plan.js';
import { registerColliders } from '../src/world/props/colliders.js';
import { placements } from '../src/world/props/index.js';
import { buildModel } from '../src/world/props/geometry.js';
import { parseHedges } from '../src/world/grass/format.js';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { parseParked, dressParked, footprintRing } from '../src/world/traffic/format.js';
import { dockCircles } from '../src/world/docks/layout.js';

const data = parseProps(await assets.loadJSON(PROPS_FILE)), hf = await Heightfield.load(), ground = (x, z) => hf.getHeight(x, z), D2R = Math.PI / 180;
const json = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
const at = (s) => `${s.kind} ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`;
const inside = (s, x, z, pad) => { const [u, v] = shelterLocal(s, x, z); return Math.abs(u) < s.l / 2 + pad && Math.abs(v) < s.w / 2 + pad; };

// name, x, z of the middle of the roof, the way its front looks, length, depth, level of the roof (m a.s.l.): measured on the laser points
const MEASURED = [
  ['Boston, before a wall', -873.33, -1084.18, 198, 6.8, 1.7, 495.76], ['Cèdres', -1148.81, -76.75, 35, 6.8, 2.1, 413.49], ['Cèdres, across the street', -1144.86, -86.91, 215, 6.8, 2.1, 413.55],
  ['Georgette, the first of two', 305.85, -345.65, 286, 8.6, 2.1, 479.96], ['Georgette, the second', 308.33, -353.21, 290, 6.8, 2.1, 480.3], ['Riponne', -116.54, -1038.19, 295.5, 13, 2.75, 506.12],
  ['Bel-Air', -355.98, -907.28, 213, 15.3, 2.75, 496.74], ['Pont Chauderon', -721.43, -1019.32, 116, 9.7, 2.1, 494.61], ['Jurigoz', 190.52, 148, 216, 6.8, 2.1, 444.54], ['Fauconnières, before a wall', 1205.05, -1139.61, 98, 6.8, 1.7, 565.13],
  ['Bourdonnière', 990.4, 859.42, 181, 7, 2, 382.86], ['Avenue du Théâtre', 274.96, -311.84, 109, 6.1, 2.75, 477.43], ['Chauderon, planted', -634.75, -1017.3, 19.2, 36.6, 2.9, 495.59], ['Avenue Ruchonnet', -520.22, -444.61, 212, 4.2, 1.5, 455.06],
  ['Métairie, before a terrace', 506.01, 459.18, 201, 7.1, 1.25, 422.15], ['Tour Haldimand, before a terrace', 591.09, 839.35, 192, 6.8, 1.7, 384.67], ['Avenue d’Échallens, on the bridge', -859.09, -1065.6, 2, 6.8, 2.1, 496.52],
];
test('bus shelters stand where the laser of 2025 has their roofs, as long, as deep, as high and turned as there', () => {
  const bad = [];
  for (const [name, x, z, h, l, w, y] of MEASURED) {
    const s = data.shelters.reduce((m, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(m.x - x, m.z - z) ? q : m)), turn = Math.abs(((s.heading / D2R - h + 540) % 360) - 180);
    const off = { place: Math.hypot(s.x - x, s.z - z), turn, l: Math.abs(s.l - l), w: Math.abs(s.w - w), y: Math.abs(shelterFloor(s, ground) + s.h - y) };
    if (!(off.place < 0.1 && turn < 0.6 && off.l < 0.06 && off.w < 0.06 && off.y < 0.15)) bad.push(`${name}: ${Object.entries(off).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`);
  }
  assert.deepEqual(bad, []);
  assert.equal(data.shelters.length, 92);            // (the glass rooms on the platforms of the station are drawn with it: gare-quays.test.js)
  for (const s of data.shelters) assert.ok(s.h > 2.15 && s.h < 3.05, `${at(s)}: ${s.h} m high`);
});

test('no shelter where laser, aerial photo and street photos have none', () => {
  for (const [x, z] of [[-150.8, 371.3], [-56, -598.1], [247.7, 316.9], [908.1, 59.6], [1147.4, -33.3], [-445.6, 439], [-320.5, 167.4], [-231.2, -1009], [232.3, -721.1], [-218.2, -695.2], [-617.4, -1046.7], [-417.8, -912.5], [12.4, -586.2], [903.8, -163.1],
    [257.6, -1249.7], [-556, -444.9], [-582.1, -461.5]]) assert.ok(!data.shelters.some((s) => inside(s, x, z, 3)), `one at ${x}, ${z}`);
});

test('nothing else stands in a bus shelter: no post, tree, hedge, fence, parked car or hire bike; a wall at its back at most under the rear edge of the roof', async () => {
  const bad = [], KINDS = ['lamps', 'benches', 'fountains', 'bins', 'bollards', 'signals', 'signs', 'tables', 'planters', 'racks', 'stops', 'peds', 'roadsigns', 'postboxes', 'recycling', 'ticketm', 'meters', 'hydrants', 'flags', 'refugeposts', 'park'];
  const W = json('traffic/wires.json').poles, posts = KINDS.flatMap((k) => data[k].map((p) => [k, p.x, p.z])), D = json('docks/docks.json');
  for (let i = 0; i < W.length; i += 4) posts.push(['pole of the wires', W[i], W[i + 1]]);
  for (const t of parseTrees(await assets.loadBinary(TREES_FILE))) posts.push(['tree', t.x, t.z]);
  for (const c of dressParked(parseParked(json('traffic/parked.json')))) { const r = footprintRing(c.x, c.z, c.heading, c.type); for (let i = 0; i < r.length; i += 2) posts.push(['parked car', r[i], r[i + 1]]); }
  for (const d of D.docks) for (const q of dockCircles(d, d.id === D.spawnId)) posts.push(['hire bike', q.x, q.z]);
  const lines = parseHedges(await assets.loadBinary('grass/hedges.bin.gz')).map((h) => ['hedge', h.x0, h.z0, h.x1, h.z1, h.width / 2]);
  for (const k of ['walls', 'fences']) for (const f of data[k]) for (let i = 0; i + 1 < f.pts.length; i++) lines.push([k, ...f.pts[i], ...f.pts[i + 1], 0]);
  for (const { p, id } of JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url)))).walls) for (let i = 0; i + 7 < p.length; i += 4) lines.push([`wall ${id}`, p[i], p[i + 1], p[i + 4], p[i + 5], 0]);
  for (const s of data.shelters) {
    if (s.kind !== 'canopy') for (const [k, x, z] of posts) if (inside(s, x, z, 0.05)) bad.push(`${k} in ${at(s)} at ${shelterLocal(s, x, z).map((v) => v.toFixed(1))}`);      // (lamps, benches and boards stand under the long canopy)
    const back = s.w / 2 - 0.55 * across(s);      // the front of its own plinth
    for (const [k, x0, z0, x1, z1, r] of lines) {
      if (Math.min(Math.abs(x0 - s.x), Math.abs(x1 - s.x)) > 60 || Math.min(Math.abs(z0 - s.z), Math.abs(z1 - s.z)) > 60) continue;
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2) || 1;
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n, [u, v] = shelterLocal(s, x, z);
        if (k.startsWith('wall ') ? Math.abs(u) < s.l / 2 - 0.25 && v > -s.w / 2 && v < back - 0.05 : inside(s, x, z, r - 0.25)) { bad.push(`${k} in ${at(s)} at ${u.toFixed(1)}, ${v.toFixed(2)}`); break; }
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('no house is drawn where a shelter stands', async () => {
  const F = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)), bad = [];
  for (const s of data.shelters) for (const f of F) {
    if (f.yMin > shelterFloor(s, ground) + 2) continue;
    let n = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) n += pointInRing(...shelterAt(s, (i / 11 - 0.5) * (s.l - 0.4), (j / 4 - 0.5) * (s.w - 0.4)), f.ring);
    if (n) bad.push(`house ${f.id} over ${n} of 60 points of ${at(s)}`);
  }
  assert.deepEqual(bad, []);
});

test('a stop with a shelter has its name on the shelter, no totem of its own beside it; every other stop has one; both show their lines', () => {
  const own = data.shelters.filter((s) => s.kind === 'city' || s.kind === 'pully');
  for (const s of own) assert.ok(s.name, `${at(s)} has no name`);
  for (const p of data.stops) for (const s of own) { const [u, v] = shelterLocal(s, p.x, p.z); assert.ok(!(Math.abs(u) < s.l / 2 + 4 && v > -4 && v < 3), `totem ${p.name} beside ${at(s)}`); }
  assert.ok(data.stops.length + new Set(own.map((s) => `${s.name} ${Math.round(s.heading)}`)).size > 130);
  // (they were all empty but for two: the routes on the disk had no places for their stops)
  const lines = (x, z) => own.reduce((m, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(m.x - x, m.z - z) ? q : m)).lines;
  assert.equal(lines(-414.95, -932.06), '4 6 7 9 16'); assert.equal(lines(-355.98, -907.28), '1 2 8'); assert.equal(lines(305.85, -345.65), '1 2 8'); assert.equal(lines(990.4, 859.42), '21');
  assert.ok(own.filter((s) => !s.lines).length <= 6 && data.stops.filter((s) => !s.lines).length <= 10, 'stops without lines');      // (served by night only, or not in the routes of the map)
});

test('models of the shelters: the roof fills the measured outline, posts and plinths reach the ground', () => {
  const out = placements(data, ground).filter(([m]) => m.startsWith('shelter')), box = new Map(), bad = []; let i = 0;
  for (const s of data.shelters) {
    const parts = shelterParts(s), roof = [1e9, -1e9, 1e9, -1e9, -1e9]; let foot = 1e9, y0 = 0;
    for (const [model, u, v, su, sv, own] of parts) {
      const [name, x, y, z, heading, S] = out[i++], q = shelterLocal(s, x, z);
      assert.equal(name, model); assert.ok(Math.abs(q[0] - u) < 1e-6 && Math.abs(q[1] - v) < 1e-6 && heading === s.heading && S[0] === su && S[2] === sv);
      if (own) continue;
      y0 = y;
      if (!box.has(model)) {
        const near = buildModel(model, true).attributes.position, far = buildModel(model, false).attributes.position; box.set(model, near.array);
        assert.ok(near.count / 3 < 1100 && far.count / 3 < 320 && far.count < near.count, `${model}: ${near.count / 3} triangles, from afar ${far.count / 3}`);
      }
      const p = box.get(model);
      for (let k = 0; k < p.length; k += 3) {
        const [a, b, c] = [u + p[k] * su, p[k + 1] * S[1], v + p[k + 2] * sv]; foot = Math.min(foot, b);
        if (p[k + 1] > 2.35) { roof[0] = Math.min(roof[0], a); roof[1] = Math.max(roof[1], a); roof[2] = Math.min(roof[2], c); roof[3] = Math.max(roof[3], c); roof[4] = Math.max(roof[4], b); }
      }
    }
    const l = roof[1] - roof[0], w = roof[3] - roof[2], beam = s.kind === 'small' ? 1.2 : 0;      // (the beam at the back of the small ones is longer than their roof)
    if (Math.abs(l - s.l - beam / 2) > 0.12 + beam / 2 || Math.abs(w - s.w) > 0.12 || Math.abs((roof[0] + roof[1]) / 2) > 0.07 || Math.abs((roof[2] + roof[3]) / 2) > 0.07 || Math.abs(roof[4] - s.h) > 0.2) bad.push(`${at(s)}: roof ${roof.map((q) => q.toFixed(2))}, not ${s.l} x ${s.w} at ${s.h}`);
    // the posts at the ends of the front and of the back wall
    if (s.kind === 'city' || s.kind === 'pully') for (const u of [-1, 1]) for (const v of [CITY.front, CITY.glass]) { const g = ground(...shelterAt(s, u * (s.l / 2 - CITY.end), s.w / 2 - v * across(s))); if (g < y0 + foot - 0.02 && g > y0 - 1.5) bad.push(`${at(s)}: a post ends ${(y0 + foot - g).toFixed(2)} m over the ground`); }
  }
  assert.equal(i, out.length);
  assert.deepEqual(bad, []);
});

test('one rides along under the front of a roof, not through the back wall or the ends of a shelter', async () => {
  const world = new CollisionWorld(hf), n = await registerColliders(world, { assets, heightfield: hf });
  assert.equal(n.shelters, data.shelters.reduce((m, s) => m + shelterSolids(s).length, 0));
  const s = data.shelters.reduce((m, q) => (Math.hypot(q.x + 1148.8, q.z + 76.8) < Math.hypot(m.x + 1148.8, m.z + 76.8) ? q : m));
  const ride = (from, to, t) => {
    const [x, z] = shelterAt(s, ...from), [x1, z1] = shelterAt(s, ...to), b = createBikeState({ x, z, y: ground(x, z), heading: Math.atan2(x1 - x, -(z1 - z)) }, world), out = [];
    for (let i = 0; i < t * 120; i++) { stepBike(b, { throttle: 0.6, steer: 0, brake: 0, boost: false }, 1 / 120, world); out.push(shelterLocal(s, b.x, b.z)); }
    return out;
  };
  const along = ride([-9, -s.w / 2 + 0.1], [9, -s.w / 2 + 0.1], 7);
  assert.ok(Math.max(...along.map((p) => p[0])) > 5 && along.every((p) => p[0] > 3.4 || p[1] < -0.8), 'along the front, under the edge of the roof');
  assert.ok(Math.min(...ride([0.3, 6], [0.3, -4], 5).map((p) => p[1])) > s.w / 2 - 0.4, 'from behind through the back wall');
  assert.ok(Math.max(...ride([-9, 0.35], [6, 0.35], 6).map((p) => p[0])) < -s.l / 2 + 0.5, 'through the end wall');
});
