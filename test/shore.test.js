// Shore of the lake and the basins with an outline: piers, kinds of shore, the long basin of Place de la Navigation. Data: pipeline/shore/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { loadWaterMask } from '../src/world/water/mask.js';
import assets from '../src/core/assets.js';
import { STEP_UP, pointInRing } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { deckFrame, deckSteps, copingPoints, stones, basinRing, basinCurve, basinOutline, pairs, parapets, cheeks, atParapet, away, drawn, pedaloRing } from '../src/world/shore/layout.js';
import { parseProps } from '../src/world/props/format.js';
import { stands } from '../src/world/ride.js';
import { buildAll, buildPedalo, newKit } from '../src/world/shore/geometry.js';
import { parsePeople } from '../src/world/people/crowd.js';
import { bend, jetArrays, REFRACTION } from '../src/world/water/pool.js';
import { decodeAreas } from '../src/world/roads/build.js';
import { parseTrees } from '../src/world/trees/format.js';
import { streets } from '../pipeline/trees/streets.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const read0 = (f) => { const b = gunzipSync(readFileSync(new URL(`../public/data/${f}`, import.meta.url))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const data = read('shore/shore.json'), boats = read('boats/boats.json'), props = parseProps(read('props/props.json'));
const { world, heightfield: hf } = await loadWorld();
const mask = await loadWaterMask(assets);
const LAKE = data.lake, ground = (x, z) => hf.getHeight(x, z);
const segDist = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
/** Rides through the points at walking pace; returns where the bike ended, what happened and its lowest point (7 m from both ends). */
function ride(points, seconds = 60) {
  const [a, b] = points, st = createBikeState({ x: a[0], z: a[1], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }, world);
  let k = 1, event = null, low = Infinity;
  for (let i = 0; i < seconds / STEP && k < points.length; i++) {
    const dx = points[k][0] - st.x, dz = points[k][1] - st.z;
    if (Math.hypot(dx, dz) < 0.9) { k++; continue; }
    let e = Math.atan2(dx, -dz) - st.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    const v = Math.hypot(st.vx ?? 0, st.vz ?? 0) || Math.abs(st.speed ?? 0);
    event = stepBike(st, { throttle: v < 2.4 ? 0.7 : 0, brake: v > 3.2 ? 0.5 : 0, steer: Math.max(-1, Math.min(1, e * 2.5)) }, STEP, world) || event;
    if (Math.hypot(st.x - a[0], st.z - a[1]) > 7 && Math.hypot(st.x - points.at(-1)[0], st.z - points.at(-1)[1]) > 7) low = Math.min(low, st.y);
  }
  return { reached: k === points.length, k, x: st.x, z: st.z, y: st.y, event, low };
}

// every man_made=pier of the map inside x -1250 … 1650 [way, x, z], without the two that lie on dry ground (44157287, 108521167) and the one
// that is gone on the photo of 2023 (338813504, across the slipway)
const PIERS = [[44157285, -831, 803], [44157286, -803, 799], [44681237, -647, 878], [108521165, -817, 716], [32114698, -969, 787], [44157283, -892, 805], [44157284, -862, 803],
  [44157288, -933, 758], [44157289, -942, 761], [44681238, -792, 742], [44681239, -764, 777], [108521164, -1010, 750], [108522477, -499, 1059], [108522505, -537, 1027],
  [108522506, -619, 969], [338813503, -414, 832], [338826661, -343, 855], [929253570, -394, 826], [963128056, -572, 975], [44388689, -1246, 642],
  [44388690, -1202, 596], [44388693, -1221, 615]];

test('every mapped pier is drawn', () => {
  const lines = [...data.decks.map((d) => [d.a, d.b, d.w]), ...boats.pontoons.map((p) => { const q = Array.isArray(p[0]) ? p : p.line ?? p; return [q[0], q[q.length - 1], 3, q]; })];
  const missing = PIERS.filter(([, x, z]) => !lines.some(([a, b, w, q]) => {
    const P = q ?? [a, b];
    return P.some((_, i) => i && segDist(x, z, ...P[i - 1], ...P[i]) < w / 2 + 6);
  }));
  // 108522505 is landing stage 3, part of the steamer's scene (src/world/boats/landing.js)
  assert.deepEqual(missing.map((m) => m[0]).filter((id) => id !== 108522505), []);
});

