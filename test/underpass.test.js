// The arch of the Avenue d'Ouchy under the railway (w19): as wide as measured, both fronts on the edge of the deck, rideable from kerb to kerb.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { COLLIDERS } from '../src/world/layers.js';
import { parseWalls } from '../src/world/walls/format.js';
import { buildRoads, decodeAreas, mouthField } from '../src/world/roads/build.js';
import { SurfaceGrid } from '../src/world/roads/surface.js';
import { PAVEMENTS } from '../src/world/underpass/ground.js';
import * as plan from '../src/world/underpass/plan.js';
import { buildArch } from '../src/world/underpass/mesh.js';

const { at, frame, floor, ceiling, west, east, north, covers, under, KERB_WEST, KERB_EAST, WALK, HOLES } = plan;
const [hf, roads, render, wallData, rail] = await Promise.all([Heightfield.load(), assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('walls/walls.json.gz'), assets.loadJSON('rail/rail.json.gz')]);
const world = new CollisionWorld(hf);
for (const c of COLLIDERS) if (['walls', 'rail', 'props', 'buildings', 'trees', 'signs', 'underpass', 'roads'].includes(c.name)) await (await c.load()).registerColliders(world, { assets, heightfield: hf });
const kerb = (P, i) => { for (let k = 0; k + 1 < P.length; k++) if (P[k][1] <= i && P[k + 1][1] >= i) return P[k][0] + ((P[k + 1][0] - P[k][0]) * (i - P[k][1])) / (P[k + 1][1] - P[k][1] || 1); return null; };

test('the opening is as wide and as high as measured', () => {
  assert.ok(Math.abs(east(1) - west(1) - 23.5) < 0.5, `south ${east(1) - west(1)} m`);
  assert.ok(Math.abs(east(25) - west(25) - 21.3) < 0.8, `inside ${east(25) - west(25)} m`);
  // intrados of the south front, read off the photos: [a, height]
  for (const [a, y] of [[22.8, 445], [24.3, 445.33], [25.8, 445.6], [28.5, 445.95], [31, 445.8], [33, 445.5], [34.5, 445.3], [36, 445.1], [37.6, 444.7], [39, 444.2], [40.2, 443.8]]) assert.ok(Math.abs(ceiling(a, 1) - y) < 0.2, `${a}: ${ceiling(a, 1).toFixed(2)}, measured ${y}`);
  for (let i = 1; i < 41; i++) {
    const w = kerb(KERB_WEST, Math.max(6.3, Math.min(i, 38.9))), e = i < 29 ? kerb(KERB_EAST, Math.max(4.8, i)) : 28;
    for (let a = w + 0.5; a <= e - 0.5; a += 0.5) assert.ok(ceiling(a, i) - floor(a, i) > 4, `${(ceiling(a, i) - floor(a, i)).toFixed(2)} m over the carriageway at ${a.toFixed(1)}, ${i}`);
  }
});

test('the drawing: within its budget, both fronts on the edge of the deck, nothing low over the carriageway', () => {
  const { solid, clear } = buildArch(), P = solid.pos;
  assert.ok((solid.idx.length + clear.idx.length) / 3 < 12000);
  assert.ok(P.every(Number.isFinite) && solid.nrm.every(Number.isFinite));
  let south = Infinity, far = -Infinity;
  for (let k = 0; k < P.length; k += 3) {
    const [a, i] = frame(P[k], P[k + 2]), y = P[k + 1];
    if (a > 5 && a < 42 && y > 446.5) { south = Math.min(south, i); far = Math.max(far, i - north(a)); }
    const w = i > 6.3 && i < 38.9 ? kerb(KERB_WEST, i) : null, e = i < 29 ? kerb(KERB_EAST, i) : null;
    if (w !== null && e !== null && a > w + 0.5 && a < e - 0.5) assert.ok(y > floor(a, i) + 3.99, `${(y - floor(a, i)).toFixed(2)} m over the street at ${a.toFixed(1)}, ${i.toFixed(1)}`);
  }
  assert.ok(Math.abs(south + 0.25) < 0.1, `south front at ${south}`);
  assert.ok(Math.abs(far) < 0.1, `north front ${far} m off the edge`);
});

