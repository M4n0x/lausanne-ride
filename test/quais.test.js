// Places on the quays and at Plateforme 10 modelled after photos and the laser of 2025 (w19, reports 86, 87, 92).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { Heightfield } from '../src/core/heightfield.js';
import { textWidth, strokes } from '../src/core/letters.js';
import { GARDEN, gardenAt, gardenRails, stairAt, mudacColliders } from '../src/world/hero-lakeside/mudac.js';
import { buildSite } from '../src/world/hero-lakeside/models.js';
import { buildModel, softBox } from '../src/world/props/geometry.js';
import { pjColliders } from '../src/world/hero-palud/justice.js';
import { STAIR, BOARDS, PLAN, wallOf } from '../src/world/hero-ouchy/port.js';
import { buildBuilding, decodeBuilding } from '../src/world/hero-ouchy/build.js';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url)), json = (f) => JSON.parse(read(f)), gz = (f) => JSON.parse(zlib.gunzipSync(read(f)));
const hf = await Heightfield.load();
const walls = gz('public/data/walls/walls.json.gz').walls;
const site = json('public/data/hero-lakeside/lakeside.json').sites.find((s) => s.key === 'mudac');

test('mudac: the sunken garden is level, its walls stand upright right on its edge, the square runs level up to it (report 87)', () => {
  const G = GARDEN, bad = [];
  for (let v = 0.6; v < G.south - 0.4; v += 1) for (let u = G.edge + 0.35; u < 19; u += 1.5) { const [x, z] = gardenAt(u, v), y = hf.getHeight(x, z); if (Math.abs(y - G.floor) > 0.3) bad.push(`floor ${u.toFixed(1)}, ${v.toFixed(1)}: ${y.toFixed(2)}`); }
  for (let v = 2; v < G.south; v += 1) { const [x, z] = gardenAt(G.edge - 0.8, v), y = hf.getHeight(x, z); if (Math.abs(y - G.top) > 0.3) bad.push(`east ${v}: ${y.toFixed(2)}`); }
  for (let u = 1; u < 19; u += 1) { const [x, z] = gardenAt(u, G.south + 0.8), y = hf.getHeight(x, z); if (Math.abs(y - G.top) > 0.3) bad.push(`south ${u}: ${y.toFixed(2)}`); }
  assert.deepEqual(bad, []);
});
test('mudac: one wall with an even top runs along the garden, nothing else stands in it (report 87)', () => {
  const G = GARDEN, inside = ([x, z]) => { const a = x - G.o[0], b = z - G.o[1], v = a * G.d[0] + b * G.d[1], u = -a * G.d[1] + b * G.d[0]; return u > G.edge + 0.6 && u < 18.5 && v > 0.5 && v < G.south - 0.6; };
  const edge = [];
  for (const w of walls) for (let i = 0; i + 4 <= (w.p?.length || 0); i += 4) {
    assert.ok(!inside([w.p[i], w.p[i + 1]]), `${w.id} stands in the garden`);
    if (w.id === 'top-mudac-g.0' && w.p[i + 1] > -509.8) edge.push(w.p[i + 3]);      // (north of it the wall climbs with the stair beside it)
  }
  assert.ok(edge.length >= 3 && Math.max(...edge) - Math.min(...edge) < 0.45, `tops ${edge}`);
});
test('mudac: an unbroken railing round the garden that nobody passes, and a stair with real steps behind it (report 87)', () => {
  const [east, south, side] = gardenRails();
  assert.deepEqual(east[1], south[0], 'no gap at the corner');
  assert.ok(Math.hypot(east[1][0] - east[0][0], east[1][1] - east[0][1]) > 22 && Math.hypot(south[1][0] - south[0][0], south[1][1] - south[0][1]) > 19);
  assert.equal(mudacColliders(site).filter((c) => c.id.startsWith('rail')).length, 2);
  assert.ok(Math.abs(stairAt(0) - GARDEN.floor) < 1e-6 && Math.abs(stairAt(22.2) - GARDEN.top) < 0.01 && side.length > 6);
  for (const [v, y] of [[10.5, 441.75], [11.5, 442.1], [14, 443.35], [15.2, 443.6], [17, 444.5], [19, 445.4], [20.5, 446.2], [21.5, 446.8]]) assert.ok(Math.abs(stairAt(v) - y) < 0.3, `laser ${y} at ${v}: ${stairAt(v).toFixed(2)}`);
  const P = buildSite(site, 'near', () => site.g).parts.marble, levels = new Set();
  for (let i = 0; i < P.pos.length; i += 9) if (P.nrm[i / 9 * 9 + 1] > 0.99) { const x = (P.pos[i] + P.pos[i + 3] + P.pos[i + 6]) / 3 - GARDEN.o[0], z = (P.pos[i + 2] + P.pos[i + 5] + P.pos[i + 8]) / 3 - GARDEN.o[1], u = -x * GARDEN.d[1] + z * GARDEN.d[0]; if (u > 0.3 && u < 3 && P.pos[i + 1] < GARDEN.top + 0.05) levels.add(P.pos[i + 1].toFixed(2)); }
  assert.ok(levels.size >= 40, `${levels.size} treads`);
});
test('Ouchy: "La Belgique reconnaissante" is a figure in folded clothes on an inscribed block, as tall as measured (report 86)', () => {
  const g = buildModel('gratefulWoman', true); g.computeBoundingBox();
  assert.ok(g.boundingBox.max.y > 2.9 && g.boundingBox.max.y < 3.2);
  const p = g.attributes.position, n = g.attributes.normal; let front = 0; const dirs = new Set();
  for (let i = 0; i < p.count; i++) { if (Math.abs(p.getZ(i) + 0.432) < 0.002 && p.getY(i) > 0.3 && p.getY(i) < 1) front++; if (p.getY(i) > 1.3 && p.getY(i) < 1.7) dirs.add(Math.round(Math.atan2(n.getZ(i), n.getX(i)) * 12)); }
  assert.ok(front > 500, 'letters on the front'); assert.ok(dirs.size > 40, 'folds turn the light many ways');
  assert.ok(textWidth('HOSPITALIERE', 0.05) < 0.8 && strokes('BELGIQUE', 1).length > 25);
});
test('Ouchy: General Guisan rides west on a granite block, as the laser of 2025 sees him (w19, statues after photos)', () => {
  const place = json('pipeline/props/parks.json').find((t) => t.k === 'generalOnHorse'), g = buildModel('generalOnHorse', true).attributes.position, h = (place.h * Math.PI) / 180;
  let top = -9, n = 0, w = 0;
  for (let i = 0; i < g.count; i++) { const x = g.getX(i), y = g.getY(i), z = g.getZ(i); top = Math.max(top, y); if (y > 3.6 && y < 4.2 && Math.abs(x) > 0.7) { n++; if (x * Math.cos(h) - z * Math.sin(h) < -0.5) w++; } }
  assert.ok(Math.abs(top - 4.53) < 0.08, `top at ${top}`); assert.ok(n > 40 && w === n, `${w} of ${n} points of the horse's head lie west of its middle`);
});
test('Montbenon: one Guillaume Tell, alone on a round pedestal, and none in the courts\' model (w19)', () => {
  const g = buildModel('archerAndSon', true).attributes.position, ring = new Set(); let top = -9;
  for (let i = 0; i < g.count; i++) { const y = g.getY(i), r = Math.hypot(g.getX(i), g.getZ(i)); top = Math.max(top, y); if (Math.abs(y - 3.42) < 0.02) ring.add(r.toFixed(2)); }
  assert.deepEqual([...ring], ['1.02'], 'a round cornice'); assert.ok(Math.abs(top - 6.67) < 0.12, `top at ${top}`);
  const t = json('pipeline/props/parks.json').find((q) => q.k === 'archerAndSon');
  assert.ok(Math.hypot(t.x + 555.96, t.z + 674.68) < 0.1);
  for (const c of pjColliders().circles) assert.ok(Math.hypot(c.p[0] - t.x, c.p[1] - t.z) > 5, 'a second statue in the same place');
});
test('Quai de Belgique: the lawn round the monument is a circle on paving (report 86)', () => {
  const P = json('pipeline/cover/quai.json').pieces, [path, lawn] = ['path round', 'round lawn'].map((n) => P.findIndex((q) => q.n.startsWith(n)));
  assert.ok(path >= 0 && path < lawn, 'the paving lies under the lawn');
  for (const [x, z] of P[lawn].p) assert.ok(Math.abs(Math.hypot(x + 219.3, z - 787.9) - 3.8) < 0.05);
});
test('props: a softly rounded box is closed, turned outwards and true to size', () => {
  const g = softBox(2, 1, 0.5, 0.1), p = g.attributes.position, n = g.attributes.normal; let vol = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); vol += a.dot(b.clone().cross(c)) / 6; m.fromBufferAttribute(n, i); assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).dot(m) > 0); }
  assert.equal(p.count / 3, 44); assert.ok(vol > 0.93 && vol < 1);
});
test('Quai de Belgique: the wall across the street is one smooth line as measured (report 86: pale triangles at its foot)', () => {
  const w = walls.filter((q) => q.id === 'sud-237_771').flatMap((q) => Array.from({ length: q.p.length / 4 }, (_, i) => [q.p[4 * i], q.p[4 * i + 1]])).sort((a, b) => a[0] - b[0]);
  assert.ok(w.length > 5);
  for (let i = 1; i + 1 < w.length; i++) { const a = Math.atan2(w[i][1] - w[i - 1][1], w[i][0] - w[i - 1][0]), b = Math.atan2(w[i + 1][1] - w[i][1], w[i + 1][0] - w[i][0]); assert.ok(Math.abs(a - b) < 0.16, `bend of ${((a - b) * 57.3).toFixed(0)}° at ${w[i]}`); }
});
test("Avenue d'Ouchy 83: the outside stair has steps and a landing at the door's sill, boards and stair cover no window or door (report 92)", () => {
  const S = STAIR, w = wallOf(...PLAN.corner), door = [4.75 - 0.57, 4.75 + 0.57, S.land, S.land + 2.07];
  assert.ok(S.u0 < door[0] && S.u1 > door[1], 'the landing is as wide as the door');
  const holes = [[1.2, 378.05, 1.2], [2.95, 378.05, 1.2], [1.2, 380.5, 1.45], [2.95, 380.5, 1.45], [5.75, 380.5, 1.45]].map(([u, y, h]) => [u - 0.93, u + 0.93, y - 0.1, y + h + 0.1]);
  const over = (a, b) => a[0] < b[1] - 0.02 && b[0] < a[1] - 0.02 && a[2] < b[3] - 0.02 && b[2] < a[3] - 0.02;
  for (const b of BOARDS) for (const h of [...holes, door]) assert.ok(!over(b, h), `board ${b} over ${h}`);
  for (const h of holes) assert.ok(!over([S.u0 - 0.1, S.u3, S.foot, S.land + S.rail + 0.07], h), `stair over the window at ${h}`);
  const b = json('public/data/hero-ouchy/ouchy.json').buildings.find((q) => q.key === 'port'), tops = new Set();
  for (const { pos: P, nor: N } of Object.values(buildBuilding(decodeBuilding(b), 'near').parts)) for (let i = 0; i < P.length; i += 9) {
    const x = (P[i] + P[i + 3] + P[i + 6]) / 3 - PLAN.corner[0][0], z = (P[i + 2] + P[i + 5] + P[i + 8]) / 3 - PLAN.corner[0][1], u = x * w.tx + z * w.tz, o = x * w.nx + z * w.nz;
    if (u > S.u1 && u < S.u2 && o > 0.2 && o < 0.8 && Math.abs(P[i + 1] - P[i + 4]) < 1e-4 && Math.abs(P[i + 1] - P[i + 7]) < 1e-4 && P[i + 1] > S.foot && P[i + 1] < S.land) tops.add(P[i + 1].toFixed(2));
  }
  assert.ok(tops.size >= S.risers - 1, `${tops.size} treads`); assert.ok((S.land - S.foot) / S.risers < 0.2);
});
test('walks have no utility trenches: only streets for cars tell the shader how far along they are (report 86)', () => {
  assert.match(read('src/world/roads/build.js').toString(), /plain: plain \|\| !MOTOR\.has\(w\.kind\)/);
});