test('piers lie over water, join the shore and are level with it', () => {
  for (const d of data.decks) {
    const F = deckFrame(d, LAKE);
    if (d.id !== 'l-slab') { const [x, z] = F.P(F.L, 0); assert.ok(mask.isWater(x, z) || mask.signedDistance(x, z) > -1.5, `${d.id}: end over water`); }
    const st = deckSteps(d, LAKE, ground)?.at(-1);   // (the first metres may lie under the quay and the steps down from it)
    const from = st ? (st.a[0] - d.a[0]) * F.t[0] + (st.a[1] - d.a[1]) * F.t[1] + st.to + 0.4 : 0.3;
    assert.ok(from < F.L * 0.75, `${d.id}: ${from.toFixed(1)} of ${F.L.toFixed(1)} m are steps`);
    for (const u of [from, (from + F.L) / 2, F.L - 0.3]) {
      const [x, z] = F.P(u, 0), y = F.y(u), g = world.groundAt(x, z, y);
      assert.ok(Math.abs(g.y - y) < 0.35 && g.kind !== 'water', `${d.id}: rider stands on it at ${u.toFixed(1)} (${(g.y - y).toFixed(2)})`);
      assert.ok(y > LAKE + 0.3 && y < LAKE + 1.6, `${d.id}: ${(y - LAKE).toFixed(2)} m over the lake`);
    }
    // somewhere round it land, a quay or another deck lies a step higher or lower, or its own steps do
    const round = [];
    for (let u = -1.2; u <= F.L + 1.2; u += 0.8) for (const v of [-F.half - 1.2, F.half + 1.2]) round.push([u, v]);
    for (let v = -F.half; v <= F.half; v += 0.4) for (const u of [-2.2, -1.2, F.L + 1.2]) round.push([u, v]);
    const meets = !!deckSteps(d, LAKE, ground) || round.some(([u, v]) => {
      const [x, z] = F.P(u, v), y = F.y(Math.max(0, Math.min(F.L, u))), g = world.groundAt(x, z, y);
      return g.kind !== 'water' && g.y > LAKE + 0.1 && Math.abs(g.y - y) <= STEP_UP + 0.05;
    });
    assert.ok(meets, `${d.id} joins the shore`);
  }
});

test('the bike rides down to the bathing deck and the jetties and back up, and out on the round place pier', () => {
  const bath = deckFrame(data.decks.find((d) => d.id === 'bain'), LAKE);
  const quay = bath.P(-6, 0), deck = bath.P(5, 0);
  for (const way of [[quay, deck], [deck, quay]]) {
    const r = ride(way);
    assert.ok(r.reached && !r.event, `bathing deck ${JSON.stringify(r)}`);
  }
  for (const d of data.decks.filter((o) => /^(hire|vaudaire)-/.test(o.id) && o.w >= 0.8)) { // a jetty 0.8 m wide: push the bike out and back
    const F = deckFrame(d, LAKE);
    for (const way of [[F.P(-1.5, 0), F.P(F.L * 0.7, 0)], [F.P(F.L * 0.7, 0), F.P(-1.5, 0)]]) { // (pedal boats lie 1.6 m before hire-4)
      const r = ride(way);
      assert.ok(r.reached && !r.event, `${d.id} ${JSON.stringify(r)}`);
    }
  }
  const p = deckFrame(data.decks.find((d) => d.id === 'round'), LAKE), q = deckFrame(data.decks.find((d) => d.id === 'round-lattice'), LAKE);
  for (const way of [[p.P(-5, 0), p.P(4, 0), q.P(7, 0)], [q.P(7, 0), p.P(4, 0), p.P(-5, 0)]]) {
    const r = ride(way);
    assert.ok(r.reached && !r.event, `round place pier ${JSON.stringify(r)}`);
  }
});