test('no slit between the wall of the Rue du Simplon and the pillar of the arch (report 96)', () => {
  // the street wall ends 0.8 m behind the front of the arch; from the street one looks along it, to the north-east
  const { pos, idx } = buildArch().solid, v = (k) => [pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]], sub = (a, b) => a.map((q, n) => q - b[n]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const seen = (o, d, far) => { for (let k = 0; k < idx.length; k += 3) { const A = v(idx[k]), e = sub(v(idx[k + 1]), A), f = sub(v(idx[k + 2]), A), p = cross(d, f), det = dot(e, p); if (det < 1e-9) continue;   // only faces turned to the eye
    const s = sub(o, A), u = dot(s, p) / det, q = cross(s, e), w = dot(d, q) / det, r = dot(f, q) / det; if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6 && r > 0 && r < far) return true; } return false; };
  for (const i of [0.6, 0.8, 1, 1.2, 1.4]) for (const y of [440.5, 442, 444, 446]) { const [x0, z0] = at(15, i - 0.6), [x1, z1] = at(17.35, i), l = Math.hypot(x1 - x0, z1 - z0);
    assert.ok(seen([x0, y, z0], [(x1 - x0) / l, 0, (z1 - z0) / l], l + 0.3), `one looks through at i ${i}, height ${y}`); }
});

test('the ground is cut out between the walls all the way, and what stands up at its ends', () => {
  const [hw, top, reach] = [4, 5, 6];
  // as the shader does it (ground-shader.js): between the ends of the axis all under the top, before and past them only what is higher than given
  const cut = (a, i, y) => plan.HOLES.some((h) => { const [a0, i0, a1, i1] = h, l = Math.hypot(a1 - a0, i1 - i0), u = ((a - a0) * (a1 - a0) + (i - i0) * (i1 - i0)) / l, side = Math.abs((a - a0) * (i1 - i0) - (i - i0) * (a1 - a0)) / l;
    return side < h[hw] && y < h[top] && ((u >= 0 && u <= l) || (((u < 0 && -u < (h[reach] ?? 0)) || (u > l && u - l < (h[8] ?? 0))) && y > (h[7] ?? h[top] - 9) + 0.15)); });
  for (let i = 1; i < 40; i += 0.5) for (let a = west(i) + 0.1; a < Math.min(east(i), 48.5); a += 0.5) for (const y of [441.5, 443, 445]) assert.ok(cut(a, i, y) || y > ceiling(a, i) || y < floor(a, i), `ground may stand at ${a.toFixed(1)}, ${i}, ${y} m`);
});

test('rides through on the carriageway and both pavements, both ways, without a step', () => {
  const g = {};
  for (let f = 0; f <= 1.0001; f += 1 / 24) {                    // 25 lines side by side, from wall to wall
    let y = null, open = 0;
    for (let i = -6; i <= 47; i += 0.25) {
      const k = Math.max(0.6, Math.min(i, 41)), w = west(k) + 0.6, e = (k < 31 ? east(k) - 0.6 : 27.5), a = w + (e - w) * f, [x, z] = at(a, i);
      if (i < -1 && (a < 21 || a > 36) || i > 40.8 && a > 20) continue;                                       // round the corners: streets of their own
      const inShelter = i > plan.SHELTER.from - 0.6 && i < plan.SHELTER.to + 0.6 && a > east(k) - plan.SHELTER.deep - 0.5;
      const q = world.groundAt(x, z, y ?? floor(a, i), g).y;
      if (i <= 44) assert.ok(Math.abs(q - floor(a, i)) < 0.2, `ground ${(q - floor(a, i)).toFixed(2)} m off at ${a.toFixed(1)}, ${i}`);
      if (y !== null) assert.ok(Math.abs(q - y) < 0.12, `step of ${(q - y).toFixed(2)} m at ${a.toFixed(1)}, ${i}`);
      if (!inShelter) { const c = world.collide(x, z, 0.35, q); assert.ok(!c.hit, `something in the way at ${a.toFixed(1)}, ${i} (${x.toFixed(1)}, ${z.toFixed(1)}): ${JSON.stringify(c)}`); open++; }
      y = q;
    }
    assert.ok(open > 120);
  }
});