test('no quay wall where the shore is stones, gravel or a ramp', () => {
  const quays = world.decks.filter((d) => d.id === 'water:quays' && Math.hypot(d.x1 - d.x0, d.z1 - d.z0) > 0.1);
  const metres = quays.reduce((s, d) => s + Math.hypot(d.x1 - d.x0, d.z1 - d.z0), 0);
  assert.ok(metres > 1500, `${metres.toFixed(0)} m of quay`);       // (w19: long straight pieces; it asked for 1,000 short ones)
  for (const s of data.shores) {
    if (s.kind === 'wall' || s.both) continue;
    const P = pairs(s.line.filter((_, i) => i % 3 < 2));
    for (let i = 3; i + 3 < P.length; i++) {
      const [x, z] = P[i], tx = P[i + 1][0] - P[i - 1][0], tz = P[i + 1][1] - P[i - 1][1], l = Math.hypot(tx, tz);
      // at the edge, in the middle of the strip and at its foot (w19: a wall stood in the water before the stones at (830, 1007))
      for (const d of [0, s.w / 2, s.w]) assert.ok(!quays.some((w) => segDist(x - tz / l * d, z + tx / l * d, w.x0, w.z0, w.x1, w.z1) < 1), `${s.kind} at ${P[i]}, ${d} m out`);
    }
  }
});

test('nothing 1.4 m high stands along the open edge of the promenades', () => {
  let on = 0;
  for (const s of data.shores) {
    if (!(s.cope > 0)) continue;
    for (const p of copingPoints(s, LAKE, ground)) for (const w of props.walls) {
      if (w.height > 1 && w.pts.some((q, i) => i && segDist(p.x, p.z, ...w.pts[i - 1], ...q) < 1)) on++;
    }
  }
  assert.equal(on, 0, `${on} points of the coping carry a wall`);
});

test('a wall all along the Quai de Belgique, as measured, with steps down to the water at its ten openings (reports 67, 120)', () => {
  const runs = parapets(data), all = [];
  const steps = read('stairs/stairs.json').flights.filter((f) => f.id > 1200 && f.id < 1207 || [339388436, 339388434, 338980868, 338980869].includes(f.id));
  assert.equal(runs.length, 12); assert.equal(steps.length, 10);
  for (const f of steps) for (const [x, z] of [f.p.slice(0, 2)]) assert.ok(runs.filter((r) => [r.pts[0], r.pts.at(-1)].some((p) => Math.hypot(p.x - x, p.z - z) < f.w / 2 + 1.25)).length === 2, `steps ${f.id} lie between two pieces of wall`);
  for (const r of runs) for (let i = 0; i + 1 < r.pts.length; i++) {
    const a = r.pts[i], b = r.pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L);
    for (let k = 0; k < n; k++) { const u = (k + 0.5) / n; all.push({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, top: a.top + (b.top - a.top) * u, nx: -(b.z - a.z) / L, nz: (b.x - a.x) / L, w: r.w }); }
  }
  assert.ok(all.length > 960, `${all.length} m of wall`);
  const h = (p, d) => ground(p.x - p.nx * d, p.z - p.nz * d), high = [], uneven = [], low = [];
  for (const p of all) {
    high.push(p.top - h(p, p.w + 0.3));
    if (Math.abs(h(p, p.w + 0.1) - h(p, 2.5)) > 0.15) uneven.push([p.x.toFixed(0), p.z.toFixed(0)]);
    if (h(p, -0.4) > h(p, p.w + 0.3) - 0.2) low.push([p.x.toFixed(0), p.z.toFixed(0)]);
  }
  high.sort((a, b) => a - b);
  assert.ok(high[Math.floor(high.length * 0.02)] > 0.6 && high[Math.floor(high.length * 0.98)] < 1.0, `0.7 to 0.9 m over the paving: ${high[Math.floor(high.length * 0.02)].toFixed(2)} to ${high[Math.floor(high.length * 0.98)].toFixed(2)}`);
  assert.ok(uneven.length < all.length * 0.02, `the paving runs level up to it, not at ${uneven.length}: ${uneven.slice(0, 5).join(' ')}`);
  assert.ok(low.length < all.length * 0.03, `the bank lies lower than the paving, not at ${low.length}: ${low.slice(0, 5).join(' ')}`);
  // nobody rides through it, down every flight one reaches the water's edge, and back up
  let through = 0;
  for (let i = 5; i < all.length; i += 40) { const p = all[i], at = (d) => [p.x - p.nx * d, p.z - p.nz * d]; if (ride([at(3.5), at(-1.5)], 6).reached) through++; }
  assert.equal(through, 0, 'the wall holds a bike');
  for (const f of steps) {
    const [ax, az, bx, bz] = f.p, L = Math.hypot(bx - ax, bz - az), P = (u) => [ax + (bx - ax) / L * u, az + (bz - az) / L * u];
    for (const way of [[P(-0.4), P(L - 0.4)], [P(L - 0.4), P(-0.4)]]) { const r = ride(way, 20); assert.ok(r.reached && !r.event, `steps ${f.id}: ${JSON.stringify(r)}`); }
  }
});