test('a bicycle gets through from end to end, both ways', () => {
  for (const [from, to] of [[[24, 1], [21, 40]], [[21, 40], [24, 1]], [[33.5, 2], [26, 36]], [[14.5, 36], [18.9, 8]]]) {
    const [x0, z0] = at(...from), [x1, z1] = at(...to), heading = Math.atan2(x1 - x0, -(z1 - z0)), s = createBikeState({ x: x0, z: z0, heading }, world);
    s.y = floor(...from);
    let near = Infinity;
    for (let t = 0; t < 14 / STEP; t++) { stepBike(s, { throttle: 0.6, brake: false, steer: 0 }, STEP, world); near = Math.min(near, Math.hypot(s.x - x1, s.z - z1)); }
    assert.ok(near < 2, `${from} → ${to}: ${near.toFixed(1)} m short of it`);
  }
});

test('walls stop the bike all along, the ground above stays the railway', () => {
  for (let i = 1.5; i < 40; i += 0.5) {
    for (const [a, y] of [[west(i) - 0.05, 440.5], ...(i < 47 && i < 38.5 ? [[east(i) + 0.05, 440.8]] : [])]) assert.ok(world.collide(...at(a, i), 0.35, y).hit, `no wall at ${a.toFixed(1)}, ${i}`);
    if (i > 10 && i < 33) assert.ok(world.groundAt(...at(24, i), 447).y > 446.3, 'the tracks');
  }
});

test('the data around it: no wall across the opening, no headwall, the floor of the ways as drawn', async () => {
  for (const w of parseWalls(wallData)) {
    assert.ok(w.id !== 'ouchy-tunnel-aile' && !String(w.id).includes('274137051'), `${w.id}`);
    for (let k = 0; k + 1 < w.pts.length; k++) for (let f = 0; f <= 1; f += 0.1) {
      const p = w.pts[k], q = w.pts[k + 1], [a, i] = frame(p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f);
      assert.ok(!(covers(a, i) && i > 1 && i < 41 && a > west(i) + 0.3 && a < east(i) - 0.3 && (a < 45 || i > 39.3)), `${w.id} stands in the opening at ${a.toFixed(1)}, ${i.toFixed(1)}`);
    }
  }
  for (const w of roads.ways) if (plan.WAYS.has(w.id)) for (let k = 0; k < w.nodes.length; k++) { const y = floor(...frame(w.pts[2 * k], w.pts[2 * k + 1])); assert.ok(Math.abs(w.ys[k] - y) < 0.05, `${w.id} point ${k}: ${w.ys[k]}, floor ${y.toFixed(2)}`); }
  for (const b of rail.bridges) for (let k = 0, X = 0, Z = 0; k < b.length; k += 3) {      // [x, z, y] in cm, then the steps to the next points
    X += b[k]; Z += b[k + 1]; const x = X / 100, z = Z / 100, [a, i] = frame(x, z); assert.ok(!(a > 5 && a < 43 && i > -3 && i < 42), `a second deck edge at ${x}, ${z}`); }
  const py = await readFile(new URL('../pipeline/walls/ouchy.py', import.meta.url), 'utf8'), outline = [...py.match(/OUTLINE = \[([\s\S]*?)\]\n/)[1].matchAll(/\(([\d.-]+), ([\d.-]+)\)/g)].map((m) => [+m[1], +m[2]]);
  assert.ok(outline.length > 15 && outline.every(([a, i]) => plan.OUTLINE.some(([b, j]) => a === b && i === j)), 'both files have the same outline');
});

test('no beige strip where the photo shows asphalt: before the south mouth (tools/street-audit.py --strips)', async () => {
  const survey = JSON.parse(await readFile(new URL('../pipeline/roads/street_survey.json', import.meta.url), 'utf8')), markings = JSON.parse(new TextDecoder().decode(await assets.loadBinary('roads/markings.json.gz')));
  for (const strips of [survey.strips, markings.strips]) for (const [way, , ...p] of strips) for (let k = 0; k < p.length; k += 4) assert.ok(Math.hypot((p[k] + p[k + 2]) / 2 + 93, (p[k + 1] + p[k + 3]) / 2 + 106) > 12, `${way} at ${p[k]}, ${p[k + 1]}`);
});

test('the street lies on the floor, asphalt from kerb to kerb, pavement up to the walls', async () => {
  const [bridges, packed, area] = await Promise.all([assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/markings.json.gz'), assets.loadBinary('roads/areas.bin.gz')]);
  const ways = roads.ways.filter((w) => w.pts.some((v, k) => k % 2 === 0 && Math.abs(v + 80) < 80 && Math.abs(w.pts[k + 1] + 130) < 80));
  const { geos } = await buildRoads({ roads: { ...roads, ways }, render, bridges, areaData: decodeAreas(area), hf, markings: JSON.parse(new TextDecoder().decode(packed)) }), field = mouthField(hf, render.mouths, render.lips);
  const grid = new SurfaceGrid(geos, ['asphalt', 'sidewalk']), q = { y: 0, group: null };
  await grid.build(async () => {});
  const corner = (i) => kerb(plan.KERB_LANE.filter((p) => p[0] <= 27), i);      // the pavement round the corner of the Rue du Simplon
  const on = (a, i) => { q.group = null; grid.top(...at(a, i), q, field.getHeight(...at(a, i)) + 0.5); return q; };
  for (let i = 0; i <= 40; i++) {
    const w = kerb(KERB_WEST, Math.max(6.3, Math.min(i, 38.9))), e = i < 29 ? kerb(KERB_EAST, Math.max(4.8, i)) : i < 37.35 ? 27 : corner(i), wall = west(Math.max(0.6, i));
    for (let a = Math.max(w, 21 * (i < 6)) + 0.5; a < e - 0.5; a += 0.5) { const s = on(a, i); assert.equal(s.group, 'asphalt', `${a.toFixed(1)}, ${i}`); assert.ok(Math.abs(s.y - floor(a, i)) < 0.09, `${a.toFixed(1)}, ${i}: ${(s.y - floor(a, i)).toFixed(2)} m`); }
    if (i > 6) for (let a = wall + 0.2; a < w - 0.3; a += 0.4) assert.equal(on(a, i).group, 'sidewalk', `west ${a.toFixed(1)}, ${i}`);
    // along the south wall of the lane too: a gap of 0.3 to 0.65 m showed the sky
    if (i === 0) for (let a = 35; a < 48.5; a += 0.5) { const [g, h] = [a, plan.LANE[0][1] + (a - plan.LANE[0][0]) * 0.5 + 0.05]; assert.equal(on(g, h).group, 'asphalt', `lane ${g.toFixed(1)}, ${h.toFixed(1)}`); }
    if (i > 6 && i < 29) for (let a = e + 0.4; a < east(i) - 0.2; a += 0.4) assert.equal(on(a, i).group, 'sidewalk', `east ${a.toFixed(1)}, ${i}`);
  }
  // no piece of a street or pavement climbs with the hill over the arch (the corners of the south front stood in the opening as dark slopes)
  for (const g of ['asphalt', 'sidewalk', 'curb', 'markings']) for (let k = 0; k < geos[g].ni; k += 3) {
    const v = [0, 1, 2].map((q) => 3 * geos[g].idx[k + q]), y = v.map((q) => geos[g].pos[q + 1]);
    const [a, i] = frame(...[0, 2].map((c) => v.reduce((s, q) => s + geos[g].pos[q + c] / 3, 0)));
    if (a > 7 && a < 46 && i > -3 && i < 41) assert.ok(Math.min(...y) > ceiling(a, i) || Math.max(...y) < floor(a, i) + 1, `${g} rises ${(Math.max(...y) - Math.min(...y)).toFixed(1)} m at ${a.toFixed(1)}, ${i.toFixed(1)}`);
  }
  assert.ok(under(hf).getHeight(...at(24, 20)) < 441 && hf.getHeight(...at(24, 20)) > 446);
});

test('the tracks beside the terrace of the tower lie on the level ground of the station, no ground on the rails (find 115)', () => {
  for (const [x, z] of [[-101.3, -172.2], [-104, -172], [-96, -171], [-111, -179.8], [-119, -189.3], [-125, -197.8], [-91, -168]]) {
    const y = hf.getHeight(x, z);                                 // laser 2025: 446.9 all along
    assert.ok(Math.abs(y - 446.9) < 0.5, `ground ${y.toFixed(1)} at (${x}, ${z})`);
  }
});

test('the tracks run level over the arch and along the terrace beside it (they climbed 5 m on to its edge)', () => {
  let n = 0;
  for (const t of rail.tracks) { const b = Array.isArray(t) ? t : t.p; for (let k = 0, X = 0, Z = 0, Y = 0; k < b.length; k += 3) {
    X += b[k]; Z += b[k + 1]; Y += b[k + 2]; const [a, i] = frame(X / 100, Z / 100);
    if (a > -60 && a < 45 && i > 5 && i < 42) { n++; assert.ok(Y / 100 > 446.5 && Y / 100 < 447.9, `rail at ${(Y / 100).toFixed(1)} m, ${a.toFixed(0)}, ${i.toFixed(0)}`); } } }
  assert.ok(n > 60, `${n} points`);
});

test('the overhead wire hangs under the vault, high enough for the bus', async () => {
  const wires = JSON.parse(await readFile(new URL('../public/data/traffic/wires.json', import.meta.url), 'utf8'));
  let n = 0;
  for (const arm of wires.arms) for (let k = 0; k < arm.length; k += 3) {
    const [a, i] = frame(arm[k], arm[k + 1]), y = Math.min(arm[2], arm[5]);      // the clamp at the lower end
    if (!(i > 0.5 && i < 41 && a > west(i) && a < Math.min(east(i), 40))) continue;
    n++;
    assert.ok(y < ceiling(a, i) - 0.1 && y > floor(a, i) + 4.1, `${(y - floor(a, i)).toFixed(2)} m over the street, ${(ceiling(a, i) - y).toFixed(2)} m under the vault at ${a.toFixed(1)}, ${i.toFixed(1)}`);
  }
  assert.ok(n >= 6, `${n} ends of hangers in the arch`);
});

test("railway bridge over the Avenue d'Ouchy: its south edge runs from wall to wall", () => {
  const P = buildArch().solid.pos, seen = new Set();
  for (let k = 0; k < P.length; k += 3) { const [a, i] = frame(P[k], P[k + 2]); if (P[k + 1] > 446.8 && i < 1.3 && i > -2) seen.add(Math.round(a)); }
  assert.ok(Math.min(...seen) <= 0 && Math.max(...seen) >= 50, `edge from ${Math.min(...seen)} to ${Math.max(...seen)}`);
  // and the wall of the street reaches it
  let near = Infinity;
  for (const w of parseWalls(wallData)) for (const { x, z } of w.pts) { const [a, i] = frame(x, z); if (a < 1 && a > -4) near = Math.min(near, Math.hypot(a + 0.7, i - 0.8)); }
  assert.ok(near < 1.2, `the next wall ends ${near.toFixed(1)} m from the edge`);
  // the pavement below ends at the foot of that wall, or it climbs its face
  for (const [a, i] of PAVEMENTS[0]) if (a < 12) assert.ok(i < 1.0 || i > 20, `pavement behind the wall at ${a}, ${i}`);
});

test('no pit between the tracks and the walkway on the north edge: level ballast up to its wall, no ground standing over it (w19)', () => {
  const { pos: P, idx, nrm } = buildArch().solid, tris = [];
  for (let k = 0; k < idx.length; k += 3) if (nrm[3 * idx[k] + 1] > 0.9) tris.push([0, 1, 2].map((j) => { const v = 3 * idx[k + j]; return [...frame(P[v], P[v + 2]), P[v + 1]]; }));
  const over = (a, i) => tris.flatMap(([p, q, r]) => {
    const D = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]), u = ((q[1] - r[1]) * (a - r[0]) + (r[0] - q[0]) * (i - r[1])) / D, v = ((r[1] - p[1]) * (a - r[0]) + (p[0] - r[0]) * (i - r[1])) / D;
    return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 ? [u * p[2] + v * q[2] + (1 - u - v) * r[2]] : [];
  });
  for (let a = 9.6; a < 48.7; a += 1.3) for (let i = 31.1; i < north(a) - WALK - 0.1; i += 0.7) {
    const y = Math.max(...over(a, i));
    assert.ok(y > 446.35 && y < 446.95, `${a.toFixed(1)}, ${i.toFixed(1)}: ${y}`);
    assert.ok(HOLES.some(([a0, i0, a1, i1, hw, top, , low]) => a0 === a1 && Math.abs(a - a0) < hw && i > i0 - 1.6 && i < i1 + 0.1 && top > 448.2 && low > 446.6 && low < 446.9), `ground may stand over the bed at ${a.toFixed(1)}, ${i.toFixed(1)}`);
  }
});