test('the wall goes on west of the crossing: to the platform of the Vierge du Lac, round it and on to the ramp; free are only the steps and the pier (report 120)', () => {
  // (the laser flew over it in spring 2025, while the city was setting its last stretch: photos of 2020 and 2023)
  const runs = parapets(data).slice(0, 4), ends = runs.map((r) => [r.pts[0], r.pts.at(-1)]);
  assert.ok(ends[0][0].x < -373 && ends[3][1].x > -227, 'from the ramp to the first lookout');
  for (let i = 0; i + 1 < 4; i++) assert.ok(Math.hypot(ends[i][1].x - ends[i + 1][0].x, ends[i][1].z - ends[i + 1][0].z) < 3.4, `opening ${i} is as wide as the steps or the pier`);
  for (const [x, z] of [[-285, 819.7], [-300, 825], [-320, 832], [-341.8 + 5, 839.3 + 5], [-360, 829]]) assert.ok(atParapet(runs, x, z, 1.2), `wall at ${x}, ${z}`);
  assert.equal(cheeks(data).length, 10, 'a slim wall beside every flight');
  const behind = stones(data, ground).filter((s) => { const q = atParapet(parapets(data), s.x, s.z, 3); return q && q.v < 0; });
  assert.deepEqual(behind.map((s) => `${s.x.toFixed(1)},${s.z.toFixed(1)}`), [], 'no stone on the paving behind it');
  for (const [a, b] of [[[-342.9, 843.5], [-343.2, 850]], [[-343.2, 850], [-342.9, 843.5]]]) { const r = ride([a, b], 20); assert.ok(r.reached && !r.event, `the pier: ${JSON.stringify(r)}`); }
});

test('what stands along the lake is drawn from within its own sphere too (report 120: the wall vanished as one came near)', () => {
  const whole = { reach: 900 }, near = { reach: 110 }, light = { from: 110, reach: 700 };
  for (const d of [-456, -1, 0, 1, 899]) assert.ok(drawn(d, whole), `${d} m`);
  assert.ok(!drawn(901, whole));
  for (const d of [-20, 0, 109, 110, 111, 699]) assert.equal(drawn(d, near) + drawn(d, light), 1, `one of the two models at ${d} m`);
});

test('nothing stands in the quay\'s parapet (report 67)', () => {
  const runs = parapets(data), inIt = (x, z, r) => { const q = atParapet(runs, x, z); return q && !q.past && q.v > -q.run.w - r && q.v < r; };
  const found = [], look = (n, L, r) => { for (const p of L) if (inIt(p.x, p.z, r)) found.push(`${n} ${p.x.toFixed(1)},${p.z.toFixed(1)}`); };
  look('tree', parseTrees(read0('trees/trees.bin.gz')), 0.3);
  look('bench', props.benches, 0.3); look('lamp', props.lamps, 0.1); look('bin', props.bins, 0.2);
  for (const f of [...props.fences, ...props.walls]) for (let i = 0; i + 1 < f.pts.length; i++) { const m = { x: (f.pts[i][0] + f.pts[i + 1][0]) / 2, z: (f.pts[i][1] + f.pts[i + 1][1]) / 2 }; look('fence', [m], 0.2); }
  for (const w of JSON.parse(gunzipSync(readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url)))).walls) if (w.k !== 'barrel') for (let i = 0; i + 4 < w.p.length; i += 4) look('wall', [{ x: (w.p[i] + w.p[i + 4]) / 2, z: (w.p[i + 1] + w.p[i + 5]) / 2 }], 0.1);
  assert.deepEqual(found, []);
});

test('coping lies flush with the paving; stones stay below it', () => {
  let n = 0, high = 0;
  for (const s of data.shores) for (const p of copingPoints(s, LAKE, ground)) {
    n++;
    const g = ground(p.x - p.nx * (s.cope + 0.6), p.z - p.nz * (s.cope + 0.6));
    if (Math.abs(p.top - g) > 0.3) high++;
  }
  assert.ok(n > 240 && high / n < 0.03, `${high} of ${n} stations more than 0.3 m off the paving`);   // (w19: 110 fewer, the west mole has a measured edge now: test/harbour.test.js)
  const S = stones(data, ground);
  assert.ok(S.length > 4000 && S.length < 20000, `${S.length} stones`);
  assert.ok(S.every((b) => Number.isFinite(b.y) && b.y > LAKE - 2 && b.y < LAKE + 3), 'stones at the water');
});

test('Place de la Navigation: the long basin instead of a round one', () => {
  const ring = basinRing(data.basin), flat = ring.flat();
  assert.ok(ring.length > 50);
  const f = props.fountains.map((o) => [o.x, o.z, o.r]);
  const near = (x, z, r) => pointInRing(x, z, flat) || ring.some((p, i) => segDist(x, z, ...p, ...ring[(i + 1) % ring.length]) < r);
  assert.deepEqual(f.filter(([x, z, r]) => near(x, z, r)), [], 'no round fountain on it');
  for (const o of data.fountains) { // the same mistake elsewhere: a circle on a fountain that has an outline
    const R = pairs(o.ring), c = R.reduce((s, p) => [s[0] + p[0] / R.length, s[1] + p[1] / R.length], [0, 0]);
    assert.deepEqual(f.filter(([x, z]) => Math.hypot(x - c[0], z - c[1]) < 3), [], `circle on outline ${o.osm}`);
  }
});

test('the bike crosses the footbridges of the long basin and its steps, both ways', () => {
  const roads = read('roads/roads.json');
  for (const id of data.basin.ways) {
    const w = roads.ways.find((r) => r.id === id);
    assert.ok(w, `way ${id}`);
    const P = pairs(w.pts), n = P.length, out = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]); return [a[0] + (a[0] - b[0]) / l * 2, a[1] + (a[1] - b[1]) / l * 2]; };
    const line = [out(P[0], P[1]), ...P, out(P[n - 1], P[n - 2])];
    for (const way of [line, [...line].reverse()]) {
      const r = ride(way);
      assert.ok(r.reached && !r.event, `bridge ${id}: ${JSON.stringify(r)}`);
      assert.ok(r.low > LAKE + data.basin.water + 0.15, `bridge ${id}: stays over the water (${(r.low - LAKE).toFixed(2)})`);
    }
  }
  const c = data.basin.curve, W = data.basin.tread * data.basin.treads;
  let stuck = 0, tried = 0;
  for (let i = 60; i + 5 < c.length; i += 60) {
    const [x, z, nx, nz] = c.slice(i, i + 4), wet = [x - nx * 1.5, z - nz * 1.5], dry = [x + nx * (W + 1.5), z + nz * (W + 1.5)];
    if (!pointInRing(wet[0], wet[1], basinRing(data.basin).flat())) continue;
    tried++;
    if (!ride([wet, dry], 20).reached) stuck++;
  }
  assert.ok(tried >= 5 && stuck === 0, `${stuck} of ${tried} rides out of the basin got stuck`);
});

test('shore geometry: finite, within the budget', () => {
  let tris = 0, parts = 0;
  for (const g of buildAll(data, ground)) {
    if (!g?.kit) continue;
    tris += g.kit.triangles; parts++;
    for (const [name, p] of Object.entries(g.kit.parts)) assert.ok(p.pos.every(Number.isFinite), `${g.name} ${name}`);
  }
  assert.ok(parts >= 4 && tris > 5000 && tris < 45000, `${parts} groups, ${tris} triangles`);
  const kB = readFileSync(new URL('../public/data/shore/shore.json', import.meta.url)).length / 1024;
  assert.ok(kB < 60, `${kB.toFixed(0)} KB`);
});

const outline = basinOutline(data.basin, 0.3), inBasin = (x, z, ring = outline) => pointInRing(x, z, ring.flat());
const pedalos = data.pedalos.map((p) => pedaloRing(p)), inPedalo = (x, z) => pedalos.findIndex((r) => pointInRing(x, z, r.flat()));
test('the pedal boats are solid, as large as they are drawn, and stop the bike from every side', () => {
  for (const [i, p] of data.pedalos.entries()) {
    const k = newKit(); buildPedalo(k, p, ground); const v = k.parts.paint.pos, r = pedalos[i], big = pedaloRing(p, 0.02).flat();
    let far = 0; for (let q = 0; q < v.length; q += 3) { assert.ok(pointInRing(v[q], v[q + 2], big), `boat ${i} is drawn beyond its outline`); far = Math.max(far, Math.hypot(v[q] - p[0], v[q + 2] - p[1])); }
    assert.ok(Math.abs(far - Math.max(...r.map(([x, z]) => Math.hypot(x - p[0], z - p[1])))) < 0.03, `boat ${i}: outline and picture`);
    assert.equal(world.insideSolid(p[0], p[1], ground(p[0], p[1]))?.id, 'shore:pedalo', `boat ${i}`);
  }
  let met = 0;
  for (const [x, z] of data.pedalos) for (let k = 0; k < 8; k++) for (const pace of [1.5, 7]) { // from 6 m away towards its middle, at walking pace and fast
    const a = (k * Math.PI) / 4, sx = x + Math.sin(a) * 6, sz = z - Math.cos(a) * 6, y = world.groundAt(sx, sz, LAKE + 4, {}).y;
    if (y < LAKE + 0.15 || world.collide(sx, sz, 0.5, y, {}).hit || world.insideSolid(sx, sz, y)) continue;
    const st = createBikeState({ x: sx, z: sz, heading: Math.atan2(x - sx, -(z - sz)) }, world); st.speed = pace;
    for (let i = 0; i < 6 / STEP; i++) { stepBike(st, { throttle: st.speed < pace ? 0.6 : 0, brake: 0, steer: 0 }, STEP, world); const j = inPedalo(st.x, st.z); assert.equal(j, -1, `through boat ${j} from ${a.toFixed(1)} at ${pace} m/s`); }
    met++;
  }
  assert.ok(met > 200, `${met} rides`);
});

test('a ride that was saved in a pedal boat, or squeezed between two, does not go on there', () => { // (one could ride through them before)
  let tight = 0;
  for (const [i, [x, z]] of data.pedalos.entries()) for (let dx = -2.4; dx <= 2.4; dx += 0.3) for (let dz = -2.4; dz <= 2.4; dz += 0.3) {
    const at = { x: x + dx, z: z + dz }, y = world.groundAt(at.x, at.z, LAKE + 4, {}).y, inside = inPedalo(at.x, at.z) >= 0; if (y < LAKE + 0.15) continue;
    if (!stands(world, { ...at, y })) { if (!inside) tight++; continue; }
    assert.ok(!inside, `starts in boat ${i}`);
    const st = createBikeState({ ...at, y, heading: 1 }, world); for (let k = 0; k < 6; k++) stepBike(st, { throttle: 0, brake: 0, steer: 0 }, STEP, world);
    assert.ok(!world.collide(st.x, st.z, 0.4, st.y, {}).hit, `starts squeezed in beside boat ${i}: ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`);
  }
  assert.ok(tight > 20, `${tight} gaps`);
});

test('the way to the jetties goes round the pedal boats, along the water', () => {
  const at = (id, u) => { const d = data.decks.find((o) => o.id === id); return deckFrame(d, LAKE).P(u, 0); };
  for (const [name, way] of Object.entries({
    'from the start to the jetties in the middle': [[-402, 806], [-438, 814], [-441, 827], [-433.5, 828.7], [-428.5, 826.8], [-423.3, 825.2], at('hire-4', -1.6), at('hire-4', 0.5), at('hire-4', 8)],
    'behind them all along the water': [[-433.5, 828.7], [-428.5, 826.8], [-423.3, 825.2], [-418.7, 822.4], [-413.5, 821.2], [-410.5, 819.3]],
    'the harbour in the west': [[-490, 905], [-480, 903.6], [-476, 906.3], at('vaudaire-2', 2.5), at('vaudaire-2', 8)],
    'along the water there': [[-478, 903.5], [-474.9, 907.6], [-473.8, 911], [-471.8, 915], [-469.3, 920], [-467.3, 926]],
  })) for (const w of [way, [...way].reverse()]) { const r = ride(w, 90); assert.ok(r.reached && !r.event, `${name}: ${JSON.stringify(r)}`); }
});

test('nobody walks, waits or sits in a pedal boat', () => {
  const net = parsePeople(read0('people/people.bin.gz')), around = data.pedalos.map((p) => pedaloRing(p, 0.3)), hit = (x, z) => around.some((r) => pointInRing(x, z, r.flat()));
  let near = 0;
  for (let i = 0; i < net.edges.n; i++) {
    const a = net.edges.a[i], b = net.edges.b[i], p = [net.nodes.x[a], net.nodes.z[a]], q = [net.nodes.x[b], net.nodes.z[b]], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (Math.min(...[[-422, 819], [-476, 919]].map(([x, z]) => Math.hypot(p[0] - x, p[1] - z))) > 40) continue;
    near++; for (let u = 0; u <= L; u += 0.2) assert.ok(!hit(p[0] + (q[0] - p[0]) * u / L, p[1] + (q[1] - p[1]) * u / L), `a path through a boat near ${p.map((v) => v.toFixed(1))}`);
  }
  assert.ok(near > 200, `${near} pieces of path beside them: the promenade is still walked on`);
  for (const b of props.benches) assert.ok(!hit(b.x, b.z), `a bench in a boat at ${b.x}, ${b.z}`);
  for (let i = 0; i < net.anchors.n; i++) assert.ok(!hit(net.anchors.x[i], net.anchors.z[i]), `somebody in a boat at ${net.anchors.x[i].toFixed(1)}, ${net.anchors.z[i].toFixed(1)}`);
});

test('whoever stands in the middle of the harbour sees it: the pedal boats beside the start, the jetties, the coping', () => {
  const START = { x: -402, y: LAKE + 3, z: 806 }, sphere = (pos) => { // the ball round a mesh, as three does it: the middle of its box
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); }
    const [x, y, z] = lo.map((v, k) => (v + hi[k]) / 2); let r = 0; for (let i = 0; i < pos.length; i += 3) r = Math.max(r, Math.hypot(pos[i] - x, pos[i + 1] - y, pos[i + 2] - z));
    return { center: { x, y, z }, radius: r };
  };
  assert.ok(data.pedalos.filter(([x, z]) => Math.hypot(x - START.x, z - START.z) < 40).length > 15, 'the pedal boats lie beside the start');
  let within = 0;
  for (const g of buildAll(data, ground)) for (const [mat, p] of g ? Object.entries(g.kit.parts) : []) {
    if (!p.pos.length) continue;
    const s = sphere(p.pos), item = { reach: 900, ...g };
    if (g.name === 'harbour') { const d = away(START, s); assert.ok(drawn(d, item), `${g.name}:${mat} from the start (${d.toFixed(0)} m)`); if (d < 0) within++; }
    if (!g.at) assert.ok(drawn(away(s.center, s), item), `${g.name}:${mat} from its middle`);
  }
  assert.ok(within > 0, 'the start is in the midst of it');
  // the Olympic Museum's fountain stands there twice: from anywhere one of the two is drawn, in its middle the close one
  const [near, far] = ['fountain-olympic', 'fountain-olympic-far'].map((n) => [...buildAll(data, ground)].find((g) => g?.name === n));
  for (const d of [0, 5, near.reach - 0.1, near.reach, 300, far.reach - 1]) assert.deepEqual([drawn(d, near), drawn(d, far)], [d < near.reach, d >= near.reach], `${d} m`);
});

test('the long basin is cut out of the ground: nothing of it comes through the water, and behind the steps it goes on level with them', () => {
  const water = LAKE + data.basin.water, W = data.basin.tread * data.basin.treads, C = basinCurve(data.basin, LAKE), { pits, cols, x0, z0, res } = hf;
  let cells = 0, wet = 0;
  for (const [k, e] of pits.cells) {
    if (!e.p.length) continue;
    cells++;
    const i = k % cols, j = (k - i) / cols;
    pits.faces(k, (poly) => {
      const m = poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]);
      assert.ok(!inBasin(x0 + (i + m[0]) * res, z0 + (j + m[1]) * res), `ground in the basin at ${(x0 + (i + m[0]) * res).toFixed(1)}, ${(z0 + (j + m[1]) * res).toFixed(1)}`);
    });
  }
  const ring = basinRing(data.basin), b = [0, 1].map((k) => [Math.min(...ring.map((p) => p[k])), Math.max(...ring.map((p) => p[k]))]);
  for (let x = b[0][0]; x < b[0][1]; x += 1.7) for (let z = b[1][0]; z < b[1][1]; z += 1.7) if (inBasin(x, z, ring)) { wet++; assert.ok(ground(x, z) < water - 0.05, `${x.toFixed(1)}, ${z.toFixed(1)}: ${(ground(x, z) - water).toFixed(2)} over the water`); }
  assert.ok(cells > 400 && wet > 300, `${cells} cells, ${wet} points`);
  const off = C.slice(3, -3).map((p) => Math.abs(ground(p.x + p.nx * (W + 0.4), p.z + p.nz * (W + 0.4)) - p.top)).sort((p, q) => p - q);
  assert.ok(off[Math.floor(off.length * 0.95)] < 0.15, `ground behind the top step: ${off[Math.floor(off.length * 0.95)].toFixed(2)} m off, at worst ${off.at(-1).toFixed(2)}`);
});

test('nothing grows in the long basin, nobody strolls through it, no paving under its water', () => {
  const bin = (f) => { const b = gunzipSync(readFileSync(new URL(`../public/data/${f}`, import.meta.url))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  assert.deepEqual(parseTrees(bin('trees/trees.bin.gz')).filter((t) => inBasin(t.x, t.z)).map((t) => [t.x, t.z]), []);
  const inner = basinOutline(data.basin, -0.6), A = decodeAreas(bin('roads/areas.bin.gz'));
  for (const [mat, a] of Object.entries(A)) for (let i = 0; i < a.idx.length; i += 3) {
    const [x, z] = [0, 1].map((c) => (a.xz[2 * a.idx[i] + c] + a.xz[2 * a.idx[i + 1] + c] + a.xz[2 * a.idx[i + 2] + c]) / 60);
    if (inBasin(x, z, inner)) assert.ok(inner.some((p, k) => segDist(x, z, ...p, ...inner[(k + 1) % inner.length]) < 0.35), `${mat} under the water at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
});

test('shallow water: rays bend towards the floor, every jet is a column with foam at its foot', () => {
  assert.equal(bend(1), 0);                                       // straight down
  const low = bend(0.05), high = bend(0.8);
  assert.ok(high > 0 && low > high && low < 1 / Math.sqrt(REFRACTION ** 2 - 1) + 1e-6);
  const kits = [...buildAll(data, ground)].filter(Boolean), nav = kits.find((g) => g.name === 'navigation').kit, a = jetArrays(nav.jets);
  assert.equal(nav.jets.length, data.basin.jets.reduce((n, j) => n + j[4], 0) + 1);
  assert.equal(a.pos.length, nav.jets.length * 2 * 4 * 3); assert.equal(a.idx.length, nav.jets.length * 2 * 6);
  for (const j of nav.jets) assert.ok(inBasin(j.x, j.z, basinRing(data.basin)) && j.h > 0.8 && j.h < 3, `jet at ${j.x}, ${j.z}`);
  assert.ok(nav.jets.at(-1).h > 2 * nav.jets[0].h, 'the last one is the tall one');
});

test('the light masts stand along the harbour, clear of the ways', () => {
  assert.equal(data.masts.at.length, 13);
  for (const [x, z] of data.masts.at) {
    assert.ok(!mask.isWater(x, z) && !inBasin(x, z), `mast ${x}, ${z}`);
    assert.ok(ground(x, z) > LAKE + 1 && ground(x, z) < LAKE + 4, `mast ${x}, ${z} on the quay`);
  }
});

test('no stone of the breakwaters on a walkway (w19)', () => {
  const street = streets(read('roads/roads.json').ways.filter((w) => !w.bridge)), S = stones(data, ground), on = S.filter((b) => street(b.x, b.z, -0.1));
  assert.ok(on.length === 0, `${on.length} of ${S.length} stones: ${on.slice(0, 5).map((b) => `${b.x.toFixed(1)}, ${b.z.toFixed(1)}`)}`);
});
